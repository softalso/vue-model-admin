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
import { ApiError } from '@/api/core/errors'
import { useAuthStore } from '@/stores/auth'
import { ALL_MENU_KEYS } from '@/types/menu'
import type { PermissionCode } from '@/types/permission'

import { adminPermissions } from '../helpers/auth'

const admin: AuthUser = {
  id: 1,
  username: 'admin',
  name: '管理员',
  role: 'admin',
  menus: [...ALL_MENU_KEYS],
  permissions: adminPermissions(),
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

  it('refreshUser 用最新 me 结果替换用户（角色权限热更新）', async () => {
    localStorage.setItem('token', 'a1')
    const store = useAuthStore()
    store.user = admin
    store.accessToken = 'a1'
    api.fetchMe.mockResolvedValue({
      ...admin,
      role: 'custom',
      menus: ['model.users'],
      permissions: ['model.users:view'],
    })

    const user = await store.refreshUser()

    expect(user?.role).toBe('custom')
    expect(store.hasMenu('model.orders')).toBe(false)
    expect(store.hasPermission('view', 'model.users')).toBe(true)
  })

  it('refreshUser 遇到 401 时清理本地会话', async () => {
    localStorage.setItem('token', 'a1')
    localStorage.setItem('refresh-token', 'r1')
    const store = useAuthStore()
    store.user = admin
    store.accessToken = 'a1'
    api.fetchMe.mockRejectedValue(new ApiError({ kind: 'http', status: 401, message: '401' }))

    const user = await store.refreshUser()

    expect(user).toBeNull()
    expect(store.user).toBeNull()
    expect(localStorage.getItem('token')).toBeNull()
  })

  it('refreshUser 网络失败时保留会话，等待下次同步重试', async () => {
    localStorage.setItem('token', 'a1')
    localStorage.setItem('refresh-token', 'r1')
    const store = useAuthStore()
    store.user = admin
    store.accessToken = 'a1'
    api.fetchMe.mockRejectedValue(new ApiError({ kind: 'network', message: '网络异常' }))

    const user = await store.refreshUser()

    expect(user).toBeNull()
    expect(store.user).toEqual(admin)
    expect(store.isAuthenticated).toBe(true)
    expect(localStorage.getItem('token')).toBe('a1')
  })

  it('无 token 时 refreshUser 直接返回 null 且不请求 me', async () => {
    const store = useAuthStore()
    store.accessToken = null

    await expect(store.refreshUser()).resolves.toBeNull()
    expect(api.fetchMe).not.toHaveBeenCalled()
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
  it('资源级动作码按菜单收敛：同一动作在不同表可分别授权', () => {
    const store = useAuthStore()
    store.user = {
      ...admin,
      menus: ['model.users', 'model.orders'],
      permissions: ['model.users:view', 'model.orders:view', 'model.orders:edit'],
    }

    expect(store.hasMenu('model.users')).toBe(true)
    expect(store.hasMenu('model.logs')).toBe(false)
    // orders 可编辑，users 不可编辑
    expect(store.hasPermission('edit', 'model.orders')).toBe(true)
    expect(store.hasPermission('edit', 'model.users')).toBe(false)
    expect(store.hasPermission('view', 'model.users')).toBe(true)
    // 不传菜单键时按裸动作码判定（当前账号未持有）
    expect(store.hasPermission('view')).toBe(false)
    // 后端若下发未知码，Set 自然不命中
    expect(store.hasPermission('superAdmin' as PermissionCode)).toBe(false)
  })

  it('批量判定遵循 some / every 语义，并支持按菜单收敛', () => {
    const store = useAuthStore()
    store.user = {
      ...admin,
      permissions: ['model.users:view', 'model.users:edit', 'model.orders:view'],
    }

    expect(store.hasAnyPermission(['add', 'edit'], 'model.users')).toBe(true)
    expect(store.hasAnyPermission(['add', 'delete'], 'model.users')).toBe(false)
    expect(store.hasAllPermissions(['view', 'edit'], 'model.users')).toBe(true)
    expect(store.hasAllPermissions(['view', 'edit'], 'model.orders')).toBe(false)
    expect(store.hasAllPermissions([], 'model.users')).toBe(true)
  })

  it('未登录时菜单与动作全部为 false', () => {
    const store = useAuthStore()

    expect(store.hasMenu('model.users')).toBe(false)
    expect(store.hasPermission('view', 'model.users')).toBe(false)
    expect(store.hasAnyPermission(['view'], 'model.users')).toBe(false)
    expect(store.hasAllPermissions(['view'], 'model.users')).toBe(false)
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
    expect(store.hasPermission('view', 'model.users')).toBe(false)
  })
})
