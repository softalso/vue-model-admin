/**
 * 角色 / 账号接口（模块私有）。
 */
import { request } from '@/api/http'

import type { AccountRow, Role, RoleMeta, RolePayload, RoleUpdatePayload } from './types'

/** 权限矩阵元数据：菜单键 + 每菜单支持动作 */
export function fetchRoleMeta(): Promise<RoleMeta> {
  return request<RoleMeta>({ url: '/roles/meta', expected: 'data' })
}

/** 角色列表（含成员数与解析后的有效权限） */
export function fetchRoles(): Promise<Role[]> {
  return request<Role[]>({ url: '/roles', expected: 'data' })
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

/** 账号列表（含角色编码与锁定标记） */
export function fetchAccounts(): Promise<AccountRow[]> {
  return request<AccountRow[]>({ url: '/accounts', expected: 'data' })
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
