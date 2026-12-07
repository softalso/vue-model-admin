// @vitest-environment jsdom
/**
 * 跨标签页权限同步：聚焦刷新、广播接收与组件卸载清理。
 *
 * 只验证 composable 的触发时机与清理，会话刷新本身由 permissionRefresh / authStore 用例覆盖；
 * 依赖用 mock 替换，避免拉入整个 HTTP / Pinia 依赖图导致用例受并发影响。
 */
import { mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const refreshPermissions = vi.hoisted(() => vi.fn(async () => null))
const authState = vi.hoisted(() => ({ isAuthenticated: true }))

vi.mock('@/api/permissionRefresh', () => ({ refreshPermissions }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => authState }))

class FakeBroadcastChannel {
  static instances: FakeBroadcastChannel[] = []
  name: string
  onmessage: ((event: MessageEvent) => void) | null = null
  posted: unknown[] = []
  closed = false

  constructor(name: string) {
    this.name = name
    FakeBroadcastChannel.instances.push(this)
  }

  postMessage(data: unknown): void {
    this.posted.push(data)
  }

  close(): void {
    this.closed = true
  }

  emit(data: unknown): void {
    this.onmessage?.({ data } as MessageEvent)
  }
}

beforeEach(() => {
  vi.resetModules()
  FakeBroadcastChannel.instances = []
  authState.isAuthenticated = true
  refreshPermissions.mockClear()
  vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel)
})

async function mountSync() {
  const sync = await import('@/composables/useAuthSync')

  const Host = defineComponent({
    setup() {
      sync.useAuthSync()
      return () => null
    },
  })
  return { wrapper: mount(Host), sync }
}

describe('useAuthSync', () => {
  it('窗口聚焦时以 30s 最小间隔刷新会话', async () => {
    const { wrapper } = await mountSync()

    window.dispatchEvent(new Event('focus'))

    expect(refreshPermissions).toHaveBeenCalledWith({ minInterval: 30_000 })
    wrapper.unmount()
  })

  it('隐藏状态下聚焦不刷新', async () => {
    const { wrapper } = await mountSync()
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })

    try {
      window.dispatchEvent(new Event('focus'))
      expect(refreshPermissions).not.toHaveBeenCalled()
    } finally {
      Reflect.deleteProperty(document, 'visibilityState')
      wrapper.unmount()
    }
  })

  it('收到其他标签页广播时刷新并通知订阅方', async () => {
    const { wrapper, sync } = await mountSync()
    const channel = FakeBroadcastChannel.instances[0]
    expect(channel?.name).toBe('vma:rbac-changed')

    const listener = vi.fn()
    sync.onRbacChanged(listener)

    channel.emit({ type: 'rbac:changed' })

    expect(refreshPermissions).toHaveBeenCalledWith({ force: true })
    expect(listener).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('本地广播写入通道，卸载后关闭通道', async () => {
    const { wrapper, sync } = await mountSync()
    const channel = FakeBroadcastChannel.instances[0]

    sync.broadcastPermissionChange()
    expect(channel.posted[0]).toMatchObject({ type: 'rbac:changed' })

    wrapper.unmount()
    expect(channel.closed).toBe(true)
  })
})
