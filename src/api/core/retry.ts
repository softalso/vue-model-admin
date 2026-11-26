/**
 * 重试与退避。
 *
 * 只重试幂等请求或以幂等键标记的写请求（由调用方传入次数），条件：
 * 网络错误、超时、429、502/503/504；取消立即停止。
 * 429 优先使用 Retry-After，其余指数退避 + 抖动，最多 2 次。
 */
import { ApiError } from './errors'

export interface RetryOptions {
  /** 最大重试次数（不含首次请求） */
  retries: number
  /** 基础退避毫秒 */
  baseDelay?: number
}

const MAX_RETRIES = 2

/** 归一后的次数：true → 2，false → 0，数字 → 原值（上限 MAX_RETRIES） */
export function resolveRetries(value: boolean | number | undefined): number {
  if (value === undefined || value === false) return 0
  if (value === true) return MAX_RETRIES
  return Math.max(0, Math.min(value, MAX_RETRIES))
}

/** 是否可重试：只认瞬时故障，业务/校验/取消一律不重试 */
export function isRetryable(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false
  if (error.kind === 'timeout' || error.kind === 'network') return true
  return (
    error.status === 429 || error.status === 502 || error.status === 503 || error.status === 504
  )
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 在当前调用栈内重试：错误必须已归一为 ApiError */
export async function withRetry<T>(task: () => Promise<T>, options: RetryOptions): Promise<T> {
  let attempt = 0
  for (;;) {
    try {
      return await task()
    } catch (error) {
      if (attempt >= options.retries || !isRetryable(error)) throw error
      const retryAfter = error instanceof ApiError ? error.retryAfter : undefined
      const delay =
        retryAfter !== undefined
          ? retryAfter * 1000
          : (options.baseDelay ?? 300) * 2 ** attempt + Math.random() * 100
      attempt += 1
      await sleep(delay)
    }
  }
}
