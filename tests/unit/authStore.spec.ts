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

const admin: AuthUser = {
  id: 1,
  username: 'admin',
  name: '管理员',
  role: 'admin',
  permissions: ['view', 'add', 'edit', 'delete'],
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
