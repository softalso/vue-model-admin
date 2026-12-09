/**
 * 角色管理模块类型：与 Mock `/api/roles` / `/api/accounts` 契约镜像。
 */
import type { MenuKey } from '@/types/menu'
import type { ScopedPermission } from '@/types/permission'

/** 角色（服务端已解析有效菜单 / 权限；admin 恒为全量） */
export interface Role {
  id: number
  code: string
  name: string
  /** 系统角色：仅 admin / viewer，不可删除 */
  system: boolean
  menus: MenuKey[]
  permissions: ScopedPermission[]
  /** 当前绑定该角色的账号数 */
  memberCount: number
}

/** 权限矩阵元数据：每个菜单支持的动作 */
export interface RoleMetaMenu {
  key: MenuKey
  actions: string[]
}

export interface RoleMeta {
  menus: RoleMetaMenu[]
}

/** 新建角色提交数据 */
export interface RolePayload {
  code: string
  name: string
  menus: MenuKey[]
  permissions: ScopedPermission[]
}

/** 编辑角色提交数据（code 不可改，不提交） */
export interface RoleUpdatePayload {
  name: string
  menus: MenuKey[]
  permissions: ScopedPermission[]
}

/** 账号列表行 */
export interface AccountRow {
  id: number
  username: string
  name: string
  roleCode: string
  roleName: string
  /** 管理员账号不可改绑 */
  locked: boolean
}

/** 角色列表查询（服务端分页） */
export interface RoleListQuery {
  page: number
  pageSize: number
  keyword?: string
  scope?: 'system' | 'custom'
}

/** 账号列表查询（服务端分页） */
export interface AccountListQuery {
  page: number
  pageSize: number
  keyword?: string
  roleCode?: string
}

/** 角色下拉选项：附带解析后的有效权限，供迁移 / 改绑时做防自锁判定 */
export interface RoleOption {
  code: string
  name: string
  system: boolean
  menus: MenuKey[]
  permissions: ScopedPermission[]
}

export type RoleEditorMode = 'create' | 'edit' | 'copy'
