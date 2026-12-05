// @vitest-environment jsdom
/**
 * LoginView 页面用例（阶段 4）。
 *
 * 边界：只验证登录页自身的渲染、前端必填校验、提交动作与错误展示；
 * 真实协议、store 会话恢复与路由守卫分别由 integration / unit 用例承担。
 */
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '@/locales'
import { useAuthStore } from '@/stores/auth'
import LoginView from '@/views/LoginView.vue'

function createTestRouter(): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', name: 'login', component: LoginView },
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/models/users', name: 'users', component: { template: '<div />' } },
    ],
  })
}

async function mountLogin(path = '/login') {
  const pinia = createPinia()
  const router = createTestRouter()
  await router.push(path)
  await router.isReady()

  // 先创建 store 再挂载，便于 spy 到组件内同一实例的 action
  const auth = useAuthStore(pinia)
  const wrapper = mount(LoginView, { global: { plugins: [pinia, router, i18n] } })

  return { wrapper, router, auth }
}

beforeEach(() => {
  window.localStorage.clear()
  // jsdom 的 navigator.language 为 en-US，固定中文断言避免环境相关失败
  i18n.global.locale.value = 'zh-CN'
  vi.restoreAllMocks()
})

describe('LoginView', () => {
  it('渲染标题、账号密码输入与提交按钮', async () => {
    const { wrapper } = await mountLogin()

    expect(wrapper.get('h2').text()).toBe('欢迎回来')
    expect(wrapper.get('input[name="username"]').element).toBeInstanceOf(HTMLInputElement)
    expect(wrapper.get('input[name="password"]').attributes('type')).toBe('password')
    // 不预填任何账号密码，避免"记住密码"式的密码回显
    expect((wrapper.get('input[name="username"]').element as HTMLInputElement).value).toBe('')
    expect((wrapper.get('input[name="password"]').element as HTMLInputElement).value).toBe('')
    // antd Button 会在两个汉字间插入空格（登 录）
    expect(wrapper.get('button[type="submit"]').text()).toMatch(/登\s*录/)
  })

  it('用户名为空时不提交，展示内联必填提示', async () => {
    const { wrapper, auth } = await mountLogin()
    const loginSpy = vi.spyOn(auth, 'login')

    await wrapper.get('input[name="username"]').setValue('')
    await wrapper.get('form').trigger('submit')

    await vi.waitFor(() => expect(wrapper.text()).toContain('请输入用户名'))
    expect(loginSpy).not.toHaveBeenCalled()
  })

  it('提交时调用 store.login，并按 redirect 参数跳回原页面', async () => {
    const { wrapper, router, auth } = await mountLogin('/login?redirect=/models/users')
    const loginSpy = vi.spyOn(auth, 'login').mockResolvedValue({
      id: 1,
      username: 'admin',
      name: '管理员',
      role: 'admin',
      menus: [],
      permissions: [],
    })

    await wrapper.get('input[name="username"]').setValue('admin')
    await wrapper.get('input[name="password"]').setValue('admin123')
    await wrapper.get('form').trigger('submit')

    await vi.waitFor(() =>
      expect(loginSpy).toHaveBeenCalledWith({ username: 'admin', password: 'admin123' }),
    )
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/models/users'))
  })

  it('登录失败时展示错误信息并停留在登录页', async () => {
    const { wrapper, router, auth } = await mountLogin()
    vi.spyOn(auth, 'login').mockRejectedValue(new Error('用户名或密码错误'))

    await wrapper.get('input[name="username"]').setValue('admin')
    await wrapper.get('input[name="password"]').setValue('wrong-password')
    await wrapper.get('form').trigger('submit')

    await vi.waitFor(() =>
      expect(wrapper.get('[role="alert"]').text()).toContain('用户名或密码错误'),
    )
    expect(router.currentRoute.value.path).toBe('/login')
  })
})
