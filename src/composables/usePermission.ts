/**
 * 权限判定封装：组件 / 组合式函数统一通过这里消费登录态，避免到处直接读 store。
 *
 * 返回的函数读取 Pinia getter，在 computed / 模板中调用会自动建立响应式依赖；
 * 权限收窄时使用方（菜单、按钮、指令）随 `auth.user` 更新自动收敛。
 * 这里只服务前端体验，真正的强制点始终在 Mock / 真实后端。
 */
import { useAuthStore } from '@/stores/auth'
import type { MenuKey } from '@/types/menu'
import type { PermissionCode } from '@/types/permission'

export interface PermissionChecker {
  /** 是否拥有指定动作权限（传 menuKey 时按资源级动作码判定） */
  can: (code: PermissionCode, menuKey?: MenuKey) => boolean
  /** 是否可进入指定菜单（页面访问） */
  canMenu: (key: MenuKey) => boolean
  /** 任一动作命中 */
  canAny: (codes: readonly PermissionCode[], menuKey?: MenuKey) => boolean
  /** 全部动作命中 */
  canAll: (codes: readonly PermissionCode[], menuKey?: MenuKey) => boolean
}

export function usePermission(): PermissionChecker {
  const auth = useAuthStore()
  return {
    can: (code, menuKey) => auth.hasPermission(code, menuKey),
    canMenu: (key) => auth.hasMenu(key),
    canAny: (codes, menuKey) => auth.hasAnyPermission(codes, menuKey),
    canAll: (codes, menuKey) => auth.hasAllPermissions(codes, menuKey),
  }
}
