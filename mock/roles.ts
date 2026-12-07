/**
 * 角色 / 账号 Mock 存储与权限解析。
 *
 * - 服务端能力声明（菜单 × 支持动作）集中在此，是资源级权限的唯一来源；
 * - 角色以数据表形式存在（`data/roles.json`，首次访问时种子落盘），支持 CRUD；
 * - 账号在进程内存中维护 `roleCode`，登录 / me / 每次业务请求都按角色实时解析权限；
 * - 系统角色仅 `admin` / `viewer`：
 *   - `admin` 不落库菜单与权限，解析时恒取「全部菜单 + 全部动作」，避免管理员自锁；
 *   - `viewer` 允许管理员编辑名称与权限矩阵，但不可删除、code 不可改。
 *
 * 仅 Node 侧使用，不进入前端 bundle。
 */
import {
  ALL_MENU_KEYS,
  ALL_SCOPED_PERMISSIONS,
  isKnownMenu,
  isValidScopedPermission,
  MODEL_MENU_KEYS,
  scoped,
  TABLE_ACTIONS,
} from './capabilities.ts'
import { openTable, type JsonDb } from './db.ts'
import { DATA_DIR } from './paths.ts'

// 能力声明是对外契约的一部分：从 roles.ts / auth.ts 导入的既有路径继续可用
export * from './capabilities.ts'

/** viewer 基线：只保留各表声明了 view 的动作 */
const VIEW_PERMISSIONS = Object.entries(TABLE_ACTIONS).flatMap(([menuKey, codes]) =>
  codes.includes('view') ? [`${menuKey}:view`] : [],
)

/** editor：所有页面可查看，订单可写（订单声明的全部动作） */
const ORDERS_ACTIONS = TABLE_ACTIONS['model.orders'] ?? []
const EDITOR_PERMISSIONS = [
  ...new Set([...VIEW_PERMISSIONS, ...scoped('model.orders', ORDERS_ACTIONS)]),
]

/** auditor 示例角色：只读 + 发票导出 */
const AUDITOR_PERMISSIONS = [...VIEW_PERMISSIONS, 'model.invoices:export']

/* -------------------------------------------------------------------------- */
/* 角色数据                                                                     */
/* -------------------------------------------------------------------------- */

/** 角色表行：admin 的 menus / permissions 不落库，解析时恒取全量 */
export interface RoleRow {
  id: number
  /** 唯一编码：`^[a-z][a-z0-9_-]{1,31}$`，创建后不可改 */
  code: string
  name: string
  /** 系统角色：仅 admin / viewer；不可删除，code 不可改 */
  system: boolean
  /** 可见菜单键 */
  menus: string[]
  /** 资源级动作码，必须属于 menus 对应菜单 */
  permissions: string[]
}

/** 角色列表返回形状：附带成员数，admin 返回解析后的全量权限 */
export interface RoleView extends RoleRow {
  memberCount: number
}

/** 角色编码格式 */
export const ROLE_CODE_PATTERN = /^[a-z][a-z0-9_-]{1,31}$/

/**
 * 种子结构版本：能力声明或种子形状变化时递增。
 * 已落盘的 roles.json / accounts.json 版本不一致时会在首次读取时执行迁移。
 */
const ROLE_SEED_VERSION = 2
const ACCOUNT_SEED_VERSION = 1

/** 角色种子：系统角色 admin / viewer + 示例角色 editor / auditor */
function roleSeed(): RoleRow[] {
  return [
    {
      id: 1,
      code: 'admin',
      name: '管理员',
      system: true,
      menus: [],
      permissions: [],
    },
    {
      id: 2,
      code: 'viewer',
      name: '只读用户',
      system: true,
      menus: [...MODEL_MENU_KEYS],
      permissions: [...VIEW_PERMISSIONS],
    },
    {
      id: 3,
      code: 'editor',
      name: '运营编辑',
      system: false,
      menus: [...MODEL_MENU_KEYS],
      permissions: [...EDITOR_PERMISSIONS],
    },
    {
      id: 4,
      code: 'auditor',
      name: '审计员',
      system: false,
      menus: [...MODEL_MENU_KEYS],
      permissions: [...AUDITOR_PERMISSIONS],
    },
  ]
}

/** 行 id 最大值（迁移追加种子行时分配新 id） */
function maxRowId(rows: readonly { id: number }[]): number {
  return rows.length ? Math.max(...rows.map((row) => row.id)) : 0
}

/**
 * 角色种子迁移：
 * - 丢弃非法 / 重复编码，清洗已下线菜单与动作；
 * - 强制 admin / viewer 为系统角色，admin 的菜单与权限始终留空（解析时恒取全量）；
 * - 缺失的系统角色补种，避免历史文件缺少基线导致无人可用。
 */
export function migrateRoles(rows: RoleRow[]): RoleRow[] {
  const migrated: RoleRow[] = []
  const seenCodes = new Set<string>()

  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue
    const code = typeof raw.code === 'string' ? raw.code : ''
    if (!ROLE_CODE_PATTERN.test(code) || seenCodes.has(code)) continue
    seenCodes.add(code)

    const isSystem = code === 'admin' || code === 'viewer'
    const rawMenus = Array.isArray(raw.menus) ? raw.menus : []
    const rawPermissions = Array.isArray(raw.permissions) ? raw.permissions : []
    const menus = code === 'admin' ? [] : rawMenus.filter((menu) => isKnownMenu(menu))
    const permissions =
      code === 'admin' ? [] : rawPermissions.filter((item) => isValidScopedPermission(item, menus))

    migrated.push({
      id: Number.isInteger(raw.id) ? raw.id : maxRowId(migrated) + 1,
      code,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : code,
      system: isSystem ? true : raw.system === true,
      menus,
      permissions,
    })
  }

  for (const seed of roleSeed().filter((role) => role.code === 'admin' || role.code === 'viewer')) {
    if (seenCodes.has(seed.code)) continue
    migrated.push({ ...seed, id: maxRowId(migrated) + 1 })
    seenCodes.add(seed.code)
  }

  return migrated
}

/** 角色表实例：首次访问才建表（读取 MOCK_DATA_DIR） */
let rolesTable: JsonDb<RoleRow> | null = null

function rolesDb(): JsonDb<RoleRow> {
  if (!rolesTable) {
    rolesTable = openTable<RoleRow>(DATA_DIR, 'roles', roleSeed, {
      seedVersion: ROLE_SEED_VERSION,
      migrate: migrateRoles,
    })
  }
  return rolesTable
}

/**
 * 角色解析后的有效权限：admin 恒为全量。
 * 普通角色读取时过滤已下线菜单 / 动作，兼容能力声明变更前落库的历史数据。
 */
export function effectiveRole(role: RoleRow): { menus: string[]; permissions: string[] } {
  if (role.code === 'admin') {
    return { menus: [...ALL_MENU_KEYS], permissions: [...ALL_SCOPED_PERMISSIONS] }
  }
  const menus = role.menus.filter((menu) => isKnownMenu(menu))
  const permissions = role.permissions.filter((code) => isValidScopedPermission(code, menus))
  return { menus, permissions }
}

/** 全部角色行 */
export async function listRoles(): Promise<RoleRow[]> {
  return rolesDb().list()
}

/** 按 id 查角色 */
export async function findRoleById(id: number): Promise<RoleRow | undefined> {
  return (await rolesDb().list()).find((role) => role.id === id)
}

/** 按 code 查角色 */
export async function findRoleByCode(code: string): Promise<RoleRow | undefined> {
  return (await rolesDb().list()).find((role) => role.code === code)
}

/** 新建角色输入：code 唯一性 / 权威校验由路由层负责 */
export interface RoleInput {
  code: string
  name: string
  menus: string[]
  permissions: string[]
}

/** 新建普通角色（system 恒为 false） */
export async function createRole(input: RoleInput): Promise<RoleRow> {
  return rolesDb().create({ ...input, system: false })
}

/** 更新角色可写字段（code / system 由路由层保护） */
export async function updateRoleRow(
  id: number,
  patch: Partial<Pick<RoleRow, 'name' | 'menus' | 'permissions'>>,
): Promise<RoleRow> {
  return rolesDb().update(id, patch as Record<string, unknown>)
}

/** 删除角色 */
export async function removeRole(id: number): Promise<void> {
  await rolesDb().remove(id)
}

/* -------------------------------------------------------------------------- */
/* 账号数据（落盘 accounts.json；演示账号固定，角色绑定可调整）                    */
/* -------------------------------------------------------------------------- */

export interface MockAccount {
  id: number
  username: string
  password: string
  name: string
  /** 绑定的角色编码 */
  roleCode: string
}

/** 演示账号种子：首次建表或迁移补齐时使用 */
function accountSeed(): MockAccount[] {
  return [
    { id: 1, username: 'admin', password: 'admin123', name: '管理员', roleCode: 'admin' },
    { id: 2, username: 'editor', password: 'editor123', name: '运营编辑', roleCode: 'editor' },
    { id: 3, username: 'viewer', password: 'viewer123', name: '只读用户', roleCode: 'viewer' },
  ]
}

/**
 * 账号种子迁移：
 * - 丢弃非法 / 重复账号；
 * - admin 账号强制绑定 admin 角色（唯一超级管理员不能因历史数据自锁）；
 * - 缺失的演示账号补种，保留已有账号的角色绑定。
 */
export function migrateAccounts(rows: MockAccount[]): MockAccount[] {
  const migrated: MockAccount[] = []
  const seenUsernames = new Set<string>()

  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue
    if (!Number.isInteger(raw.id) || typeof raw.username !== 'string') continue
    if (seenUsernames.has(raw.username)) continue
    seenUsernames.add(raw.username)
    migrated.push({
      id: raw.id,
      username: raw.username,
      password: typeof raw.password === 'string' ? raw.password : '',
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : raw.username,
      roleCode:
        raw.username === 'admin'
          ? 'admin'
          : typeof raw.roleCode === 'string' && raw.roleCode
            ? raw.roleCode
            : 'viewer',
    })
  }

  let nextId = maxRowId(migrated) + 1
  for (const seed of accountSeed()) {
    if (seenUsernames.has(seed.username)) continue
    migrated.push({ ...seed, id: nextId++ })
    seenUsernames.add(seed.username)
  }

  return migrated
}

/** 账号表实例：首次访问才建表（读取 MOCK_DATA_DIR） */
let accountsTable: JsonDb<MockAccount> | null = null

function accountsDb(): JsonDb<MockAccount> {
  if (!accountsTable) {
    accountsTable = openTable<MockAccount>(DATA_DIR, 'accounts', accountSeed, {
      seedVersion: ACCOUNT_SEED_VERSION,
      migrate: migrateAccounts,
    })
  }
  return accountsTable
}

/** 全部账号（原子操作在 roles.ts 内完成，routes 只读快照） */
export async function listAccounts(): Promise<MockAccount[]> {
  return accountsDb().list()
}

export async function accountById(id: number): Promise<MockAccount | undefined> {
  return (await accountsDb().list()).find((account) => account.id === id)
}

export async function accountByUsername(username: string): Promise<MockAccount | undefined> {
  return (await accountsDb().list()).find((account) => account.username === username)
}

/** 管理员账号固定绑定 admin 角色，避免唯一超级管理员被降权 */
export function accountLocked(account: MockAccount): boolean {
  return account.username === 'admin'
}

/** 修改账号角色绑定；返回更新后的账号，账号不存在返回 undefined */
export async function bindAccountRole(
  id: number,
  roleCode: string,
): Promise<MockAccount | undefined> {
  const account = await accountById(id)
  if (!account) return undefined
  return accountsDb().update(id, { roleCode })
}

/** 把某角色下的所有账号迁移到目标角色，返回迁移数量 */
export async function transferAccounts(fromCode: string, toCode: string): Promise<number> {
  const accounts = await accountsDb().list()
  const matched = accounts.filter((account) => account.roleCode === fromCode)
  for (const account of matched) {
    await accountsDb().update(account.id, { roleCode: toCode })
  }
  return matched.length
}

/** 角色成员数（纯计算，调用方先取账号快照以避免重复读表） */
export function memberCount(roleCode: string, accounts: readonly MockAccount[]): number {
  return accounts.filter((account) => account.roleCode === roleCode).length
}

/* -------------------------------------------------------------------------- */
/* 权限解析                                                                     */
/* -------------------------------------------------------------------------- */

/** 下发给前端的用户形状（wire 形状不变：menus + permissions） */
export interface ResolvedUser {
  id: number
  username: string
  name: string
  /** 角色编码（如 admin / editor / 自定义角色） */
  role: string
  menus: string[]
  permissions: string[]
}

/**
 * 按账号当前绑定的角色实时解析权限。
 * 角色被删除且未迁移（理论上不会发生）时回退为空权限，仍可登录。
 */
export async function resolveUser(account: MockAccount): Promise<ResolvedUser> {
  const role = await findRoleByCode(account.roleCode)
  const effective = role ? effectiveRole(role) : { menus: [], permissions: [] }
  return {
    id: account.id,
    username: account.username,
    name: account.name,
    role: account.roleCode,
    menus: effective.menus,
    permissions: effective.permissions,
  }
}

/** 角色列表视图：解析后的有效菜单/权限 + 成员数 */
export async function listRoleViews(): Promise<RoleView[]> {
  const [roles, accounts] = await Promise.all([listRoles(), listAccounts()])
  return roles.map((role) => toRoleView(role, accounts))
}

/** 单个角色视图（账号快照由调用方传入，保证同一响应内成员数一致） */
export function toRoleView(role: RoleRow, accounts: readonly MockAccount[]): RoleView {
  return {
    ...role,
    ...effectiveRole(role),
    memberCount: memberCount(role.code, accounts),
  }
}
