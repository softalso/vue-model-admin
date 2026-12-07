/**
 * 权限同步：单飞 + 最小间隔刷新当前用户。
 *
 * - 由 main.ts 注入实际刷新逻辑（auth.refreshUser），api 层不反向依赖 store；
 * - 403、窗口聚焦、跨标签页广播共用同一入口，避免并发请求重复拉取 /auth/me；
 * - 网络失败吞掉（不登出、不抛给调用方），等待下一次触发。
 */

type RefreshHandler = () => Promise<unknown>

let handler: RefreshHandler | null = null
let inflight: Promise<unknown> | null = null
let lastRunAt = 0

/** 连续 403 的最小刷新间隔（毫秒） */
const DEFAULT_MIN_INTERVAL = 3_000

/** 注册 / 注销权限刷新实现（main.ts 在 pinia 就绪后注入） */
export function setPermissionRefreshHandler(next: RefreshHandler | null): void {
  handler = next
}

export interface RefreshPermissionsOptions {
  /** 最小间隔（毫秒）；焦点 / 可见性恢复建议用 30s，403 / 广播可用默认值 */
  minInterval?: number
  /** 忽略最小间隔立即刷新（跨标签页广播等场景） */
  force?: boolean
}

/**
 * 触发一次权限同步；并发调用共享同一 Promise。
 * 未注册 handler 或仍在最小间隔内时返回 null / 现有 Promise。
 */
export function refreshPermissions(
  options: RefreshPermissionsOptions = {},
): Promise<unknown> | null {
  if (!handler) return null
  const now = Date.now()
  const minInterval = options.minInterval ?? DEFAULT_MIN_INTERVAL
  if (!options.force && now - lastRunAt < minInterval) return inflight
  if (inflight) return inflight

  lastRunAt = now
  inflight = handler()
    .catch(() => null)
    .finally(() => {
      inflight = null
    })
  return inflight
}
