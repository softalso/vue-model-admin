/**
 * 取消键管理：同一 key 的新请求会 abort 旧请求（列表 latest-wins）。
 *
 * 只做键 → AbortController 的映射，不知道业务；表格/搜索各自约定 key。
 */
const controllers = new Map<string, AbortController>()

/** 取某 key 的 signal：先 abort 同键旧请求，再建新控制器 */
export function signalFor(key: string): AbortSignal {
  controllers.get(key)?.abort()
  const controller = new AbortController()
  controllers.set(key, controller)
  return controller.signal
}

/** 请求结束后释放键（仅当仍是当前控制器时，避免误删新请求） */
export function releaseSignal(key: string, signal: AbortSignal): void {
  const controller = controllers.get(key)
  if (controller?.signal === signal) controllers.delete(key)
}

/** 取消全部在途请求（路由切换/登出时用） */
export function abortAll(): void {
  for (const controller of controllers.values()) controller.abort()
  controllers.clear()
}
