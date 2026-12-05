/**
 * 授权契约（Mock 后端）：菜单键控制页面读取，动作码控制写接口。
 *
 * 真实 `mock/routes.ts` + 真实 Bearer 认证；客户端固定 auth: none，
 * 通过 Authorization 头显式传递登录 token。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { HttpClient } from '@/api/core/http'

import { createTestHttp } from '../helpers/httpClient'
import { startMockServer, type MockServer } from '../helpers/mockServer'

interface AuthUser {
  id: number
  username: string
  name: string
  role: 'admin' | 'viewer'
  menus: string[]
  permissions: string[]
}

interface AuthPayload {
  accessToken: string
  refreshToken: string
  expiresIn: number
  user: AuthUser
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

async function login(username: string, password: string): Promise<AuthPayload> {
  return client.request<AuthPayload>({
    method: 'POST',
    url: '/auth/login',
    body: { username, password },
    expected: 'data',
    skipAuthRefresh: true,
    silent: true,
  })
}

/** 断言请求以 403 拒绝，且文案为统一无权限提示 */
async function expectForbidden(task: Promise<unknown>): Promise<void> {
  await expect(task).rejects.toMatchObject({ status: 403, message: '无权限执行该操作' })
}

describe('角色契约', () => {
  it('admin / viewer 都下发全部菜单键，viewer 仅 view 动作码', async () => {
    const admin = await login('admin', 'admin123')
    const viewer = await login('viewer', 'viewer123')

    expect(admin.user.menus).toEqual(
      expect.arrayContaining([
        'model.users',
        'model.orders',
        'model.products',
        'model.contacts',
        'model.articles',
        'model.invoices',
        'model.tasks',
        'model.logs',
      ]),
    )
    expect(admin.user.permissions).toEqual(
      expect.arrayContaining(['view', 'add', 'edit', 'delete', 'batchDelete', 'import', 'export']),
    )

    expect(viewer.user.menus).toHaveLength(8)
    expect(viewer.user.permissions).toEqual(['view'])
  })
})

describe('viewer 授权', () => {
  it('可按菜单键读取列表 / 集合查询 / 远程选项', async () => {
    const { accessToken } = await login('viewer', 'viewer123')
    const headers = bearer(accessToken)

    const list = await client.request<{ rows: unknown[]; total: number }>({
      url: '/users',
      headers,
      expected: 'list',
    })
    expect(list.total).toBeGreaterThan(0)

    const searched = await client.request<{ rows: unknown[]; total: number }>({
      method: 'POST',
      url: '/orders/search',
      body: { conditions: [] },
      headers,
      expected: 'list',
    })
    expect(searched.total).toBeGreaterThan(0)

    const options = await client.request<unknown[]>({
      url: '/products/options/categories',
      headers,
      expected: 'data',
    })
    expect(options.length).toBeGreaterThan(0)
  })

  it('所有写接口返回 403', async () => {
    const { accessToken } = await login('viewer', 'viewer123')
    const headers = bearer(accessToken)

    await expectForbidden(
      client.request({
        method: 'POST',
        url: '/users',
        body: { name: 'viewer-新增' },
        headers,
        expected: 'data',
        silent: true,
      }),
    )
    await expectForbidden(
      client.request({
        method: 'PUT',
        url: '/users/1',
        body: { name: 'viewer-编辑' },
        headers,
        expected: 'data',
        silent: true,
      }),
    )
    await expectForbidden(
      client.request({
        method: 'DELETE',
        url: '/users/1',
        headers,
        expected: 'none',
        silent: true,
      }),
    )
    await expectForbidden(
      client.request({
        method: 'DELETE',
        url: '/users?ids=1,2',
        headers,
        expected: 'none',
        silent: true,
      }),
    )
  })

  it('只读表写请求亦先返回 403（授权先于 405）', async () => {
    const { accessToken } = await login('viewer', 'viewer123')

    await expectForbidden(
      client.request({
        method: 'POST',
        url: '/logs',
        body: { action: 'viewer-写日志' },
        headers: bearer(accessToken),
        expected: 'data',
        silent: true,
      }),
    )
  })
})

describe('admin 授权', () => {
  it('写接口全部放行', async () => {
    const { accessToken } = await login('admin', 'admin123')
    const headers = bearer(accessToken)

    const created = await client.request<{ id: number; name: string }>({
      method: 'POST',
      url: '/users',
      body: { name: `授权契约-${Date.now()}` },
      headers,
      expected: 'data',
    })
    expect(created.id).toBeGreaterThan(0)

    const updated = await client.request<{ id: number; name: string }>({
      method: 'PUT',
      url: `/users/${created.id}`,
      body: { name: '授权契约-改' },
      headers,
      expected: 'data',
    })
    expect(updated.name).toBe('授权契约-改')

    await client.request({
      method: 'DELETE',
      url: `/users/${created.id}`,
      headers,
      expected: 'none',
    })

    const batch = await client.request<{ deleted: number }>({
      method: 'DELETE',
      url: '/users?ids=1,2',
      headers,
      expected: 'data',
    })
    expect(batch.deleted).toBeGreaterThanOrEqual(0)
  })

  it('只读表对 admin 仍是 405（授权通过后落到表语义）', async () => {
    const { accessToken } = await login('admin', 'admin123')

    await expect(
      client.request({
        method: 'POST',
        url: '/logs',
        body: { action: 'admin-写日志' },
        headers: bearer(accessToken),
        expected: 'data',
        silent: true,
      }),
    ).rejects.toMatchObject({ status: 405 })
  })
})

describe('未认证', () => {
  it('无 token 访问业务接口仍返回 401（认证先于授权）', async () => {
    await expect(
      client.request({ url: '/users', expected: 'list', silent: true }),
    ).rejects.toMatchObject({ status: 401 })
  })
})
