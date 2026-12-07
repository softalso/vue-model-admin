/**
 * 跨标签页 / 跨会话的权限同步。
 *
 * - 窗口聚焦或标签页重新可见时（节流 30s）拉取一次 /auth/me；
 * - 角色 / 账号绑定变更后通过 BroadcastChannel 通知同浏览器其他标签页立即刷新；
 * - 其他标签页刷新后，订阅方（如角色管理页）可重载服务端数据。
 *
 * 接口侧始终实时按角色授权，这里只解决前端菜单 / 按钮 / 列表滞后的体验问题。
 */
import { refreshPermissions } from '@/api/permissionRefresh'
import { useAuthStore } from '@/stores/auth'

const CHANNEL_NAME = 'vma:rbac-changed'
const FOCUS_MIN_INTERVAL = 30_000

type RbacChangeListener = () => void

const listeners = new Set<RbacChangeListener>()
let channel: BroadcastChannel | null = null
let subscribers = 0

/** 订阅远端权限变更（同一标签页内的保存不触发，调用方自行刷新） */
export function onRbacChanged(listener: RbacChangeListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** 广播一次 RBAC 变更，通知其他标签页刷新会话与数据 */
export function broadcastPermissionChange(): void {
  channel?.postMessage({ type: 'rbac:changed', at: Date.now() })
}

function subscribeChannel(): void {
  if (typeof BroadcastChannel === 'undefined') return
  subscribers += 1
  if (channel) return

  channel = new BroadcastChannel(CHANNEL_NAME)
  channel.onmessage = (event: MessageEvent<unknown>) => {
    const payload = event.data as { type?: unknown } | null
    if (!payload || payload.type !== 'rbac:changed') return

    // 刷新会话与通知订阅方并行：订阅方自行判断当前菜单权限，请求失败会被吞掉
    void refreshPermissions({ force: true })
    for (const listener of listeners) listener()
  }
}

function unsubscribeChannel(): void {
  if (typeof BroadcastChannel === 'undefined') return
  subscribers = Math.max(0, subscribers - 1)
  if (subscribers > 0 || !channel) return
  channel.close()
  channel = null
}

/**
 * 在壳层挂载：聚焦 / 可见性刷新 + 跨标签页广播监听。
 * 只应在 AdminLayout 调用一次；离开壳层时自动解绑。
 */
export function useAuthSync(): void {
  const auth = useAuthStore()

  /** 聚焦或重新可见时同步；隐藏状态（切换标签）不触发，避免切走时请求 */
  function syncOnFocus(): void {
    if (!auth.isAuthenticated) return
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    void refreshPermissions({ minInterval: FOCUS_MIN_INTERVAL })
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === 'visible') syncOnFocus()
  }

  onMounted(() => {
    subscribeChannel()
    window.addEventListener('focus', syncOnFocus)
    document.addEventListener('visibilitychange', onVisibilityChange)
  })

  onBeforeUnmount(() => {
    unsubscribeChannel()
    window.removeEventListener('focus', syncOnFocus)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  })
}
