/**
 * 测试登录态夹具：为挂载 ModelCrudPage / 页面组件的用例提供 Pinia + 已登录用户。
 *
 * 默认等价于管理员（全部菜单键 + 全部动作码）；传 `permissions: ['view']` 即可模拟
 * 只读用户，传 `menus: []` 可模拟无模型菜单的角色。
 */
import { createPinia, setActivePinia, type Pinia } from 'pinia'

import { useAuthStore } from '@/stores/auth'
import { ALL_MENU_KEYS, type MenuKey } from '@/types/menu'
import { ALL_PERMISSION_CODES, type PermissionCode } from '@/types/permission'

export interface AuthFixtureOptions {
  /** 可见菜单键，默认全部 */
  menus?: readonly MenuKey[]
  /** 动作权限码，默认全部 */
  permissions?: readonly PermissionCode[]
  /** 角色，默认 admin（仅影响用户信息展示，不参与判定） */
  role?: 'admin' | 'viewer'
}

/** 创建带登录态的 Pinia 实例（同时设为 active，供组件外直接取 store） */
export function createAuthPinia(options: AuthFixtureOptions = {}): Pinia {
  const pinia = createPinia()
  setActivePinia(pinia)

  const role = options.role ?? 'admin'
  const auth = useAuthStore(pinia)
  auth.user = {
    id: role === 'viewer' ? 2 : 1,
    username: role,
    name: role === 'viewer' ? '只读用户' : '管理员',
    role,
    menus: [...(options.menus ?? ALL_MENU_KEYS)],
    permissions: [...(options.permissions ?? ALL_PERMISSION_CODES)],
  }
  auth.accessToken = 'test-access-token'
  auth.refreshToken = 'test-refresh-token'
  auth.ready = true

  return pinia
}
