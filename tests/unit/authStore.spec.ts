// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  loginApi: vi.fn(),
  logoutApi: vi.fn(),
  fetchMe: vi.fn(),
}))

vi.mock('@/api/auth', () => api)

import type { AuthUser } from '@/api/auth'
import { useAuthStore } from '@/stores/auth'
import { ALL_MENU_KEYS } from '@/types/menu'
import { ALL_PERMISSION_CODES, type PermissionCode } from '@/types/permission'

const admin: AuthUser = {
  id: 1,
  username: 'admin',
  name: '管理员',
  role: 'admin',
  menus: [...ALL_MENU_KEYS],
  permissions: [...ALL_PERMISSION_CODES],
}

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  vi.clearAllMocks()
})

describe('useAuthStore', () => {
  it('登录成功后写入 token 与用户', async () => {
    api.loginApi.mockResolvedValue({
      accessToken: 'a1',
      refreshToken: 'r1',
      expiresIn: 900,
      user: admin,
    })
    const store = useAuthStore()

    await store.login({ username: 'admin', password: 'admin123' })

    expect(localStorage.getItem('token')).toBe('a1')
    expect(localStorage.getItem('refresh-token')).toBe('r1')
    expect(store.user).toMatchObject({ username: 'admin' })
    expect(store.isAuthenticated).toBe(true)
    expect(store.loading).toBe(false)
  })

  it('有 token 时通过 me 恢复会话', async () => {
    localStorage.setItem('token', 'a1')
    localStorage.setItem('refresh-token', 'r1')
    api.fetchMe.mockResolvedValue(admin)
    const store = useAuthStore()

    await store.ensureReady()

    expect(api.fetchMe).toHaveBeenCalledTimes(1)
    expect(store.user).toMatchObject({ username: 'admin' })
    expect(store.ready).toBe(true)
  })

  it('恢复会话失败时清空 token', async () => {
    localStorage.setItem('token', 'a1')
    localStorage.setItem('refresh-token', 'r1')
    api.fetchMe.mockRejectedValue(new Error('401'))
    const store = useAuthStore()

    await store.ensureReady()

    expect(localStorage.getItem('token')).toBeNull()
    expect(localStorage.getItem('refresh-token')).toBeNull()
    expect(store.isAuthenticated).toBe(false)
    expect(store.ready).toBe(true)
  })

  it('登出接口失败仍清理本地会话', async () => {
    localStorage.setItem('token', 'a1')
    localStorage.setItem('refresh-token', 'r1')
    api.logoutApi.mockRejectedValue(new Error('network'))
    const store = useAuthStore()
    store.accessToken = 'a1'

    await store.logout()

    expect(store.user).toBeNull()
    expect(store.isAuthenticated).toBe(false)
    expect(localStorage.getItem('token')).toBeNull()
  })
})

describe('菜单与动作权限判定', () => {
  it('按 menus / permissions 判定，未知码不命中', () => {
    const store = useAuthStore()
    store.user = {
      ...admin,
      menus: ['model.users', 'model.orders'],
      permissions: ['view', 'add'],
    }

    expect(store.hasMenu('model.users')).toBe(true)
    expect(store.hasMenu('model.logs')).toBe(false)
    expect(store.hasPermission('view')).toBe(true)
    expect(store.hasPermission('delete')).toBe(false)
    // 后端若下发未知码，Set 自然不命中
    expect(store.hasPermission('superAdmin' as PermissionCode)).toBe(false)
  })

  it('批量判定遵循 some / every 语义', () => {
    const store = useAuthStore()
    store.user = { ...admin, permissions: ['view', 'edit'] }

    expect(store.hasAnyPermission(['add', 'edit'])).toBe(true)
    expect(store.hasAnyPermission(['add', 'delete'])).toBe(false)
    expect(store.hasAllPermissions(['view', 'edit'])).toBe(true)
    expect(store.hasAllPermissions(['view', 'delete'])).toBe(false)
    expect(store.hasAllPermissions([])).toBe(true)
  })

  it('未登录时菜单与动作全部为 false', () => {
    const store = useAuthStore()

    expect(store.hasMenu('model.users')).toBe(false)
    expect(store.hasPermission('view')).toBe(false)
    expect(store.hasAnyPermission(['view'])).toBe(false)
    expect(store.hasAllPermissions(['view'])).toBe(false)
  })

  it('登出清理后权限自动收敛', async () => {
    api.logoutApi.mockResolvedValue(undefined)
    const store = useAuthStore()
    store.user = admin
    store.accessToken = 'a1'

    await store.logout()

    expect(store.menuSet.size).toBe(0)
    expect(store.permissionSet.size).toBe(0)
    expect(store.hasMenu('model.users')).toBe(false)
    expect(store.hasPermission('view')).toBe(false)
  })
})
