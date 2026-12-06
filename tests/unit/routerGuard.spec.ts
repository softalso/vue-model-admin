// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'

const api = vi.hoisted(() => ({
  loginApi: vi.fn(),
  logoutApi: vi.fn(),
  fetchMe: vi.fn(),
}))

vi.mock('@/api/auth', () => api)

import type { AuthUser } from '@/api/auth'
import { installAuthGuard } from '@/router/guard'

const admin: AuthUser = {
  id: 1,
  username: 'admin',
  name: '管理员',
  role: 'admin',
  menus: ['model.users', 'model.orders'],
  permissions: ['model.users:view'],
}

const Stub = { render: () => null }

function makeRouter(): Router {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', name: 'login', component: Stub, meta: { public: true } },
      { path: '/home', name: 'home', component: Stub },
      {
        path: '/',
        component: Stub,
        children: [
          {
            path: 'models/users',
            name: 'model-users',
            component: Stub,
            meta: { menuKey: 'model.users' },
          },
          {
            path: 'system/roles',
            name: 'system-roles',
            component: Stub,
            meta: { menuKey: 'system.roles' },
          },
          { path: 'forbidden', name: 'forbidden', component: Stub },
        ],
      },
    ],
  })
  installAuthGuard(router, getPinia())
  return router
}

let pinia: ReturnType<typeof createPinia> | null = null

function getPinia() {
  if (!pinia) pinia = createPinia()
  return pinia
}

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  vi.clearAllMocks()
})

describe('installAuthGuard', () => {
  it('未登录访问受保护页面跳登录并携带 redirect', async () => {
    const router = makeRouter()

    await router.push('/models/users')

    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/models/users')
  })

  it('已登录可进入受保护页面', async () => {
    localStorage.setItem('token', 'a1')
    api.fetchMe.mockResolvedValue(admin)
    const router = makeRouter()

    await router.push('/models/users')

    expect(router.currentRoute.value.name).toBe('model-users')
  })

  it('已登录访问登录页回首页', async () => {
    localStorage.setItem('token', 'a1')
    api.fetchMe.mockResolvedValue(admin)
    const router = makeRouter()

    await router.push('/login')

    expect(router.currentRoute.value.name).toBe('home')
  })

  it('缺少菜单键时跳 forbidden 并携带来源路径', async () => {
    localStorage.setItem('token', 'a1')
    api.fetchMe.mockResolvedValue({ ...admin, menus: [] })
    const router = makeRouter()

    await router.push('/models/users')

    expect(router.currentRoute.value.name).toBe('forbidden')
    expect(router.currentRoute.value.query.from).toBe('/models/users')
  })

  it('拥有菜单键时放行模型页', async () => {
    localStorage.setItem('token', 'a1')
    api.fetchMe.mockResolvedValue(admin)
    const router = makeRouter()

    await router.push('/models/users')

    expect(router.currentRoute.value.name).toBe('model-users')
  })

  it('缺少 system.roles 菜单键时角色管理页跳 forbidden', async () => {
    localStorage.setItem('token', 'a1')
    api.fetchMe.mockResolvedValue({ ...admin, menus: ['model.users'] })
    const router = makeRouter()

    await router.push('/system/roles')

    expect(router.currentRoute.value.name).toBe('forbidden')
  })

  it('拥有 system.roles 菜单键时放行角色管理页', async () => {
    localStorage.setItem('token', 'a1')
    api.fetchMe.mockResolvedValue({ ...admin, menus: ['model.users', 'system.roles'] })
    const router = makeRouter()

    await router.push('/system/roles')

    expect(router.currentRoute.value.name).toBe('system-roles')
  })

  it('forbidden 页面本身不需要菜单键，避免循环重定向', async () => {
    localStorage.setItem('token', 'a1')
    api.fetchMe.mockResolvedValue({ ...admin, menus: [] })
    const router = makeRouter()

    await router.push('/forbidden')

    expect(router.currentRoute.value.name).toBe('forbidden')
  })
})
