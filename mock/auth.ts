/**
 * Mock 认证：登录 / 刷新 / 当前用户 / 登出 + Bearer 校验。
 *
 * 仅 Node 侧使用，token 存进程内存（dev server 重启即失效，符合演示预期）。
 * 与业务表路由解耦：本文件不反向依赖 mock/routes.ts。
 *
 * 环境变量：
 * - `MOCK_AUTH=0`：关闭业务接口鉴权（仍提供认证接口），供既有集成测试使用；
 * - `MOCK_AUTH=1` 或不设：校验除登录 / 刷新 / 文件 GET 以外的 `/api/*`；
 * - `MOCK_ACCESS_TTL`：access token 有效期（秒），默认 900；
 * - `MOCK_REFRESH_TTL`：refresh token 有效期（秒），默认 7 天。
 */
import type { IncomingMessage, ServerResponse } from 'node:http'

import type { ApiResponse } from './types.ts'

export interface MockAuthUser {
  id: number
  username: string
  name: string
  role: 'admin' | 'editor' | 'viewer'
  /** 可进入的菜单键（`model.<table>`）；沿用前端命名约定，不反向依赖 src 类型 */
  menus: string[]
  /** 资源级动作码（`model.<table>:<action>`） */
  permissions: string[]
}

interface Account {
  password: string
  user: MockAuthUser
}

interface AccessSession {
  userId: number
  expiresAt: number
  refreshToken: string
}

interface RefreshSession {
  userId: number
  expiresAt: number
}

/**
 * 服务端能力声明：每张表允许哪些动作。
 *
 * 这是后端授权数据的唯一来源——资源级权限只从这里生成，前端不再维护
 * `ModelDef.permissions`；新增/下线某个表的按钮能力，只改这里。
 */
const ORDERS_ACTIONS = ['add', 'edit', 'delete', 'batchDelete', 'view']
export const TABLE_ACTIONS: Record<string, readonly string[]> = {
  'model.users': ['add', 'edit', 'delete', 'view', 'batchDelete'],
  'model.orders': ORDERS_ACTIONS,
  'model.products': ['add', 'edit', 'delete', 'batchDelete', 'view'],
  'model.contacts': ['add', 'edit', 'delete', 'batchDelete'],
  'model.articles': ['add', 'edit', 'delete'],
  'model.invoices': ['view', 'export'],
  'model.tasks': ['add', 'edit', 'delete', 'import'],
  'model.logs': [],
}

/** 全部菜单键（与 src/types/menu.ts 的 MenuKey 保持一致） */
const ALL_MENUS = Object.keys(TABLE_ACTIONS)

/** 资源级动作码：菜单键 + 动作（`model.<table>:<action>`） */
function scoped(menuKey: string, codes: readonly string[]): string[] {
  return codes.map((code) => `${menuKey}:${code}`)
}

/** admin：所有表声明的全部动作 */
const ALL_SCOPED_PERMISSIONS = Object.entries(TABLE_ACTIONS).flatMap(([menuKey, codes]) =>
  scoped(menuKey, codes),
)

/** viewer：只保留各表声明了 view 的菜单（viewer 基线，也是 editor 的基线） */
const VIEW_PERMISSIONS = Object.entries(TABLE_ACTIONS).flatMap(([menuKey, codes]) =>
  codes.includes('view') ? [`${menuKey}:view`] : [],
)

/** editor：所有页面可查看，仅订单可写（订单声明的全部动作） */
const EDITOR_PERMISSIONS = [
  ...new Set([...VIEW_PERMISSIONS, ...scoped('model.orders', ORDERS_ACTIONS)]),
]

const ACCOUNTS: Account[] = [
  {
    password: 'admin123',
    user: {
      id: 1,
      username: 'admin',
      name: '管理员',
      role: 'admin',
      menus: ALL_MENUS,
      permissions: ALL_SCOPED_PERMISSIONS,
    },
  },
  {
    password: 'editor123',
    user: {
      id: 2,
      username: 'editor',
      name: '运营编辑',
      role: 'editor',
      menus: ALL_MENUS,
      permissions: EDITOR_PERMISSIONS,
    },
  },
  {
    password: 'viewer123',
    user: {
      id: 3,
      username: 'viewer',
      name: '只读用户',
      role: 'viewer',
      menus: ALL_MENUS,
      permissions: VIEW_PERMISSIONS,
    },
  },
]

const accessTokens = new Map<string, AccessSession>()
const refreshTokens = new Map<string, RefreshSession>()

class AuthError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** 业务接口是否需要 Bearer 校验（默认开启，测试显式设 0） */
export function isAuthEnabled(): boolean {
  return process.env.MOCK_AUTH !== '0'
}

function secondsEnv(name: string, fallback: number): number {
  const value = Number(process.env[name])
  return Number.isFinite(value) && value > 0 ? value : fallback
}

function randomToken(): string {
  const cryptoApi = globalThis.crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

function userById(id: number): MockAuthUser | undefined {
  return ACCOUNTS.find((account) => account.user.id === id)?.user
}

function send(res: ServerResponse, status: number, body: ApiResponse): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

function sendUnauthorized(res: ServerResponse, message = '登录已过期，请重新登录'): void {
  send(res, 401, { code: 401, message })
}

function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim()
      if (!raw) return resolve({})
      try {
        const parsed = JSON.parse(raw) as unknown
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('not an object')
        }
        resolve(parsed as Record<string, unknown>)
      } catch {
        reject(new AuthError(400, '请求体必须是 JSON 对象'))
      }
    })
    req.on('error', () => reject(new AuthError(400, '读取请求体失败')))
  })
}

function tokenOf(req: IncomingMessage): string | null {
  const header = req.headers.authorization
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return null
  const token = header.slice('Bearer '.length).trim()
  return token || null
}

/** 是否可进入指定菜单（`model.<table>`） */
export function hasMenu(user: MockAuthUser, menuKey: string): boolean {
  return user.menus.includes(menuKey)
}

/** 是否拥有指定动作权限码 */
export function hasPermission(user: MockAuthUser, code: string): boolean {
  return user.permissions.includes(code)
}

/** 校验 access token：有效则返回用户，并顺手清理过期项 */
export function verifyAccessToken(req: IncomingMessage): MockAuthUser | null {
  const token = tokenOf(req)
  if (!token) return null
  const session = accessTokens.get(token)
  if (!session) return null
  if (session.expiresAt <= Date.now()) {
    accessTokens.delete(token)
    return null
  }
  return userById(session.userId) ?? null
}

function issueSession(user: MockAuthUser): {
  accessToken: string
  refreshToken: string
  expiresIn: number
} {
  const accessToken = randomToken()
  const refreshToken = randomToken()
  const accessTtl = secondsEnv('MOCK_ACCESS_TTL', 900)
  const refreshTtl = secondsEnv('MOCK_REFRESH_TTL', 7 * 24 * 60 * 60)
  const now = Date.now()

  accessTokens.set(accessToken, {
    userId: user.id,
    expiresAt: now + accessTtl * 1000,
    refreshToken,
  })
  refreshTokens.set(refreshToken, {
    userId: user.id,
    expiresAt: now + refreshTtl * 1000,
  })

  return { accessToken, refreshToken, expiresIn: accessTtl }
}

async function handleLogin(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = await readJson(req)
  const username = typeof body.username === 'string' ? body.username.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (!username || !password) {
    send(res, 400, { code: 400, message: '用户名和密码不能为空' })
    return
  }

  const account = ACCOUNTS.find((item) => item.user.username === username)

  if (!account || account.password !== password) {
    send(res, 401, { code: 401, message: '用户名或密码错误' })
    return
  }

  const tokens = issueSession(account.user)
  send(res, 200, {
    code: 0,
    message: 'ok',
    data: { ...tokens, user: account.user },
  })
}

async function handleRefresh(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = await readJson(req)
  const refreshToken = typeof body.refreshToken === 'string' ? body.refreshToken : ''
  const session = refreshTokens.get(refreshToken)

  if (!session || session.expiresAt <= Date.now()) {
    if (refreshToken) refreshTokens.delete(refreshToken)
    sendUnauthorized(res, '登录已过期，请重新登录')
    return
  }

  const user = userById(session.userId)
  if (!user) {
    refreshTokens.delete(refreshToken)
    sendUnauthorized(res)
    return
  }

  // 轮换：旧 refresh token 立即失效，同时清掉其关联的 access token
  refreshTokens.delete(refreshToken)
  for (const [token, item] of accessTokens) {
    if (item.refreshToken === refreshToken) accessTokens.delete(token)
  }

  const tokens = issueSession(user)
  send(res, 200, { code: 0, message: 'ok', data: tokens })
}

function handleMe(req: IncomingMessage, res: ServerResponse): void {
  const user = verifyAccessToken(req)
  if (!user) {
    sendUnauthorized(res)
    return
  }
  send(res, 200, { code: 0, message: 'ok', data: user })
}

function handleLogout(req: IncomingMessage, res: ServerResponse): void {
  const token = tokenOf(req)
  if (token) {
    const session = accessTokens.get(token)
    if (session) {
      accessTokens.delete(token)
      refreshTokens.delete(session.refreshToken)
    }
  }
  send(res, 200, { code: 0, message: 'ok' })
}

/** 认证路由入口：/api/auth/login|refresh|me|logout */
export async function handleAuth(
  req: IncomingMessage,
  res: ServerResponse,
  segments: readonly string[],
): Promise<void> {
  const method = (req.method ?? 'GET').toUpperCase()
  const action = segments[2]

  try {
    if (action === 'login' && method === 'POST') return await handleLogin(req, res)
    if (action === 'refresh' && method === 'POST') return await handleRefresh(req, res)
    if (action === 'me' && method === 'GET') return handleMe(req, res)
    if (action === 'logout' && method === 'POST') return handleLogout(req, res)

    if (!['login', 'refresh', 'me', 'logout'].includes(action ?? '')) {
      send(res, 404, { code: 404, message: `未知认证接口：${action ?? ''}` })
      return
    }
    send(res, 405, { code: 405, message: `不支持的方法：${method}` })
  } catch (error) {
    if (error instanceof AuthError) {
      send(res, error.status, { code: error.status, message: error.message })
      return
    }
    send(res, 500, { code: 500, message: '认证服务内部错误' })
  }
}
