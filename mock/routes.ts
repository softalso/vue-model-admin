/**
 * mock server 路由层：把 /api/<entity> HTTP 请求分发到 seeds 的 JsonDb。
 *
 * 统一契约（与前端 src/api/http.ts 拦截器约定对齐）：
 * - GET    /api/users?name=张&status=active&pageIndex=1&pageSize=10&sortTag=id&sortDir=desc
 *   → { code, rows, total }（过滤支持：单值精确 / tag 数组任意命中 / 日期或数字范围 /
 *     field__ne|gt|gte|lt|lte 比较）
 * - POST   /api/users      body=业务字段（不含 id）→ { code, data: 新行 }
 * - POST   /api/users/search  body={ conditions?: [...], pageIndex, pageSize, sortTag, sortDir }
 *   → { code, rows, total }（集合级查询语义；查询与新增分属不同 URL）
 *   条件格式：{ name, condition: 'eq'|'like'|'in'|'between'|'ne'|'gt'|'gte'|'lt'|'lte',
 *              value | valueList }
 * - PUT    /api/users/:id  body=部分字段 → { code, data: 合并后行 }
 * - DELETE /api/users/:id  → { code }
 * - DELETE /api/users?ids=1,2,3（或 ?ids=1&ids=2）→ { code, deleted }
 *
 * 业务码约定：code=0 成功；HTTP 4xx/5xx 附带 message 供前端归一化提示。
 *
 * 环境变量（测试用，dev 不设时行为不变）：
 * - `MOCK_DATA_DIR`：数据目录覆盖（契约测试指向临时目录，避免污染 mock/data）
 * - `MOCK_DELAY=0`：跳过路由层模拟延迟（与 mock/db.ts 同开关）
 * - `MOCK_AUTH=0`：关闭业务接口 Bearer 校验（登录/刷新/文件 GET 仍可用）
 *
 * 注意：本模块在加载期读取 `MOCK_DATA_DIR`，测试需在动态 `import()` 之前设置。
 */
import type { IncomingMessage, ServerResponse } from 'node:http'

import {
  handleAuth,
  hasMenu,
  hasPermission,
  isAuthEnabled,
  verifyAccessToken,
  type MockAuthUser,
} from './auth.ts'
import { JsonDb, NotFoundError, openTable } from './db.ts'
import { DATA_DIR } from './paths.ts'
import {
  accountById,
  accountLocked,
  bindAccountRole,
  createRole,
  findRoleByCode,
  findRoleById,
  isKnownMenu,
  isValidScopedPermission,
  listAccounts,
  listRoles,
  listRoleViews,
  MENU_ACTIONS,
  removeRole,
  ROLE_CODE_PATTERN,
  toRoleView,
  transferAccounts,
  updateRoleRow,
  type MockAccount,
  type RoleRow,
} from './roles.ts'
import type { ApiResponse, SearchOption } from './types.ts'
import {
  seedArticles,
  seedContacts,
  seedInvoices,
  seedLogs,
  seedOrders,
  seedProducts,
  seedTasks,
  seedUsers,
} from './seed.ts'
import { loadUpload, mimeOf, parseMultipart, saveUpload } from './files.ts'

/** 业务行最小区分：只需 id（行字段由各实体种子 + 请求 payload 保证） */
type Row = { id: number }

/** 全部业务表名（约束惰性表实例、搜索白名单与默认值映射） */
const TABLE_NAMES = [
  'users',
  'orders',
  'products',
  'contacts',
  'articles',
  'invoices',
  'tasks',
  'logs',
] as const

type TableKey = (typeof TABLE_NAMES)[number]

/** 是否业务表名（避免惰性初始化被未知路径提前触发） */
function isTableKey(value: string): value is TableKey {
  return (TABLE_NAMES as readonly string[]).includes(value)
}

/** 数据目录：由 mock/paths.ts 统一解析；导出供测试助手校验生效 */
export { DATA_DIR }

/** 表实例进程内单例：首次请求才初始化，模块加载期不建表 */
let tables: Record<TableKey, JsonDb<Row>> | null = null

/** 惰性获取表实例（行只要求 id，字段由种子保证） */
function getTables(): Record<TableKey, JsonDb<Row>> {
  if (!tables) {
    tables = {
      users: openTable<Row>(DATA_DIR, 'users', seedUsers),
      orders: openTable<Row>(DATA_DIR, 'orders', seedOrders),
      products: openTable<Row>(DATA_DIR, 'products', seedProducts),
      contacts: openTable<Row>(DATA_DIR, 'contacts', seedContacts),
      articles: openTable<Row>(DATA_DIR, 'articles', seedArticles),
      invoices: openTable<Row>(DATA_DIR, 'invoices', seedInvoices),
      tasks: openTable<Row>(DATA_DIR, 'tasks', seedTasks),
      logs: openTable<Row>(DATA_DIR, 'logs', seedLogs),
    }
  }
  return tables
}

/**
 * 参与查询过滤的字段白名单（其余任意 query 键忽略）。
 * 语义统一：单值精确匹配；数组值（多选/区间）按字段实际类型处理——
 * 数组字段 = 任意命中，字符串/数字字段 = 范围（详见 matchesField）。
 * 白名单应与前端模型 schema 的可搜索字段对齐（含金额/数字/日期/布尔）。
 */
const SEARCHABLE: Record<TableKey, readonly string[]> = {
  users: [
    'username',
    'name',
    'email',
    'phone',
    'gender',
    'dept',
    'role',
    'status',
    'isVip',
    'tags',
    'birthDate',
    'balance',
    'score',
    'lastLoginAt',
    'remark',
  ],
  orders: [
    'orderNo',
    'merchant',
    'payMethod',
    'status',
    'priority',
    'tags',
    'paidAt',
    'shippedAt',
    'amount',
    'payAmount',
    'discount',
    'rating',
    'remark',
    'createdAt',
  ],
  products: [
    'name',
    'category',
    'brand',
    'sku',
    'status',
    'tags',
    'price',
    'cost',
    'stock',
    'safeStock',
    'sales',
    'rating',
    'weight',
    'description',
    'publishedAt',
  ],
  contacts: [
    'name',
    'gender',
    'company',
    'title',
    'phone',
    'email',
    'wechat',
    'region',
    'level',
    'status',
    'hasCooperation',
    'visitCount',
    'lastContactAt',
    'note',
  ],
  articles: [
    'title',
    'author',
    'category',
    'summary',
    'content',
    'status',
    'tags',
    'viewCount',
    'likeCount',
    'isTop',
    'publishedAt',
  ],
  invoices: [
    'invoiceNo',
    'type',
    'company',
    'buyer',
    'taxNo',
    'amount',
    'taxRate',
    'taxAmount',
    'status',
    'issueDate',
    'operator',
    'remark',
  ],
  tasks: [
    'title',
    'owner',
    'project',
    'priority',
    'status',
    'labels',
    'isMilestone',
    'progress',
    'startDate',
    'dueDate',
  ],
  logs: ['operator', 'action', 'module', 'targetId', 'ip', 'success', 'durationMs', 'occurredAt'],
}

/** 只读表：logs 仅查询/详情，不提供增删改与排序持久化 */
const READONLY_TABLES: readonly TableKey[] = ['logs']

/** 新增时服务端补全的默认字段（模拟数据库 default 值，缺失字段由 payload 覆盖） */
const SERVER_DEFAULTS: Record<TableKey, Partial<Row> & Record<string, unknown>> = {
  users: { status: 'active', createdAt: today() },
  orders: { status: 'pending', createdAt: today() },
  products: { status: 'on', createdAt: today() },
  contacts: { status: 'active', createdAt: today() },
  articles: { status: 'draft', createdAt: today() },
  invoices: { status: 'pending', createdAt: today() },
  tasks: { status: 'todo', progress: 0, createdAt: today() },
  logs: {},
}

/** 今天的日期 YYYY-MM-DD（本地时区，贴近真实入库时间） */
function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 带 HTTP 状态的业务错误：code 与 status 同义（演示后端无需细分级联码） */
class HttpError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function send(res: ServerResponse, status: number, body: ApiResponse): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

/** POST /api/files：解析 multipart → 落盘 → 回 url + 元数据（契约见 mock/files.ts 与 uploadValue.ts） */
async function handleUpload(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const parsed = await parseMultipart(req)
  if (!parsed.file) {
    send(res, 400, { code: 400, message: '缺少文件字段（name=file）' })
    return
  }
  const meta = await saveUpload(parsed.file, parsed.filename ?? 'upload.bin')
  send(res, 200, { code: 0, message: 'ok', data: meta })
}

/** GET /api/files/:name：回吐字节流（Content-Type 按扩展名；不存在 404） */
async function handleDownload(res: ServerResponse, name: string): Promise<void> {
  const data = await loadUpload(name)
  if (!data) {
    send(res, 404, { code: 404, message: `文件不存在：${name}` })
    return
  }
  res.statusCode = 200
  res.setHeader('Content-Type', mimeOf(name))
  res.setHeader('Content-Length', String(data.length))
  // 同源即可直接预览/下载（原生 viewer 友好）；如需强下载可在 query 带 download=1
  res.end(data)
}

/** 读取 JSON 请求体（POST/PUT 用），空 body 视为空对象，数组/原始值原样返回 */
function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim()
      if (!raw) return resolve({})
      try {
        resolve(JSON.parse(raw) as unknown)
      } catch {
        reject(new HttpError(400, '请求体不是合法 JSON'))
      }
    })
    req.on('error', reject)
  })
}

/** 业务载荷判定：必须是普通 JSON 对象（数组 / null / 原始值一律 400） */
function asPayload(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, '请求体必须是 JSON 对象')
  }
  return body as Record<string, unknown>
}

/** 把一次处理包在错误翻译中：业务错误转对应 status 响应，未知错误上抛给插件 500/next */
async function run(res: ServerResponse, task: () => Promise<void>): Promise<void> {
  try {
    await task()
  } catch (err) {
    if (err instanceof NotFoundError) {
      send(res, 404, { code: 404, message: err.message })
    } else if (err instanceof HttpError && err.status < 500) {
      send(res, err.status, { code: err.status, message: err.message })
    } else {
      throw err
    }
  }
}

/* -------------------------------------------------------------------------- */
/* 角色 / 账号接口                                                              */
/* -------------------------------------------------------------------------- */

/** 系统菜单键：角色管理自身的页面 / 列表读取入口 */
const SYSTEM_MENU = 'system.roles'

/** 角色名称上限（与前端表单保持一致，按 JS 字符串长度计） */
const ROLE_NAME_MAX_LENGTH = 50

/** 页面 / 列表读取授权：只要求菜单键（`view` 是详情动作，不参与页面访问） */
function requireMenuAccess(actor: MockAuthUser | null, menuKey: string): void {
  if (actor && !hasMenu(actor, menuKey)) throw new HttpError(403, PERMISSION_DENIED)
}

/** 角色/账号接口授权：actor 为空（MOCK_AUTH=0）时跳过 */
function requireSystemPermission(actor: MockAuthUser | null, action: string): void {
  if (actor && !hasPermission(actor, `${SYSTEM_MENU}:${action}`)) {
    throw new HttpError(403, PERMISSION_DENIED)
  }
}

/** 字符串数组字段：必须是数组且元素全为字符串，去重后返回 */
function parseStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value)) throw new HttpError(400, `${field} 必须是字符串数组`)
  const result: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') throw new HttpError(400, `${field} 必须是字符串数组`)
    if (!result.includes(item)) result.push(item)
  }
  return result
}

/** 角色编码：格式 + 必填 */
function parseRoleCode(value: unknown): string {
  const code = typeof value === 'string' ? value.trim() : ''
  if (!ROLE_CODE_PATTERN.test(code)) {
    throw new HttpError(400, '角色编码需以字母开头，仅含小写字母、数字、下划线和短横线（2-32 位）')
  }
  return code
}

/** 角色名称：非空字符串 */
function parseRoleName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : ''
  if (!name) throw new HttpError(400, '角色名称不能为空')
  if (name.length > ROLE_NAME_MAX_LENGTH) {
    throw new HttpError(400, `角色名称不能超过 ${ROLE_NAME_MAX_LENGTH} 个字符`)
  }
  return name
}

/** 菜单数组：必须是已声明的菜单键 */
function parseRoleMenus(value: unknown): string[] {
  const menus = parseStringArray(value, 'menus')
  const unknown = menus.filter((menu) => !isKnownMenu(menu))
  if (unknown.length) throw new HttpError(400, `未知菜单：${unknown.join(', ')}`)
  return menus
}

/** 权限码数组：必须是「menus 内菜单 + 已声明动作」的组合 */
function parseRolePermissions(value: unknown, menus: readonly string[]): string[] {
  const permissions = parseStringArray(value, 'permissions')
  const invalid = permissions.filter((code) => !isValidScopedPermission(code, menus))
  if (invalid.length) throw new HttpError(400, `非法权限码：${invalid.join(', ')}`)
  return permissions
}

/** 权限矩阵元数据：菜单键 + 每菜单支持的动作 */
function roleMetaPayload(): { menus: { key: string; actions: string[] }[] } {
  return {
    menus: Object.entries(MENU_ACTIONS).map(([key, actions]) => ({ key, actions: [...actions] })),
  }
}

/** 账号视图：附带角色名称与是否锁定 */
function accountView(account: MockAccount, roles: RoleRow[]) {
  const role = roles.find((item) => item.code === account.roleCode)
  return {
    id: account.id,
    username: account.username,
    name: account.name,
    roleCode: account.roleCode,
    roleName: role?.name ?? '',
    locked: accountLocked(account),
  }
}

/** 正整数查询参数：非法值回退默认值，超过上限按上限收敛 */
function positiveInt(
  value: string | null,
  fallback: number,
  max = Number.MAX_SAFE_INTEGER,
): number {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1) return fallback
  return Math.min(parsed, max)
}

/** 角色 / 账号列表的通用查询参数（status 预留，R1 尚未落到账号模型） */
function pageParams(req: IncomingMessage): {
  page: number
  pageSize: number
  keyword: string
  scope: string
  roleCode: string
} {
  const params = new URL(req.url ?? '/', 'http://localhost').searchParams
  return {
    page: positiveInt(params.get('page'), 1),
    pageSize: positiveInt(params.get('pageSize'), 20, 100),
    keyword: (params.get('keyword') ?? '').trim(),
    scope: (params.get('scope') ?? '').trim(),
    roleCode: (params.get('roleCode') ?? '').trim(),
  }
}

/** 关键字匹配（编码 / 名称 / 账号等，忽略大小写） */
function includesKeyword(target: string, keyword: string): boolean {
  return target.toLowerCase().includes(keyword.toLowerCase())
}

/** 内存分页切片 */
function pageSlice<T>(rows: readonly T[], page: number, pageSize: number): T[] {
  const start = (page - 1) * pageSize
  return rows.slice(start, start + pageSize)
}

/** /api/roles 系列：meta / 列表 / 新建 / 编辑 / 删除（含成员迁移） */
async function handleRoles(
  req: IncomingMessage,
  res: ServerResponse,
  segments: readonly string[],
  actor: MockAuthUser | null,
): Promise<void> {
  const method = (req.method ?? 'GET').toUpperCase()
  const sub = segments[2]

  if (sub === 'meta') {
    if (method !== 'GET') throw new HttpError(405, `不支持的方法：${method}`)
    // 页面 / 列表读取只校验菜单键；view 不是页面访问权限
    requireMenuAccess(actor, SYSTEM_MENU)
    send(res, 200, { code: 0, message: 'ok', data: roleMetaPayload() })
    return
  }

  if (sub === 'options') {
    if (method !== 'GET') throw new HttpError(405, `不支持的方法：${method}`)
    // 下拉只需菜单访问；返回解析后的有效权限，便于前端做防自锁判定
    requireMenuAccess(actor, SYSTEM_MENU)
    const roles = await listRoleViews()
    send(res, 200, {
      code: 0,
      message: 'ok',
      data: roles.map((role) => ({
        code: role.code,
        name: role.name,
        system: role.system,
        menus: role.menus,
        permissions: role.permissions,
      })),
    })
    return
  }

  if (sub == null) {
    if (method === 'GET') {
      requireMenuAccess(actor, SYSTEM_MENU)
      const { page, pageSize, keyword, scope } = pageParams(req)
      let rows = await listRoleViews()
      if (keyword) {
        rows = rows.filter(
          (role) => includesKeyword(role.code, keyword) || includesKeyword(role.name, keyword),
        )
      }
      if (scope === 'system') rows = rows.filter((role) => role.system)
      else if (scope === 'custom') rows = rows.filter((role) => !role.system)
      send(res, 200, {
        code: 0,
        message: 'ok',
        rows: pageSlice(rows, page, pageSize),
        total: rows.length,
      })
      return
    }
    if (method === 'POST') {
      requireSystemPermission(actor, 'add')
      const body = asPayload(await readBody(req))
      const code = parseRoleCode(body.code)
      const name = parseRoleName(body.name)
      const menus = parseRoleMenus(body.menus ?? [])
      const permissions = parseRolePermissions(body.permissions ?? [], menus)
      if (await findRoleByCode(code)) throw new HttpError(409, `角色编码已存在：${code}`)
      const role = await createRole({ code, name, menus, permissions })
      send(res, 201, {
        code: 0,
        message: 'ok',
        data: toRoleView(role, await listAccounts()),
      })
      return
    }
    throw new HttpError(405, `不支持的方法：${method}`)
  }

  if (!/^\d+$/.test(sub)) throw new HttpError(404, `未知子路径：${sub}`)
  const id = Number(sub)

  if (method === 'PUT') {
    // 授权先于业务语义：无权限者不能通过 404/409 探测角色是否存在
    requireSystemPermission(actor, 'edit')
    const role = await findRoleById(id)
    if (!role) throw new HttpError(404, `角色不存在：${id}`)
    // 系统 admin 整表单锁定，避免管理员自锁；viewer 允许调整名称与矩阵
    if (role.code === 'admin') throw new HttpError(409, '系统管理员角色不可修改')
    const body = asPayload(await readBody(req))
    if (body.code !== undefined && body.code !== role.code) {
      throw new HttpError(400, '角色编码创建后不可修改')
    }
    const name = body.name !== undefined ? parseRoleName(body.name) : role.name
    const menus = body.menus !== undefined ? parseRoleMenus(body.menus) : role.menus
    const permissions =
      body.permissions !== undefined
        ? parseRolePermissions(body.permissions, menus)
        : role.permissions
    // menus 收窄但 permissions 未同步时同样视为不一致
    const inconsistent = permissions.filter((code) => !isValidScopedPermission(code, menus))
    if (inconsistent.length)
      throw new HttpError(400, `权限码与菜单不一致：${inconsistent.join(', ')}`)
    const updated = await updateRoleRow(id, { name, menus, permissions })
    send(res, 200, {
      code: 0,
      message: 'ok',
      data: toRoleView(updated, await listAccounts()),
    })
    return
  }

  if (method === 'DELETE') {
    requireSystemPermission(actor, 'delete')
    const role = await findRoleById(id)
    if (!role) throw new HttpError(404, `角色不存在：${id}`)
    if (role.system) throw new HttpError(409, '系统角色不可删除')
    const params = new URL(req.url ?? '/', 'http://localhost').searchParams
    const transferTo = params.get('transferTo')?.trim() ?? ''
    const members = (await listAccounts()).filter((account) => account.roleCode === role.code)
    if (members.length > 0) {
      if (!transferTo) throw new HttpError(409, `角色仍有 ${members.length} 个账号，删除前请先迁移`)
      if (transferTo === role.code) throw new HttpError(400, '迁移目标不能是被删除角色')
      if (!(await findRoleByCode(transferTo))) {
        throw new HttpError(400, `迁移目标角色不存在：${transferTo}`)
      }
      await transferAccounts(role.code, transferTo)
    }
    await removeRole(id)
    send(res, 200, { code: 0, message: 'ok' })
    return
  }

  throw new HttpError(405, `不支持的方法：${method}`)
}

/** /api/accounts 系列：账号列表 / 角色绑定 */
async function handleAccounts(
  req: IncomingMessage,
  res: ServerResponse,
  segments: readonly string[],
  actor: MockAuthUser | null,
): Promise<void> {
  const method = (req.method ?? 'GET').toUpperCase()
  const sub = segments[2]

  if (sub == null) {
    if (method !== 'GET') throw new HttpError(405, `不支持的方法：${method}`)
    requireMenuAccess(actor, SYSTEM_MENU)
    const { page, pageSize, keyword, roleCode } = pageParams(req)
    const [roles, accounts] = await Promise.all([listRoles(), listAccounts()])
    let rows = accounts.map((account) => accountView(account, roles))
    if (keyword) {
      rows = rows.filter(
        (account) =>
          includesKeyword(account.username, keyword) || includesKeyword(account.name, keyword),
      )
    }
    if (roleCode) rows = rows.filter((account) => account.roleCode === roleCode)
    send(res, 200, {
      code: 0,
      message: 'ok',
      rows: pageSlice(rows, page, pageSize),
      total: rows.length,
    })
    return
  }

  if (segments.length === 4 && /^\d+$/.test(sub) && segments[3] === 'role') {
    if (method !== 'PUT') throw new HttpError(405, `不支持的方法：${method}`)
    requireSystemPermission(actor, 'edit')
    const account = await accountById(Number(sub))
    if (!account) throw new HttpError(404, `账号不存在：${sub}`)
    if (accountLocked(account)) throw new HttpError(400, '管理员账号不可改绑角色')
    const body = asPayload(await readBody(req))
    const roleCode = typeof body.roleCode === 'string' ? body.roleCode.trim() : ''
    if (!roleCode) throw new HttpError(400, '角色编码不能为空')
    if (!(await findRoleByCode(roleCode))) {
      throw new HttpError(400, `目标角色不存在：${roleCode}`)
    }
    const updated = (await bindAccountRole(account.id, roleCode)) ?? account
    const roles = await listRoles()
    send(res, 200, { code: 0, message: 'ok', data: accountView(updated, roles) })
    return
  }

  throw new HttpError(404, `未知子路径：${segments.slice(2).join('/')}`)
}

/**
 * 单字段过滤：对 row[field] 应用 query 里的一个或多个候选值。
 * - 无值 → 通过
 * - 字段是布尔 → 与候选值等值
 * - 字段是数组（tag 多选）→ 候选值任意命中
 * - 候选值有两个且字段可比较 → 范围 [start, end]
 * - 其余 → 单值精确
 */
function matchesField(row: Row, field: string, candidates: string[]): boolean {
  const clean = candidates.filter((v) => v !== '')
  if (clean.length === 0) return true
  const actual = (row as Record<string, unknown>)[field]

  if (typeof actual === 'boolean') {
    return clean.some((v) => (v === 'true') === actual)
  }
  if (Array.isArray(actual)) {
    return clean.some((v) => actual.some((item) => String(item) === v))
  }
  // 两值语义：范围（数字按数值，日期/日期时间按时间戳，其余字典序）
  if (clean.length === 2 && matchRange(actual, clean[0], clean[1])) return true
  return String(actual) === clean[0]
}

/** 单值等值：布尔按 true/false 字面量，数组字段任意命中，其余字符串相等 */
function matchValue(actual: unknown, candidate: string): boolean {
  if (typeof actual === 'boolean') return (candidate === 'true') === actual
  if (Array.isArray(actual)) return actual.some((item) => String(item) === candidate)
  return String(actual) === candidate
}

/**
 * 解析 YYYY-MM-DD[ HH:mm[:ss]] 为时间戳。
 * 纯日期按当天 00:00:00 或 23:59:59.999（endOfDay）补齐，避免
 * '2025-01-01' 与 '2025-01-01 00:00:00' 直接字典序比较时的边界误判。
 */
function timeOf(raw: string, endOfDay: boolean): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(raw.trim())
  if (!match) return null
  const [, y, mo, d, hh, mm, ss] = match
  const hasTime = hh !== undefined
  return new Date(
    Number(y),
    Number(mo) - 1,
    Number(d),
    hasTime ? Number(hh) : endOfDay ? 23 : 0,
    hasTime ? Number(mm) : endOfDay ? 59 : 0,
    hasTime ? Number(ss ?? 0) : endOfDay ? 59 : 0,
    !hasTime && endOfDay ? 999 : 0,
  ).getTime()
}

/** 区间匹配：数字按数值；日期/日期时间按时间戳；其余按字符串字典序 */
function matchRange(actual: unknown, start: string, end: string): boolean {
  if (typeof actual === 'number') {
    const [s, e] = [Number(start), Number(end)]
    return Number.isFinite(s) && Number.isFinite(e) && actual >= s && actual <= e
  }
  const value = String(actual)
  const from = timeOf(start, false)
  const to = timeOf(end, true)
  const at = timeOf(value, false)
  if (from !== null && to !== null && at !== null) return at >= from && at <= to
  return value >= start && value <= end
}

/** 比较操作符参数：field__gte=10（与前端 compare: 'suffix' 对齐） */
const COMPARE_PARAM = /^(.+)__(ne|gt|gte|lt|lte)$/

/** 比较过滤：数字优先，非数字按字符串字典序（日期可直接比较） */
function matchesCompare(actual: unknown, op: string, raw: string): boolean {
  const actualNum = Number(actual)
  const rawNum = Number(raw)
  if (Number.isFinite(actualNum) && Number.isFinite(rawNum)) {
    if (op === 'ne') return actualNum !== rawNum
    if (op === 'gt') return actualNum > rawNum
    if (op === 'gte') return actualNum >= rawNum
    if (op === 'lt') return actualNum < rawNum
    if (op === 'lte') return actualNum <= rawNum
  }
  const left = String(actual)
  if (op === 'ne') return left !== raw
  if (op === 'gt') return left > raw
  if (op === 'gte') return left >= raw
  if (op === 'lt') return left < raw
  if (op === 'lte') return left <= raw
  return true
}

/** 条件数组支持的操作符（未知操作符直接 400，避免静默返回全表） */
const CONDITION_OPS = new Set(['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'in', 'like', 'between'])

/** 条件数组里的单个操作符求值：op 显式声明，不再靠候选值数量猜语义 */
function matchCondition(actual: unknown, op: string, values: string[]): boolean {
  switch (op) {
    case 'eq':
    case 'in':
      return values.some((value) => matchValue(actual, value))
    case 'ne':
      return values.every((value) => !matchValue(actual, value))
    case 'like':
      return values.some((value) =>
        String(actual ?? '')
          .toLowerCase()
          .includes(value.toLowerCase()),
      )
    case 'between':
      return values.length === 2
        ? matchRange(actual, values[0], values[1])
        : values.some((value) => matchValue(actual, value))
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte':
      return values.every((value) => matchesCompare(actual, op, value))
    default:
      return true
  }
}

/** 统一过滤项：GET 的普通键不带 op，`field__op` 与条件数组都带 op */
interface FilterEntry {
  field: string
  op?: string
  values: string[]
}

/** 按过滤项逐行求值：op 走条件语义，无 op 保留 GET 的原始匹配语义 */
function applyEntries(rows: Row[], entries: FilterEntry[]): Row[] {
  return rows.filter((row) =>
    entries.every(({ field, op, values }) => {
      const actual = (row as Record<string, unknown>)[field]
      return op ? matchCondition(actual, op, values) : matchesField(row, field, values)
    }),
  )
}

/** 白名单过滤：普通键走 matchesField，`field__op` 键走比较，全部满足才算命中 */
function applyFilters(rows: Row[], params: URLSearchParams, fields: readonly string[]): Row[] {
  const allowed = new Set(fields)
  const entries: FilterEntry[] = []

  for (const key of new Set(params.keys())) {
    const compare = COMPARE_PARAM.exec(key)
    if (compare) {
      if (allowed.has(compare[1])) {
        entries.push({
          field: compare[1],
          op: compare[2],
          values: params.getAll(key).filter((value) => value !== ''),
        })
      }
      continue
    }
    if (allowed.has(key)) {
      entries.push({ field: key, values: params.getAll(key) })
    }
  }

  return applyEntries(rows, entries)
}

/**
 * 条件数组 → 过滤项：
 * - 只认白名单字段（未知字段忽略，与 GET 行为一致）；
 * - condition 缺省按 eq；未知操作符抛 400，避免拼错后静默返回全表；
 * - in 取 valueList，between 取 value（二元数组），其余取 value。
 */
function entriesFromConditions(conditions: unknown[], fields: readonly string[]): FilterEntry[] {
  const allowed = new Set(fields)
  const entries: FilterEntry[] = []

  for (const raw of conditions) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const item = raw as Record<string, unknown>
    const field = typeof item.name === 'string' ? item.name : ''
    if (!field || !allowed.has(field)) continue

    const op = typeof item.condition === 'string' ? item.condition : 'eq'
    if (!CONDITION_OPS.has(op)) throw new HttpError(400, `不支持的条件操作符：${op}`)

    const candidates = Array.isArray(item.valueList)
      ? item.valueList
      : Array.isArray(item.value)
        ? item.value
        : item.value === undefined || item.value === null
          ? []
          : [item.value]
    const values = candidates
      .filter((value) => value !== undefined && value !== null && value !== '')
      .map(String)
    if (values.length === 0) continue
    entries.push({ field, op, values })
  }

  return entries
}

/** 服务端排序：按数字或字符串比较；field 缺省表示不排序 */
function sortRows(rows: Row[], field: string | undefined, direction: 'asc' | 'desc'): Row[] {
  if (!field) return rows
  const dir = direction === 'desc' ? -1 : 1
  return [...rows].sort((a, b) => {
    const x = (a as Record<string, unknown>)[field]
    const y = (b as Record<string, unknown>)[field]
    const xn = Number(x)
    const yn = Number(y)
    const diff =
      x !== null && y !== null && Number.isFinite(xn) && Number.isFinite(yn)
        ? xn - yn
        : String(x).localeCompare(String(y))
    return diff * dir
  })
}

/** GET 排序：sortTag（字段名）+ sortDir（asc/desc） */
function applySort(rows: Row[], params: URLSearchParams): Row[] {
  const field = params.get('sortTag') ?? undefined
  const direction = (params.get('sortDir') ?? 'asc').toLowerCase() === 'desc' ? 'desc' : 'asc'
  return sortRows(rows, field, direction)
}

/** GET 列表：平铺分页参数 pageIndex/pageSize（默认 1/20，上限 200 防误传拉满全表） */
async function handleList(
  req: IncomingMessage,
  res: ServerResponse,
  table: JsonDb<Row>,
  searchable: readonly string[],
): Promise<void> {
  const params = new URL(req.url ?? '/', 'http://localhost').searchParams
  const pageIndex = Math.max(1, Number(params.get('pageIndex')) || 1)
  const pageSizeRaw = Number(params.get('pageSize')) || 20
  const pageSize = Math.min(Math.max(1, pageSizeRaw), 200)

  const filtered = applySort(applyFilters(await table.list(), params, searchable), params)
  const start = (pageIndex - 1) * pageSize
  send(res, 200, {
    code: 0,
    message: 'ok',
    rows: filtered.slice(start, start + pageSize),
    total: filtered.length,
  })
}

/** POST /search 的解析结果 */
interface BodySearch {
  conditions: unknown[]
  pageIndex: number
  pageSize: number
  sortTag?: string
  sortDir?: 'asc' | 'desc'
}

/**
 * 解析 POST /search 请求体：
 * - conditions 可选（缺省表示全量），出现时必须是数组；
 * - 分页/排序沿用平铺词汇，兼容 page: { pageIndex, pageSize } 嵌套写法。
 */
function parseBodySearch(body: Record<string, unknown>): BodySearch {
  if (body.conditions !== undefined && !Array.isArray(body.conditions)) {
    throw new HttpError(400, 'conditions 必须是数组')
  }
  const page =
    body.page && typeof body.page === 'object' && !Array.isArray(body.page)
      ? (body.page as Record<string, unknown>)
      : {}
  const pageIndex = Number(body.pageIndex ?? page.pageIndex)
  const pageSize = Number(body.pageSize ?? page.pageSize)
  const sortDir =
    body.sortDir === 'desc' || body.sortDir === 'asc' ? (body.sortDir as 'asc' | 'desc') : undefined

  return {
    conditions: (body.conditions as unknown[] | undefined) ?? [],
    pageIndex: Number.isFinite(pageIndex) ? pageIndex : 1,
    pageSize: Number.isFinite(pageSize) ? pageSize : 20,
    sortTag: typeof body.sortTag === 'string' ? body.sortTag : undefined,
    sortDir,
  }
}

/** POST /search：条件数组过滤 + 排序 + 分页（与 GET 共用白名单与匹配语义） */
async function handleBodySearch(
  res: ServerResponse,
  table: JsonDb<Row>,
  searchable: readonly string[],
  query: BodySearch,
): Promise<void> {
  const entries = entriesFromConditions(query.conditions, searchable)
  const pageIndex = Math.max(1, Math.floor(query.pageIndex))
  const pageSize = Math.min(Math.max(1, Math.floor(query.pageSize)), 200)
  const filtered = sortRows(
    applyEntries(await table.list(), entries),
    query.sortTag,
    query.sortDir ?? 'asc',
  )
  const start = (pageIndex - 1) * pageSize
  send(res, 200, {
    code: 0,
    message: 'ok',
    rows: filtered.slice(start, start + pageSize),
    total: filtered.length,
  })
}

/** POST 新增：服务端默认值 + body 业务字段 + 分配自增 id；只读表 405 */
async function handleCreate(
  res: ServerResponse,
  table: JsonDb<Row>,
  defaults: Partial<Row> & Record<string, unknown>,
  payload: Record<string, unknown>,
): Promise<void> {
  const row = await table.create({ ...defaults, ...payload })
  send(res, 201, { code: 0, message: 'ok', data: row })
}

/** PUT /:id 更新：patch 合并，行不存在返回 404 */
async function handleUpdate(
  req: IncomingMessage,
  res: ServerResponse,
  table: JsonDb<Row>,
  id: number,
): Promise<void> {
  const patch = asPayload(await readBody(req))
  const row = await table.update(id, patch)
  send(res, 200, { code: 0, message: 'ok', data: row })
}

/** DELETE /:id 单删 */
async function handleRemove(res: ServerResponse, table: JsonDb<Row>, id: number): Promise<void> {
  await table.remove(id)
  send(res, 200, { code: 0, message: 'ok' })
}

/**
 * DELETE ?ids=1,2,3 / ?ids=1&ids=2 批删（空 ids 报 400）。
 *
 * 两种格式都必须支持：前端 `idsFormat` 可配置为 comma 或 repeat（见 src/api/table.ts），
 * `getAll` 拿到全部重复键后再按逗号拆分，避免 repeat 只删首个 id。
 */
async function handleBatchRemove(
  req: IncomingMessage,
  res: ServerResponse,
  table: JsonDb<Row>,
): Promise<void> {
  const params = new URL(req.url ?? '/', 'http://localhost').searchParams
  const ids = params
    .getAll('ids')
    .flatMap((value) => value.split(','))
    .map((s) => Number(s))
    .filter((n) => Number.isFinite(n) && n > 0)
  if (ids.length === 0) throw new HttpError(400, '缺少有效的 ids 参数')
  const deleted = await table.removeMany(ids)
  send(res, 200, { code: 0, message: 'ok', data: { deleted } })
}

/** 简单延迟：只有 options 接口用它模拟网络往返；MOCK_DELAY=0 时跳过 */
function sleep(ms: number): Promise<void> {
  if (process.env.MOCK_DELAY === '0') return Promise.resolve()
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 商品页远程选项的静态字典（品类/品牌），树形接口从实盘行数据分组派生 */
const PRODUCT_CATEGORIES = ['食品饮料', '家用电器', '数码配件', '美妆个护', '图书文娱'] as const
const PRODUCT_BRANDS = ['果丰', '青禾', '极数', '云裳', '阅享', '能量'] as const

/**
 * 处理 /api/<table>/options/<name> 远程选项请求（ProSearch 的 request() 消费）。
 * 选项的 value 与业务行字段等值（如品牌选项 value='果丰'），保证选中后能直接作为
 * 查询参数命中列表精确过滤。
 * 目前仅 products 演示三例：
 * - categories      扁平 select（品类）
 * - brands          扁平 select（品牌）
 * - category-tree   二级树（品类 → 品类下真实品牌），供 tree-select / cascader
 */
async function handleOptions(res: ServerResponse, key: TableKey, name: string): Promise<void> {
  await sleep(250) // 模拟网络往返
  if (key !== 'products') throw new HttpError(404, `表 ${key} 暂未提供远程选项`)

  const rows = await getTables().products.list()
  let data: SearchOption[] = []

  if (name === 'categories') {
    data = PRODUCT_CATEGORIES.map((label) => ({ label, value: label }))
  } else if (name === 'brands') {
    data = PRODUCT_BRANDS.map((label) => ({ label, value: label }))
  } else if (name === 'category-tree') {
    // 二级树：品类为父节点，叶子是品牌。
    // 注意：同一品牌可能跨多个品类上架（种子按 i%6 轮转品牌），而 antd tree 要求
    // value/key 在整棵树内唯一，重复就会告警（"Same value exist in the tree"）。
    // 因此每个品牌只挂在其「主打品类」下一次（该品牌商品数最多的品类），
    // 叶子 value 仍与行 brand 等值——选中后 brand=<品牌> 精确过滤，跨品类命中该品牌全部商品。
    const categoryBrandCount = new Map<string, Map<string, number>>()
    for (const row of rows) {
      const category = String((row as { category?: string }).category ?? '')
      const brand = String((row as { brand?: string }).brand ?? '')
      if (!category || !brand) continue
      const byBrand = categoryBrandCount.get(category) ?? new Map<string, number>()
      byBrand.set(brand, (byBrand.get(brand) ?? 0) + 1)
      categoryBrandCount.set(category, byBrand)
    }
    // brand → 主打品类：取出现数量最多的品类（并列时取第一个遇到的，保证稳定）
    const brandPrimaryCategory = new Map<string, string>()
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] as { category?: string; brand?: string }
      if (!row.category || !row.brand) continue
      const best = brandPrimaryCategory.get(row.brand)
      const got = categoryBrandCount.get(row.category)?.get(row.brand) ?? 0
      const bestGot = best ? (categoryBrandCount.get(best)?.get(row.brand) ?? 0) : -1
      if (got > bestGot) brandPrimaryCategory.set(row.brand, row.category)
    }
    // 按主打品类分组，保证每个品牌只出现一次
    const byPrimaryCategory = new Map<string, Set<string>>()
    for (const [brand, category] of brandPrimaryCategory) {
      if (!byPrimaryCategory.has(category)) byPrimaryCategory.set(category, new Set())
      byPrimaryCategory.get(category)!.add(brand)
    }
    data = [...byPrimaryCategory.entries()].map(([category, brands]) => ({
      label: category,
      value: category,
      children: [...brands].map((brand) => ({ label: brand, value: brand })),
    }))
  } else {
    throw new HttpError(404, `未知选项：${name}`)
  }

  send(res, 200, { code: 0, message: 'ok', data })
}

/** 远程选项路由是否命中：/api/<table>/options/<name>（三段式，落到通用 CRUD 之前拦截） */
function isOptionsPath(segments: readonly string[]): boolean {
  return segments.length === 4 && segments[2] === 'options'
}

/** 无权限统一文案（HTTP 403） */
const PERMISSION_DENIED = '无权限执行该操作'

/** 页面/列表读取：要求 `model.<table>` 菜单键 */
function requireMenu(actor: MockAuthUser, key: TableKey): void {
  requireMenuAccess(actor, `model.${key}`)
}

/** 写操作：要求对应资源级动作码（`model.<table>:<action>`） */
function requireAction(actor: MockAuthUser, key: TableKey, code: string): void {
  if (!hasPermission(actor, `model.${key}:${code}`)) throw new HttpError(403, PERMISSION_DENIED)
}

/**
 * 业务表授权矩阵（认证已通过后执行）：
 * - GET 列表 / POST search / options → 菜单键；
 * - POST 新增 → add；PUT → edit；DELETE 单删 → delete；DELETE 集合 → batchDelete。
 * 未知子路径/方法不在此拦截，交给后续 404/405；授权必须先于只读表 405。
 * `MOCK_AUTH=0` 时 actor 为 null，整段跳过。
 */
function authorizeTable(
  actor: MockAuthUser | null,
  key: TableKey,
  method: string,
  segments: readonly string[],
): void {
  if (!actor) return
  const sub = segments[2]
  if (sub == null && method === 'GET') return requireMenu(actor, key)
  if (segments.length === 3 && sub === 'search') return requireMenu(actor, key)
  if (sub == null) {
    if (method === 'POST') return requireAction(actor, key, 'add')
    if (method === 'DELETE') return requireAction(actor, key, 'batchDelete')
    return
  }
  if (/^\d+$/.test(sub)) {
    if (method === 'PUT') return requireAction(actor, key, 'edit')
    if (method === 'DELETE') return requireAction(actor, key, 'delete')
  }
}

/**
 * 插件入口：把 /api 前缀请求分发到各表。返回 true 表示已消费（含错误响应），
 * 返回 false 表示不属于 mock 路由（交给下个中间件）。
 */
export async function handleRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const segments = url.pathname.split('/').filter(Boolean)
  if (segments[0] !== 'api' || segments.length < 2) return false

  // 认证接口：/api/auth/*（登录/刷新公开，me/logout 自行校验）
  if (segments[1] === 'auth') {
    await handleAuth(req, res, segments)
    return true
  }

  // 业务接口鉴权：文件 GET 保持公开（<img> 无法携带 Bearer），其余需有效 access token
  const publicFileGet = segments[1] === 'files' && req.method === 'GET'
  let actor: MockAuthUser | null = null
  if (isAuthEnabled() && !publicFileGet) {
    actor = await verifyAccessToken(req)
    if (!actor) {
      send(res, 401, { code: 401, message: '登录已过期，请重新登录' })
      return true
    }
  }

  // 角色 / 账号管理：独立于业务表 CRUD，授权校验在 handleRoles / handleAccounts 内
  if (segments[1] === 'roles') {
    await run(res, () => handleRoles(req, res, segments, actor))
    return true
  }
  if (segments[1] === 'accounts') {
    await run(res, () => handleAccounts(req, res, segments, actor))
    return true
  }

  // 文件上传/下载：/api/files 系列，独立于各表 CRUD（见 mock/files.ts）
  if (segments[1] === 'files') {
    if (req.method === 'POST') {
      await run(res, () => handleUpload(req, res))
    } else if (req.method === 'GET' && segments[2]) {
      await handleDownload(res, segments[2])
    } else {
      send(res, 405, { code: 405, message: '方法不允许' })
    }
    return true
  }

  // 业务表选项接口优先：/api/products/options/categories 等，不落入通用 CRUD 的集合/行处理
  if (isOptionsPath(segments)) {
    const key = segments[1]
    if (!isTableKey(key)) {
      send(res, 404, { code: 404, message: `未知资源：${segments[1]}` })
      return true
    }
    await run(res, async () => {
      if (actor) requireMenu(actor, key)
      await handleOptions(res, key, segments[3])
    })
    return true
  }

  const key = segments[1]
  if (!isTableKey(key)) {
    send(res, 404, { code: 404, message: `未知资源：${segments[1]}` })
    return true
  }

  const table = getTables()[key]
  const searchable = SEARCHABLE[key]
  const readonly = READONLY_TABLES.includes(key)
  const method = (req.method ?? 'GET').toUpperCase()
  const sub = segments[2]

  await run(res, async () => {
    // 授权先于只读表 405：viewer 写 logs 得到 403，admin 才得到 405
    authorizeTable(actor, key, method, segments)
    if (sub == null) {
      // 集合级：list / create / batchDelete
      if (method === 'GET') return handleList(req, res, table, searchable)
      if (method === 'POST') {
        if (readonly) throw new HttpError(405, `${method} 不允许（只读表）`)
        return handleCreate(res, table, SERVER_DEFAULTS[key], asPayload(await readBody(req)))
      }
      if (method === 'DELETE') {
        if (readonly) throw new HttpError(405, `${method} 不允许（只读表）`)
        return handleBatchRemove(req, res, table)
      }
      throw new HttpError(405, `不支持的方法：${method}`)
    }
    // 集合查询专用路径：/api/<table>/search（查询与新增分属不同 URL，只读表同样允许）
    if (segments.length === 3 && sub === 'search') {
      if (method !== 'POST') throw new HttpError(405, `不支持的方法：${method}`)
      const payload = asPayload(await readBody(req))
      return handleBodySearch(res, table, searchable, parseBodySearch(payload))
    }
    if (!/^\d+$/.test(sub)) {
      throw new HttpError(404, `未知子路径：${sub}`)
    }
    const id = Number(sub)
    if (method === 'PUT') {
      if (readonly) throw new HttpError(405, `${method} 不允许（只读表）`)
      return handleUpdate(req, res, table, id)
    }
    if (method === 'DELETE') {
      if (readonly) throw new HttpError(405, `${method} 不允许（只读表）`)
      return handleRemove(res, table, id)
    }
    throw new HttpError(405, `不支持的方法：${method}`)
  })

  return true
}
