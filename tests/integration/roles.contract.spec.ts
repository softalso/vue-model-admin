/**
 * 角色管理契约（真实 mock 路由 + 真实 Bearer 认证）：
 * - 角色 CRUD、编码/权限一致性校验、系统角色保护、成员迁移；
 * - 账号角色绑定；
 * - 角色修改后 /auth/me 与业务接口立即按新权限解析（无需重新登录）。
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { HttpClient } from '@/api/core/http'

import { createTestHttp } from '../helpers/httpClient'
import { startMockServer, type MockServer } from '../helpers/mockServer'

interface RoleView {
  id: number
  code: string
  name: string
  system: boolean
  menus: string[]
  permissions: string[]
  memberCount: number
}

interface RoleMeta {
  menus: { key: string; actions: string[] }[]
}

interface AccountView {
  id: number
  username: string
  roleCode: string
  roleName: string
  locked: boolean
}

interface AuthUser {
  id: number
  username: string
  role: string
  menus: string[]
  permissions: string[]
}

interface LoginPayload {
  accessToken: string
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

async function login(username: string, password: string): Promise<LoginPayload> {
  return client.request<LoginPayload>({
    method: 'POST',
    url: '/auth/login',
    body: { username, password },
    expected: 'data',
    skipAuthRefresh: true,
    silent: true,
  })
}

async function adminHeaders(): Promise<Record<string, string>> {
  const { accessToken } = await login('admin', 'admin123')
  return bearer(accessToken)
}

async function listRoles(headers: Record<string, string>): Promise<RoleView[]> {
  const page = await client.request<{ rows: RoleView[]; total: number }>({
    url: '/roles',
    params: { page: 1, pageSize: 100 },
    headers,
    expected: 'list',
  })
  return page.rows
}

async function createRole(
  headers: Record<string, string>,
  payload: Record<string, unknown>,
  silent = false,
): Promise<RoleView> {
  return client.request<RoleView>({
    method: 'POST',
    url: '/roles',
    body: payload,
    headers,
    expected: 'data',
    silent,
  })
}

function payloadOf(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    code: `role-${Date.now().toString(36)}`,
    name: '测试角色',
    menus: ['model.users'],
    permissions: ['model.users:view'],
    ...overrides,
  }
}

describe('角色元数据与访问控制', () => {
  it('admin 可读取矩阵元数据；editor 无 system.roles 菜单被 403', async () => {
    const headers = await adminHeaders()
    const meta = await client.request<RoleMeta>({
      url: '/roles/meta',
      headers,
      expected: 'data',
    })

    expect(meta.menus.map((menu) => menu.key)).toEqual(
      expect.arrayContaining(['model.users', 'model.orders', 'system.roles']),
    )
    // 角色页没有详情；system.roles 只声明增删改，页面 / 列表读取由菜单键控制
    expect(meta.menus.find((menu) => menu.key === 'system.roles')?.actions).toEqual([
      'add',
      'edit',
      'delete',
    ])

    const editor = await login('editor', 'editor123')
    await expect(
      client.request({
        url: '/roles/meta',
        headers: bearer(editor.accessToken),
        expected: 'data',
        silent: true,
      }),
    ).rejects.toMatchObject({ status: 403 })
  })

  it('有 system.roles 菜单、无任何动作时仍可读取角色列表', async () => {
    const headers = await adminHeaders()
    const code = `readonly-${Date.now().toString(36)}`
    const created = await createRole(
      headers,
      payloadOf({ code, name: '只读角色管理', menus: ['system.roles'], permissions: [] }),
    )

    await client.request({
      method: 'PUT',
      url: '/accounts/2/role',
      body: { roleCode: code },
      headers,
      expected: 'data',
    })

    try {
      const editor = await login('editor', 'editor123')
      const editorHeaders = bearer(editor.accessToken)

      const meta = await client.request<RoleMeta>({
        url: '/roles/meta',
        headers: editorHeaders,
        expected: 'data',
      })
      expect(meta.menus.length).toBeGreaterThan(0)

      const roles = await client.request<{ rows: RoleView[]; total: number }>({
        url: '/roles',
        params: { page: 1, pageSize: 100 },
        headers: editorHeaders,
        expected: 'list',
      })
      expect(roles.rows.map((role) => role.code)).toContain('admin')
    } finally {
      await client.request({
        method: 'PUT',
        url: '/accounts/2/role',
        body: { roleCode: 'editor' },
        headers,
        expected: 'data',
      })
      await client.request({
        method: 'DELETE',
        url: `/roles/${created.id}`,
        headers,
        expected: 'none',
      })
    }
  })

  it('种子角色包含 admin / viewer 系统角色与 editor / auditor 示例角色', async () => {
    const roles = await listRoles(await adminHeaders())
    const codes = roles.map((role) => role.code)

    expect(codes).toEqual(expect.arrayContaining(['admin', 'viewer', 'editor', 'auditor']))
    expect(roles.find((role) => role.code === 'admin')?.system).toBe(true)
    expect(roles.find((role) => role.code === 'viewer')?.system).toBe(true)
    expect(roles.find((role) => role.code === 'editor')?.system).toBe(false)
    // admin 解析为全量权限（含系统菜单），不因落库为空而自锁
    const admin = roles.find((role) => role.code === 'admin')
    expect(admin?.menus).toContain('system.roles')
    expect(admin?.permissions).toContain('system.roles:edit')
  })
})

describe('角色 CRUD 与校验', () => {
  it('创建 / 编辑 / 删除普通角色', async () => {
    const headers = await adminHeaders()
    const code = `crud-${Date.now().toString(36)}`

    const created = await createRole(
      headers,
      payloadOf({
        code,
        menus: ['model.users', 'model.orders'],
        permissions: ['model.users:add', 'model.orders:view'],
      }),
    )
    expect(created).toMatchObject({ code, system: false, memberCount: 0 })
    expect(created.menus).toEqual(expect.arrayContaining(['model.users', 'model.orders']))

    const updated = await client.request<RoleView>({
      method: 'PUT',
      url: `/roles/${created.id}`,
      body: { name: '改名后', menus: ['model.invoices'], permissions: ['model.invoices:export'] },
      headers,
      expected: 'data',
    })
    expect(updated.name).toBe('改名后')
    expect(updated.menus).toEqual(['model.invoices'])
    expect(updated.permissions).toEqual(['model.invoices:export'])

    await client.request({
      method: 'DELETE',
      url: `/roles/${created.id}`,
      headers,
      expected: 'none',
    })

    const roles = await listRoles(headers)
    expect(roles.map((role) => role.code)).not.toContain(code)
  })

  it('重复编码 409、非法编码 400、编码创建后不可改', async () => {
    const headers = await adminHeaders()
    const created = await createRole(headers, payloadOf())

    await expect(
      createRole(headers, payloadOf({ code: created.code }), true),
    ).rejects.toMatchObject({
      status: 409,
    })
    await expect(createRole(headers, payloadOf({ code: 'Bad Code' }), true)).rejects.toMatchObject({
      status: 400,
    })

    await expect(
      client.request({
        method: 'PUT',
        url: `/roles/${created.id}`,
        body: { code: `${created.code}-x` },
        headers,
        expected: 'data',
        silent: true,
      }),
    ).rejects.toMatchObject({ status: 400 })

    await client.request({
      method: 'DELETE',
      url: `/roles/${created.id}`,
      headers,
      expected: 'none',
    })
  })

  it('权限码必须属于提交的菜单且被服务端声明', async () => {
    const headers = await adminHeaders()

    await expect(
      createRole(headers, payloadOf({ menus: [], permissions: ['model.users:view'] }), true),
    ).rejects.toMatchObject({ status: 400 })

    await expect(
      createRole(
        headers,
        payloadOf({ menus: ['model.users'], permissions: ['model.users:export'] }),
        true,
      ),
    ).rejects.toMatchObject({ status: 400 })

    await expect(
      createRole(headers, payloadOf({ menus: ['model.unknown'], permissions: [] }), true),
    ).rejects.toMatchObject({ status: 400 })

    // system.roles 没有详情动作，view 不再是合法动作
    await expect(
      createRole(
        headers,
        payloadOf({ menus: ['system.roles'], permissions: ['system.roles:view'] }),
        true,
      ),
    ).rejects.toMatchObject({ status: 400 })
  })

  it('角色名称最长 50 字符', async () => {
    const headers = await adminHeaders()
    const maxName = 'a'.repeat(50)
    const created = await createRole(
      headers,
      payloadOf({ code: `max-${Date.now().toString(36)}`, name: maxName }),
    )
    expect(created.name).toBe(maxName)

    await expect(
      createRole(
        headers,
        payloadOf({ code: `long-${Date.now().toString(36)}`, name: 'a'.repeat(51) }),
        true,
      ),
    ).rejects.toMatchObject({ status: 400 })

    await client.request({
      method: 'DELETE',
      url: `/roles/${created.id}`,
      headers,
      expected: 'none',
    })
  })

  it('并发编辑按最后写入覆盖（当前无版本号）', async () => {
    const headers = await adminHeaders()
    const created = await createRole(headers, payloadOf({ name: '并发-初始' }))

    await client.request({
      method: 'PUT',
      url: `/roles/${created.id}`,
      body: { name: '并发-第一次' },
      headers,
      expected: 'data',
    })
    await client.request({
      method: 'PUT',
      url: `/roles/${created.id}`,
      body: { name: '并发-第二次' },
      headers,
      expected: 'data',
    })

    const roles = await listRoles(headers)
    expect(roles.find((role) => role.id === created.id)?.name).toBe('并发-第二次')

    await client.request({
      method: 'DELETE',
      url: `/roles/${created.id}`,
      headers,
      expected: 'none',
    })
  })

  it('空组合合法（可登录但无业务入口）', async () => {
    const headers = await adminHeaders()
    const created = await createRole(headers, payloadOf({ menus: [], permissions: [] }))

    expect(created.menus).toEqual([])
    expect(created.permissions).toEqual([])

    await client.request({
      method: 'DELETE',
      url: `/roles/${created.id}`,
      headers,
      expected: 'none',
    })
  })
})

describe('系统角色保护', () => {
  it('admin 角色不可修改，system 角色不可删除', async () => {
    const headers = await adminHeaders()
    const roles = await listRoles(headers)
    const adminRole = roles.find((role) => role.code === 'admin')
    const viewerRole = roles.find((role) => role.code === 'viewer')

    await expect(
      client.request({
        method: 'PUT',
        url: `/roles/${adminRole?.id}`,
        body: { name: '降权' },
        headers,
        expected: 'data',
        silent: true,
      }),
    ).rejects.toMatchObject({ status: 409 })

    await expect(
      client.request({
        method: 'DELETE',
        url: `/roles/${viewerRole?.id}`,
        headers,
        expected: 'none',
        silent: true,
      }),
    ).rejects.toMatchObject({ status: 409 })
  })

  it('viewer 系统角色允许管理员调整名称与权限矩阵', async () => {
    const headers = await adminHeaders()
    const roles = await listRoles(headers)
    const viewerRole = roles.find((role) => role.code === 'viewer')!

    const updated = await client.request<RoleView>({
      method: 'PUT',
      url: `/roles/${viewerRole.id}`,
      body: { name: '只读用户', menus: ['model.users'], permissions: ['model.users:view'] },
      headers,
      expected: 'data',
    })

    expect(updated.system).toBe(true)
    expect(updated.menus).toEqual(['model.users'])
    expect(updated.permissions).toEqual(['model.users:view'])

    // 恢复初始基线，避免影响后续用例
    await client.request({
      method: 'PUT',
      url: `/roles/${viewerRole.id}`,
      body: { menus: viewerRole.menus, permissions: viewerRole.permissions },
      headers,
      expected: 'data',
    })
  })
})

describe('账号绑定与动态解析', () => {
  it('账号列表含角色信息，admin 账号锁定', async () => {
    const headers = await adminHeaders()
    const accounts = await client.request<{ rows: AccountView[]; total: number }>({
      url: '/accounts',
      headers,
      expected: 'list',
    })
    const rows = accounts.rows

    const admin = rows.find((account) => account.username === 'admin')
    expect(admin).toMatchObject({ roleCode: 'admin', locked: true })
    expect(rows.find((account) => account.username === 'editor')?.locked).toBe(false)
  })

  it('绑定角色后新登录按新角色解析；角色修改对既有 token 立即生效', async () => {
    const headers = await adminHeaders()
    const code = `dyn-${Date.now().toString(36)}`
    const created = await createRole(
      headers,
      payloadOf({ code, menus: ['model.users'], permissions: ['model.users:view'] }),
    )

    // editor 账号（id=2）改绑到新角色
    await client.request({
      method: 'PUT',
      url: '/accounts/2/role',
      body: { roleCode: code },
      headers,
      expected: 'data',
    })

    const editor = await login('editor', 'editor123')
    expect(editor.user.role).toBe(code)
    expect(editor.user.menus).toEqual(['model.users'])
    expect(editor.user.permissions).toEqual(['model.users:view'])

    // 绑定必须落盘，mock 重启后不会回退种子角色
    const stored = JSON.parse(readFileSync(join(mock.dataDir, 'accounts.json'), 'utf8')) as {
      rows: { id: number; roleCode: string }[]
    }
    expect(stored.rows.find((account) => account.id === 2)?.roleCode).toBe(code)

    // admin 修改角色，editor 既有 access token 的下一次请求立即看到新权限
    await client.request({
      method: 'PUT',
      url: `/roles/${created.id}`,
      body: {
        menus: ['model.users', 'model.orders'],
        permissions: ['model.users:view', 'model.orders:view'],
      },
      headers,
      expected: 'data',
    })

    const me = await client.request<AuthUser>({
      url: '/auth/me',
      headers: bearer(editor.accessToken),
      expected: 'data',
    })
    expect(me.menus).toEqual(expect.arrayContaining(['model.users', 'model.orders']))

    // 恢复 editor 账号绑定
    await client.request({
      method: 'PUT',
      url: '/accounts/2/role',
      body: { roleCode: 'editor' },
      headers,
      expected: 'data',
    })
    await client.request({
      method: 'DELETE',
      url: `/roles/${created.id}`,
      headers,
      expected: 'none',
    })
  })

  it('admin 账号不可改绑，目标角色不存在 400', async () => {
    const headers = await adminHeaders()

    await expect(
      client.request({
        method: 'PUT',
        url: '/accounts/1/role',
        body: { roleCode: 'viewer' },
        headers,
        expected: 'data',
        silent: true,
      }),
    ).rejects.toMatchObject({ status: 400 })

    await expect(
      client.request({
        method: 'PUT',
        url: '/accounts/2/role',
        body: { roleCode: 'missing-role' },
        headers,
        expected: 'data',
        silent: true,
      }),
    ).rejects.toMatchObject({ status: 400 })
  })
})

describe('角色删除与成员迁移', () => {
  it('有成员且无 transferTo 返回 409，迁移后可删除', async () => {
    const headers = await adminHeaders()
    const code = `mig-${Date.now().toString(36)}`
    const created = await createRole(
      headers,
      payloadOf({ code, menus: ['model.users'], permissions: ['model.users:view'] }),
    )

    // viewer 账号（id=3）迁移到新角色
    await client.request({
      method: 'PUT',
      url: '/accounts/3/role',
      body: { roleCode: code },
      headers,
      expected: 'data',
    })

    await expect(
      client.request({
        method: 'DELETE',
        url: `/roles/${created.id}`,
        headers,
        expected: 'none',
        silent: true,
      }),
    ).rejects.toMatchObject({ status: 409 })

    await client.request({
      method: 'DELETE',
      url: `/roles/${created.id}?transferTo=viewer`,
      headers,
      expected: 'none',
    })

    const accounts = await client.request<{ rows: AccountView[]; total: number }>({
      url: '/accounts',
      headers,
      expected: 'list',
    })
    expect(accounts.rows.find((account) => account.id === 3)?.roleCode).toBe('viewer')

    await expect(
      client.request({
        method: 'DELETE',
        url: `/roles/${created.id}`,
        headers,
        expected: 'none',
        silent: true,
      }),
    ).rejects.toMatchObject({ status: 404 })
  })

  it('迁移目标不存在 400', async () => {
    const headers = await adminHeaders()
    const code = `mig2-${Date.now().toString(36)}`
    const created = await createRole(headers, payloadOf({ code }))
    await client.request({
      method: 'PUT',
      url: '/accounts/3/role',
      body: { roleCode: code },
      headers,
      expected: 'data',
    })

    await expect(
      client.request({
        method: 'DELETE',
        url: `/roles/${created.id}?transferTo=missing-role`,
        headers,
        expected: 'none',
        silent: true,
      }),
    ).rejects.toMatchObject({ status: 400 })

    // 还原 viewer 绑定
    await client.request({
      method: 'PUT',
      url: '/accounts/3/role',
      body: { roleCode: 'viewer' },
      headers,
      expected: 'data',
    })
    await client.request({
      method: 'DELETE',
      url: `/roles/${created.id}`,
      headers,
      expected: 'none',
    })
  })
})

describe('角色 / 账号搜索与分页', () => {
  it('角色列表返回 { rows, total }，options 附带解析后的有效权限', async () => {
    const headers = await adminHeaders()

    const page = await client.request<{ rows: RoleView[]; total: number }>({
      url: '/roles',
      params: { page: 1, pageSize: 2 },
      headers,
      expected: 'list',
    })
    expect(page.rows).toHaveLength(2)
    expect(page.total).toBeGreaterThanOrEqual(4)

    const options = await client.request<
      { code: string; name: string; system: boolean; menus: string[]; permissions: string[] }[]
    >({ url: '/roles/options', headers, expected: 'data' })
    expect(options.map((role) => role.code)).toEqual(
      expect.arrayContaining(['admin', 'viewer', 'editor', 'auditor']),
    )
    expect(options.find((role) => role.code === 'admin')?.menus).toContain('system.roles')
    expect(options.find((role) => role.code === 'admin')?.permissions).toContain(
      'system.roles:edit',
    )
  })

  it('角色关键字与 scope 过滤', async () => {
    const headers = await adminHeaders()

    const custom = await client.request<{ rows: RoleView[]; total: number }>({
      url: '/roles',
      params: { page: 1, pageSize: 100, scope: 'custom' },
      headers,
      expected: 'list',
    })
    expect(custom.rows.every((role) => !role.system)).toBe(true)

    const keyword = await client.request<{ rows: RoleView[]; total: number }>({
      url: '/roles',
      params: { page: 1, pageSize: 100, keyword: '审计' },
      headers,
      expected: 'list',
    })
    expect(keyword.rows.map((role) => role.code)).toEqual(['auditor'])
  })

  it('账号列表分页 / 关键字 / 角色过滤', async () => {
    const headers = await adminHeaders()

    const page = await client.request<{ rows: AccountView[]; total: number }>({
      url: '/accounts',
      params: { page: 1, pageSize: 1 },
      headers,
      expected: 'list',
    })
    expect(page.rows).toHaveLength(1)
    expect(page.total).toBe(3)

    const keyword = await client.request<{ rows: AccountView[]; total: number }>({
      url: '/accounts',
      params: { page: 1, pageSize: 10, keyword: 'editor' },
      headers,
      expected: 'list',
    })
    expect(keyword.rows.map((account) => account.username)).toEqual(['editor'])

    const byRole = await client.request<{ rows: AccountView[]; total: number }>({
      url: '/accounts',
      params: { page: 1, pageSize: 10, roleCode: 'admin' },
      headers,
      expected: 'list',
    })
    expect(byRole.rows.map((account) => account.username)).toEqual(['admin'])
  })
})
