/**
 * 角色接口封装：URL / 方法 / 参数与解包方式（组件测试把 api 整体 mock 掉，这里补契约）。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const http = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('@/api/http', () => http)

import {
  createRole,
  deleteRole,
  fetchAccounts,
  fetchRoleMeta,
  fetchRoleOptions,
  fetchRoles,
  updateAccountRole,
  updateRole,
} from '@/modules/system/roles/api'

beforeEach(() => {
  http.request.mockReset()
  http.request.mockResolvedValue(undefined)
})

describe('角色接口封装', () => {
  it('读取元数据 / 分页列表 / 下拉选项 / 账号分页', async () => {
    await fetchRoleMeta()
    expect(http.request).toHaveBeenLastCalledWith({ url: '/roles/meta', expected: 'data' })

    await fetchRoles({ page: 1, pageSize: 20 })
    expect(http.request).toHaveBeenLastCalledWith({
      method: 'GET',
      url: '/roles',
      params: { page: 1, pageSize: 20, keyword: undefined, scope: undefined },
      expected: 'list',
    })

    await fetchRoleOptions()
    expect(http.request).toHaveBeenLastCalledWith({ url: '/roles/options', expected: 'data' })

    await fetchAccounts({ page: 2, pageSize: 10, keyword: 'admin', roleCode: 'admin' })
    expect(http.request).toHaveBeenLastCalledWith({
      method: 'GET',
      url: '/accounts',
      params: { page: 2, pageSize: 10, keyword: 'admin', roleCode: 'admin' },
      expected: 'list',
    })
  })

  it('新建 / 编辑角色', async () => {
    const payload = {
      code: 'auditor',
      name: '审计员',
      menus: ['model.users' as const],
      permissions: ['model.users:view' as const],
    }

    await createRole(payload)
    expect(http.request).toHaveBeenLastCalledWith({
      method: 'POST',
      url: '/roles',
      body: payload,
      expected: 'data',
    })

    await updateRole(2, { name: '只读', menus: [], permissions: [] })
    expect(http.request).toHaveBeenLastCalledWith({
      method: 'PUT',
      url: '/roles/2',
      body: { name: '只读', menus: [], permissions: [] },
      expected: 'data',
    })
  })

  it('删除角色：可选迁移目标', async () => {
    await deleteRole(3)
    expect(http.request).toHaveBeenLastCalledWith({
      method: 'DELETE',
      url: '/roles/3',
      params: undefined,
      expected: 'none',
    })

    await deleteRole(3, 'viewer')
    expect(http.request).toHaveBeenLastCalledWith({
      method: 'DELETE',
      url: '/roles/3',
      params: { transferTo: 'viewer' },
      expected: 'none',
    })
  })

  it('账号角色绑定', async () => {
    await updateAccountRole(2, 'auditor')
    expect(http.request).toHaveBeenLastCalledWith({
      method: 'PUT',
      url: '/accounts/2/role',
      body: { roleCode: 'auditor' },
      expected: 'data',
    })
  })
})
