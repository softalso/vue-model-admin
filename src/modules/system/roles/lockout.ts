/**
 * 防自锁判定：角色保存 / 删除迁移 / 账号改绑前，计算操作者是否仍能管理角色。
 *
 * 纯函数，不依赖组件与请求；UI 根据 `shouldConfirm` 决定是否二次确认，
 * 并把 `lostMenus` / `lostActions` 展示给操作者。真正的硬约束仍应由服务端兜底。
 */
import type { MenuKey } from '@/types/menu'

/** 角色管理页自身的菜单键 */
export const ROLE_MENU_KEY: MenuKey = 'system.roles'

/** 角色管理动作：新增 / 编辑 / 删除 */
export const ROLE_MANAGE_ACTIONS = ['add', 'edit', 'delete'] as const

/** 只关心「能否管理角色」所需字段（Role / RoleOption / 提交载荷均满足） */
export interface RoleLike {
  menus: readonly string[]
  permissions: readonly string[]
}

export interface RoleCapabilities {
  /** 是否拥有角色管理菜单 */
  menu: boolean
  /** 拥有的角色管理动作 */
  actions: string[]
}

export interface LockoutAssessment {
  /** 操作后是否仍具备角色管理能力 */
  canManageAfter: boolean
  /** 将失去的菜单（当前有、操作后无） */
  lostMenus: MenuKey[]
  /** 将失去的角色管理动作 */
  lostActions: string[]
  /** 是否需要二次确认（失去菜单或任一角色管理动作） */
  shouldConfirm: boolean
}

/** 提取角色的角色管理能力 */
export function roleCapabilities(role: RoleLike): RoleCapabilities {
  return {
    menu: role.menus.includes(ROLE_MENU_KEY),
    actions: ROLE_MANAGE_ACTIONS.filter((action) =>
      role.permissions.includes(`${ROLE_MENU_KEY}:${action}`),
    ),
  }
}

/** 操作前 / 操作后的能力对比 */
export function assessRoleChange(current: RoleLike, next: RoleLike): LockoutAssessment {
  const before = roleCapabilities(current)
  const after = roleCapabilities(next)

  const lostMenus: MenuKey[] = before.menu && !after.menu ? [ROLE_MENU_KEY] : []
  const lostActions = before.actions.filter((action) => !after.actions.includes(action))
  const canManageAfter = after.menu && after.actions.length > 0

  return {
    canManageAfter,
    lostMenus,
    lostActions,
    shouldConfirm: lostMenus.length > 0 || lostActions.length > 0,
  }
}

/** 角色是否具备角色管理能力（菜单 + 至少一个管理动作） */
export function canManageRoles(role: RoleLike): boolean {
  const capabilities = roleCapabilities(role)
  return capabilities.menu && capabilities.actions.length > 0
}
