/**
 * 认证契约（Mock 后端）：登录 / me / 鉴权 / refresh 轮换 / logout。
 *
 * `startMockServer({ auth: true })` 才会开启业务接口 Bearer 校验；
 * 客户端固定 auth: none，通过 Authorization 头显式传递 token。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { HttpClient } from '@/api/core/http'

import { createTestHttp } from '../helpers/httpClient'
import { startMockServer, type MockServer } from '../helpers/mockServer'

interface AuthUser {
  id: number
  username: string
  name: string
  role: 'admin' | 'editor' | 'viewer'
  menus: string[]
  permissions: string[]
}

interface AuthPayload {
  accessToken: string
  refreshToken: string
  expiresIn: number
  user: AuthUser
}

interface RefreshPayload {
  accessToken: string
  refreshToken: string
  expiresIn: number
}

let mock: MockServer
let client: HttpClient

beforeAll(async () => {
  mock = await startMockServer({ auth: true })
  client = createTestHttp(mock.baseURL)
})

afterAll(() => mock.dispose())

function bearer(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` }
}

async function login(username = 'admin', password = 'admin123'): Promise<AuthPayload> {
  return client.request<AuthPayload>({
    method: 'POST',
    url: '/auth/login',
    body: { username, password },
    expected: 'data',
    skipAuthRefresh: true,
    silent: true,
  })
}

describe('登录', () => {
  it('正确账号返回 token 与用户信息', async () => {
    const payload = await login()

    expect(payload.accessToken).toEqual(expect.any(String))
    expect(payload.refreshToken).toEqual(expect.any(String))
    expect(payload.expiresIn).toBeGreaterThan(0)
    expect(payload.user).toMatchObject({ username: 'admin', role: 'admin' })
    // 8 张业务表 + 系统角色管理
    expect(payload.user.menus).toHaveLength(9)
    expect(payload).not.toHaveProperty('password')
  })

  it('错误密码返回 401', async () => {
    await expect(login('admin', 'wrong')).rejects.toMatchObject({
      status: 401,
      message: '用户名或密码错误',
    })
  })

  it('缺少用户名或密码返回 400', async () => {
    await expect(login('', 'admin123')).rejects.toMatchObject({ status: 400 })
    await expect(login('admin', '')).rejects.toMatchObject({ status: 400 })
  })
})

describe('接口鉴权', () => {
  it('无 token 访问业务接口返回 401', async () => {
    await expect(
      client.request({ url: '/users', expected: 'list', silent: true }),
    ).rejects.toMatchObject({
      status: 401,
    })
  })

  it('带 token 可访问业务接口', async () => {
    const { accessToken } = await login()
    const page = await client.request<{ rows: unknown[]; total: number }>({
      url: '/users',
      headers: bearer(accessToken),
      expected: 'list',
    })

    expect(page.total).toBeGreaterThan(0)
    expect(page.rows.length).toBeGreaterThan(0)
  })

  it('me 返回当前用户', async () => {
    const { accessToken } = await login()
    const user = await client.request<AuthUser>({
      url: '/auth/me',
      headers: bearer(accessToken),
      expected: 'data',
    })

    expect(user.username).toBe('admin')
  })
})

describe('刷新与登出', () => {
  it('refresh 轮换 token，旧 refresh token 失效', async () => {
    const first = await login()
    const next = await client.request<RefreshPayload>({
      method: 'POST',
      url: '/auth/refresh',
      body: { refreshToken: first.refreshToken },
      expected: 'data',
      skipAuthRefresh: true,
    })

    expect(next.accessToken).not.toBe(first.accessToken)
    expect(next.refreshToken).not.toBe(first.refreshToken)

    await expect(
      client.request({
        method: 'POST',
        url: '/auth/refresh',
        body: { refreshToken: first.refreshToken },
        skipAuthRefresh: true,
        silent: true,
      }),
    ).rejects.toMatchObject({ status: 401 })

    const user = await client.request<AuthUser>({
      url: '/auth/me',
      headers: bearer(next.accessToken),
      expected: 'data',
    })
    expect(user.username).toBe('admin')
  })

  it('logout 后 access token 失效', async () => {
    const { accessToken } = await login()

    await client.request({
      method: 'POST',
      url: '/auth/logout',
      headers: bearer(accessToken),
      expected: 'none',
    })

    await expect(
      client.request({
        url: '/auth/me',
        headers: bearer(accessToken),
        expected: 'data',
        skipAuthRefresh: true,
        silent: true,
      }),
    ).rejects.toMatchObject({ status: 401 })
  })
})
