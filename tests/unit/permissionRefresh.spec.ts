/**
 * 权限同步入口：单飞、最小间隔与失败降级。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

beforeEach(() => {
  vi.resetModules()
})

async function loadModule() {
  return import('@/api/permissionRefresh')
}

describe('refreshPermissions', () => {
  it('未注册处理器时返回 null', async () => {
    const { refreshPermissions } = await loadModule()

    expect(refreshPermissions()).toBeNull()
  })

  it('并发调用共享同一 Promise，只执行一次刷新', async () => {
    const { refreshPermissions, setPermissionRefreshHandler } = await loadModule()
    let release: () => void = () => undefined
    const handler = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve
        }),
    )
    setPermissionRefreshHandler(handler)

    const first = refreshPermissions()
    const second = refreshPermissions()
    expect(handler).toHaveBeenCalledTimes(1)
    expect(second).toBe(first)

    release()
    await first
  })

  it('最小间隔内不重复刷新，force 可立即触发', async () => {
    const { refreshPermissions, setPermissionRefreshHandler } = await loadModule()
    const handler = vi.fn(async () => null)
    setPermissionRefreshHandler(handler)

    await refreshPermissions()
    const skipped = refreshPermissions({ minInterval: 60_000 })
    expect(skipped).toBeNull()
    expect(handler).toHaveBeenCalledTimes(1)

    await refreshPermissions({ force: true })
    expect(handler).toHaveBeenCalledTimes(2)
  })

  it('刷新失败被吞掉，不阻塞下一次同步', async () => {
    const { refreshPermissions, setPermissionRefreshHandler } = await loadModule()
    const handler = vi.fn().mockRejectedValueOnce(new Error('network')).mockResolvedValue(null)
    setPermissionRefreshHandler(handler)

    await expect(refreshPermissions({ force: true })).resolves.toBeNull()
    await refreshPermissions({ force: true })

    expect(handler).toHaveBeenCalledTimes(2)
  })
})
