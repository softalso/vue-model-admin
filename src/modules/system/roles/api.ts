/**
 * 角色 / 账号接口（模块私有）。
 */
import { request } from '@/api/http'
import type { PageResult } from '@/api/core/types'

import type {
  AccountListQuery,
  AccountRow,
  Role,
  RoleListQuery,
  RoleMeta,
  RoleOption,
  RolePayload,
  RoleUpdatePayload,
} from './types'

/** 权限矩阵元数据：菜单键 + 每菜单支持动作 */
export function fetchRoleMeta(): Promise<RoleMeta> {
  return request<RoleMeta>({ url: '/roles/meta', expected: 'data' })
}

/** 角色列表（服务端分页 + 关键字 + 系统/自定义范围） */
export function fetchRoles(query: RoleListQuery): Promise<PageResult<Role>> {
  return request<PageResult<Role>>({
    method: 'GET',
    url: '/roles',
    params: {
      page: query.page,
      pageSize: query.pageSize,
      keyword: query.keyword || undefined,
      scope: query.scope || undefined,
    },
    expected: 'list',
  })
}

/** 角色下拉选项：不受列表分页影响，避免为了全量绕过列表权限 */
export function fetchRoleOptions(): Promise<RoleOption[]> {
  return request<RoleOption[]>({ url: '/roles/options', expected: 'data' })
}

export function createRole(payload: RolePayload): Promise<Role> {
  return request<Role>({ method: 'POST', url: '/roles', body: payload, expected: 'data' })
}

export function updateRole(id: number, payload: RoleUpdatePayload): Promise<Role> {
  return request<Role>({ method: 'PUT', url: `/roles/${id}`, body: payload, expected: 'data' })
}

/** 删除角色；有成员时必须提供迁移目标 */
export function deleteRole(id: number, transferTo?: string): Promise<void> {
  return request<void>({
    method: 'DELETE',
    url: `/roles/${id}`,
    params: transferTo ? { transferTo } : undefined,
    expected: 'none',
  })
}

/** 账号列表（服务端分页 + 关键字 + 角色过滤） */
export function fetchAccounts(query: AccountListQuery): Promise<PageResult<AccountRow>> {
  return request<PageResult<AccountRow>>({
    method: 'GET',
    url: '/accounts',
    params: {
      page: query.page,
      pageSize: query.pageSize,
      keyword: query.keyword || undefined,
      roleCode: query.roleCode || undefined,
    },
    expected: 'list',
  })
}

/** 账号角色绑定 */
export function updateAccountRole(id: number, roleCode: string): Promise<AccountRow> {
  return request<AccountRow>({
    method: 'PUT',
    url: `/accounts/${id}/role`,
    body: { roleCode },
    expected: 'data',
  })
}
