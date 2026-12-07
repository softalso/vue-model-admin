/**
 * Mock 认证：登录 / 刷新 / 当前用户 / 登出 + Bearer 校验。
 *
 * 仅 Node 侧使用，token 存进程内存（dev server 重启即失效，符合演示预期）。
 * 账号权限不再静态挂在账号上：登录 / me / 每次请求都按 `roleCode` 实时解析角色，
 * 角色改动对后续请求立即生效（见 mock/roles.ts）。
 *
 * 环境变量：
 * - `MOCK_AUTH=0`：关闭业务接口鉴权（仍提供认证接口），供既有集成测试使用；
 * - `MOCK_AUTH=1` 或不设：校验除登录 / 刷新 / 文件 GET 以外的 `/api/*`；
 * - `MOCK_ACCESS_TTL`：access token 有效期（秒），默认 900；
 * - `MOCK_REFRESH_TTL`：refresh token 有效期（秒），默认 7 天。
 */
import type { IncomingMessage, ServerResponse } from 'node:http'

import {
  accountById,
  accountByUsername,
  resolveUser,
  TABLE_ACTIONS,
  type ResolvedUser,
} from './roles.ts'
import type { ApiResponse } from './types.ts'

/** 服务端能力声明沿用 roles.ts（re-export 保持既有测试导入路径） */
export { TABLE_ACTIONS }

/** 下发到前端的用户形状（menus / permissions 按角色实时解析） */
export type MockAuthUser = ResolvedUser

interface AccessSession {
  userId: number
  expiresAt: number
  refreshToken: string
}

interface RefreshSession {
  userId: number
  expiresAt: number
}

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

/** 是否可进入指定菜单（`model.<table>` / `system.roles`） */
export function hasMenu(user: MockAuthUser, menuKey: string): boolean {
  return user.menus.includes(menuKey)
}

/** 是否拥有指定动作权限码 */
export function hasPermission(user: MockAuthUser, code: string): boolean {
  return user.permissions.includes(code)
}

/**
 * 校验 access token：有效则按账号当前角色实时解析用户，并顺手清理过期项。
 * 异步化后角色改动会立即影响后续请求，不依赖前端刷新。
 */
export async function verifyAccessToken(req: IncomingMessage): Promise<MockAuthUser | null> {
  const token = tokenOf(req)
  if (!token) return null
  const session = accessTokens.get(token)
  if (!session) return null
  if (session.expiresAt <= Date.now()) {
    accessTokens.delete(token)
    return null
  }
  const account = await accountById(session.userId)
  return account ? resolveUser(account) : null
}

function issueSession(userId: number): {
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
    userId,
    expiresAt: now + accessTtl * 1000,
    refreshToken,
  })
  refreshTokens.set(refreshToken, {
    userId,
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

  const account = await accountByUsername(username)

  if (!account || account.password !== password) {
    send(res, 401, { code: 401, message: '用户名或密码错误' })
    return
  }

  const user = await resolveUser(account)
  const tokens = issueSession(account.id)
  send(res, 200, {
    code: 0,
    message: 'ok',
    data: { ...tokens, user },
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

  const account = await accountById(session.userId)
  if (!account) {
    refreshTokens.delete(refreshToken)
    sendUnauthorized(res)
    return
  }

  // 轮换：旧 refresh token 立即失效，同时清掉其关联的 access token
  refreshTokens.delete(refreshToken)
  for (const [token, item] of accessTokens) {
    if (item.refreshToken === refreshToken) accessTokens.delete(token)
  }

  // 角色权限按当前角色重新解析，只轮换 token
  const tokens = issueSession(account.id)
  send(res, 200, { code: 0, message: 'ok', data: tokens })
}

async function handleMe(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const user = await verifyAccessToken(req)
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
    if (action === 'me' && method === 'GET') return await handleMe(req, res)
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
