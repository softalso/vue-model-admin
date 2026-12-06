/**
 * 测试登录态夹具：为挂载 ModelCrudPage / 页面组件的用例提供 Pinia + 已登录用户。
 *
 * 默认等价于管理员（全部菜单键 + 全部资源级动作码）；传 `permissions` 可模拟
 * 只读用户或资源级差异（如仅 orders 可写），传 `menus: []` 可模拟无模型菜单的角色。
 */
import { createPinia, setActivePinia, type Pinia } from 'pinia'

import { useAuthStore } from '@/stores/auth'
import { ALL_MENU_KEYS, type MenuKey } from '@/types/menu'
import type { ScopedPermission } from '@/types/permission'

import { MENU_ACTIONS, TABLE_ACTIONS } from '../../mock/capabilities.ts'

export type AuthFixtureRole = 'admin' | 'editor' | 'viewer'

export interface AuthFixtureOptions {
  /** 可见菜单键，默认全部 */
  menus?: readonly MenuKey[]
  /** 资源级动作码（`model.<table>:<action>`），默认全部 */
  permissions?: readonly ScopedPermission[]
  /** 角色，默认 admin（仅影响用户信息展示，不参与判定） */
  role?: AuthFixtureRole
}

const ROLE_PROFILE: Record<AuthFixtureRole, { id: number; name: string }> = {
  admin: { id: 1, name: '管理员' },
  editor: { id: 2, name: '运营编辑' },
  viewer: { id: 3, name: '只读用户' },
}

/** 默认管理员权限：与 Mock 服务端能力声明一致（含 system.roles 的增删改查） */
const ALL_CAPABILITY_PERMISSIONS: ScopedPermission[] = Object.entries(MENU_ACTIONS).flatMap(
  ([menuKey, codes]) => codes.map((code) => `${menuKey}:${code}` as ScopedPermission),
)

/** 管理员资源级动作码（与服务端能力声明同源） */
export function adminPermissions(): ScopedPermission[] {
  return [...ALL_CAPABILITY_PERMISSIONS]
}

/** 所有支持 view 的菜单只读权限（viewer 夹具复用） */
export function viewerPermissions(): ScopedPermission[] {
  return Object.entries(TABLE_ACTIONS).flatMap(([menuKey, codes]) =>
    codes.includes('view') ? [`${menuKey}:view` as ScopedPermission] : [],
  )
}

/** 创建带登录态的 Pinia 实例（同时设为 active，供组件外直接取 store） */
export function createAuthPinia(options: AuthFixtureOptions = {}): Pinia {
  const pinia = createPinia()
  setActivePinia(pinia)

  const role = options.role ?? 'admin'
  const profile = ROLE_PROFILE[role]
  const auth = useAuthStore(pinia)
  auth.user = {
    id: profile.id,
    username: role,
    name: profile.name,
    role,
    menus: [...(options.menus ?? ALL_MENU_KEYS)],
    permissions: [...(options.permissions ?? ALL_CAPABILITY_PERMISSIONS)],
  }
  auth.accessToken = 'test-access-token'
  auth.refreshToken = 'test-refresh-token'
  auth.ready = true

  return pinia
}
