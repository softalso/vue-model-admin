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
  it('admin 全量、editor / viewer 按角色收敛，动作码来自能力声明', async () => {
    const admin = await login('admin', 'admin123')
    const editor = await login('editor', 'editor123')
    const viewer = await login('viewer', 'viewer123')

    // admin 额外拥有系统角色管理菜单与动作
    expect(admin.user.menus).toHaveLength(9)
    // 动作码来自服务端能力声明，而不是 8 × 7 的无脑全集
    expect(admin.user.permissions).toHaveLength(31)
    expect(admin.user.permissions).toEqual(
      expect.arrayContaining([
        'model.orders:edit',
        'model.users:edit',
        'model.invoices:export',
        'model.tasks:import',
        'model.users:batchDelete',
        'system.roles:add',
        'system.roles:edit',
        'system.roles:delete',
      ]),
    )
    // 页面 / 列表读取由菜单键控制，system.roles 不声明 view（角色页暂无详情）
    expect(admin.user.permissions).not.toContain('system.roles:view')
    // invoices 只读、logs 无按钮：能力声明未包含的写动作不会下发
    expect(admin.user.permissions).not.toContain('model.invoices:add')
    expect(admin.user.permissions).not.toContain('model.logs:add')

    expect(editor.user.role).toBe('editor')
    expect(editor.user.menus).toHaveLength(8)
    expect(editor.user.permissions).toHaveLength(8)
    expect(editor.user.permissions).toEqual(
      expect.arrayContaining(['model.orders:add', 'model.orders:edit', 'model.users:view']),
    )
    expect(editor.user.permissions).not.toContain('model.users:edit')
    expect(editor.user.permissions).not.toContain('model.orders:export')

    expect(viewer.user.menus).toHaveLength(8)
    expect(viewer.user.permissions).toHaveLength(4)
    expect(viewer.user.permissions.every((code) => code.endsWith(':view'))).toBe(true)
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

describe('editor 资源级授权', () => {
  it('同一账号：orders 可写，users 只读', async () => {
    const { accessToken } = await login('editor', 'editor123')
    const headers = bearer(accessToken)

    // 菜单维度的读取不受动作码影响
    const users = await client.request<{ rows: unknown[]; total: number }>({
      url: '/users',
      headers,
      expected: 'list',
    })
    expect(users.total).toBeGreaterThan(0)

    // users 只有 view → 写接口 403
    await expectForbidden(
      client.request({
        method: 'POST',
        url: '/users',
        body: { name: 'editor-用户' },
        headers,
        expected: 'data',
        silent: true,
      }),
    )
    await expectForbidden(
      client.request({
        method: 'PUT',
        url: '/users/1',
        body: { name: 'editor-用户改' },
        headers,
        expected: 'data',
        silent: true,
      }),
    )

    // orders 拥有 add/edit/delete → 写接口放行
    const created = await client.request<{ id: number }>({
      method: 'POST',
      url: '/orders',
      body: { orderNo: `EDITOR-${Date.now()}` },
      headers,
      expected: 'data',
    })
    expect(created.id).toBeGreaterThan(0)

    const updated = await client.request<{ id: number; merchant: string }>({
      method: 'PUT',
      url: `/orders/${created.id}`,
      body: { merchant: 'editor-供应商' },
      headers,
      expected: 'data',
    })
    expect(updated.merchant).toBe('editor-供应商')

    await client.request({
      method: 'DELETE',
      url: `/orders/${created.id}`,
      headers,
      expected: 'none',
    })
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

  it('只读表未授予写动作码，admin 同样 403（授权先于表语义）', async () => {
    const { accessToken } = await login('admin', 'admin123')

    await expectForbidden(
      client.request({
        method: 'POST',
        url: '/logs',
        body: { action: 'admin-写日志' },
        headers: bearer(accessToken),
        expected: 'data',
        silent: true,
      }),
    )
  })
})

describe('未认证', () => {
  it('无 token 访问业务接口仍返回 401（认证先于授权）', async () => {
    await expect(
      client.request({ url: '/users', expected: 'list', silent: true }),
    ).rejects.toMatchObject({ status: 401 })
  })
})
