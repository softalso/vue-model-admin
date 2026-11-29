// @vitest-environment jsdom
/**
 * 全局 app 上下文（message / notification / modal）：
 * 未注册时回退到 antdv 静态 API，注册后优先使用 <a-app> 提供的实例。
 *
 * 用 vi.resetModules 隔离：createGlobalState 是模块级单例，跨用例会串状态。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const statics = vi.hoisted(() => ({
  messageError: vi.fn(),
  notificationOpen: vi.fn(),
  modalConfirm: vi.fn(),
}))

vi.mock('antdv-next', () => ({
  message: { error: statics.messageError },
  notification: { open: statics.notificationOpen },
  Modal: { confirm: statics.modalConfirm },
}))

/** 重新加载模块，拿到干净的全局状态 */
async function loadApp() {
  vi.resetModules()
  const { useApp } = await import('@/composables/app')
  return useApp()
}

beforeEach(() => {
  statics.messageError.mockClear()
  statics.notificationOpen.mockClear()
  statics.modalConfirm.mockClear()
})

describe('useApp', () => {
  it('未注册时回退到 antdv 静态 API', async () => {
    const app = await loadApp()

    app.message.error('boom')
    // 只验证调用被转发到静态 API，不绑定 antdv 的参数形状
    app.notification.open({ message: 'hi' } as never)
    app.modal.confirm({ title: 'ok' })

    expect(statics.messageError).toHaveBeenCalledWith('boom')
    expect(statics.notificationOpen).toHaveBeenCalledWith({ message: 'hi' })
    expect(statics.modalConfirm).toHaveBeenCalledWith({ title: 'ok' })
  })

  it('registerApp 后优先使用注册实例', async () => {
    const app = await loadApp()
    const error = vi.fn()
    app.registerApp({ message: { error } } as never)

    app.message.error('x')

    expect(error).toHaveBeenCalledWith('x')
    expect(statics.messageError).not.toHaveBeenCalled()
  })

  it('只注册部分键时，其余继续回退到静态 API', async () => {
    const app = await loadApp()
    app.registerApp({ message: { error: vi.fn() } } as never)

    app.modal.confirm({ title: 't' })

    expect(statics.modalConfirm).toHaveBeenCalledWith({ title: 't' })
  })

  it('多次调用返回同一个单例', async () => {
    vi.resetModules()
    const { useApp } = await import('@/composables/app')

    expect(useApp()).toBe(useApp())
  })
})
