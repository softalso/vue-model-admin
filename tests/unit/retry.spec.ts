// @vitest-environment jsdom
/**
 * 重试与退避：次数归一、可重试判定、执行语义。
 * 需要 jsdom：ApiError 依赖的 locales 在模块加载时访问 localStorage/document。
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/core/errors'
import { isRetryable, resolveRetries, withRetry } from '@/api/core/retry'

/** 可重试且退避为 0 的错误，保证用例尽快结束 */
function transient(): ApiError {
  return new ApiError({ kind: 'timeout', message: 'timeout', retryAfter: 0 })
}

describe('resolveRetries', () => {
  it('undefined / false → 0，true → 2，数字夹在 0~2', () => {
    expect(resolveRetries(undefined)).toBe(0)
    expect(resolveRetries(false)).toBe(0)
    expect(resolveRetries(true)).toBe(2)
    expect(resolveRetries(1)).toBe(1)
    expect(resolveRetries(5)).toBe(2)
    expect(resolveRetries(-1)).toBe(0)
  })

  it('NaN / Infinity / -Infinity → 0', () => {
    expect(resolveRetries(Number.NaN)).toBe(0)
    expect(resolveRetries(Number.POSITIVE_INFINITY)).toBe(0)
    expect(resolveRetries(Number.NEGATIVE_INFINITY)).toBe(0)
  })
})

describe('isRetryable', () => {
  it('只认超时 / 网络 / 429 / 502 / 503 / 504', () => {
    expect(isRetryable(new ApiError({ kind: 'timeout', message: 't' }))).toBe(true)
    expect(isRetryable(new ApiError({ kind: 'network', message: 'n' }))).toBe(true)
    expect(isRetryable(new ApiError({ kind: 'http', message: 'h', status: 429 }))).toBe(true)
    expect(isRetryable(new ApiError({ kind: 'http', message: 'h', status: 502 }))).toBe(true)
    expect(isRetryable(new ApiError({ kind: 'http', message: 'h', status: 503 }))).toBe(true)
    expect(isRetryable(new ApiError({ kind: 'http', message: 'h', status: 504 }))).toBe(true)
  })

  it('业务 / 校验 / 普通 4xx·500 / 非 ApiError 一律不重试', () => {
    expect(isRetryable(new ApiError({ kind: 'business', message: 'b' }))).toBe(false)
    expect(isRetryable(new ApiError({ kind: 'validation', message: 'v', status: 400 }))).toBe(false)
    expect(isRetryable(new ApiError({ kind: 'http', message: 'h', status: 500 }))).toBe(false)
    expect(isRetryable(new Error('boom'))).toBe(false)
    expect(isRetryable('x')).toBe(false)
  })
})

describe('withRetry', () => {
  it('瞬时故障重试后成功，任务共执行 3 次', async () => {
    let calls = 0
    const task = vi.fn(async () => {
      calls += 1
      if (calls < 3) throw transient()
      return 'ok'
    })

    await expect(withRetry(task, { retries: 2 })).resolves.toBe('ok')
    expect(task).toHaveBeenCalledTimes(3)
  })

  it('重试次数用尽后抛出最后一次错误', async () => {
    const task = vi.fn(async () => {
      throw transient()
    })

    await expect(withRetry(task, { retries: 2 })).rejects.toMatchObject({ kind: 'timeout' })
    expect(task).toHaveBeenCalledTimes(3)
  })

  it('不可重试错误立即抛出，不消耗重试次数', async () => {
    const task = vi.fn(async () => {
      throw new ApiError({ kind: 'validation', message: 'bad', status: 400 })
    })

    await expect(withRetry(task, { retries: 2 })).rejects.toMatchObject({ kind: 'validation' })
    expect(task).toHaveBeenCalledTimes(1)
  })

  it('retries=0 时只执行一次', async () => {
    const task = vi.fn(async () => {
      throw transient()
    })

    await expect(withRetry(task, { retries: 0 })).rejects.toMatchObject({ kind: 'timeout' })
    expect(task).toHaveBeenCalledTimes(1)
  })

  it('非法重试次数不进入重试循环，首次失败即抛出原错误', async () => {
    const task = vi.fn(async () => {
      throw transient()
    })

    await expect(withRetry(task, { retries: resolveRetries(Number.NaN) })).rejects.toMatchObject({
      kind: 'timeout',
    })
    expect(task).toHaveBeenCalledTimes(1)
  })
})

describe('withRetry 等待上限与非法退避', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('Retry-After: 3600 被截断为 30s', async () => {
    vi.useFakeTimers()
    const task = vi.fn(async () => {
      throw new ApiError({ kind: 'http', message: 'rate', status: 429, retryAfter: 3600 })
    })
    const run = withRetry(task, { retries: 1 }).catch((error: unknown) => error)

    await vi.advanceTimersByTimeAsync(0)
    expect(task).toHaveBeenCalledTimes(1)

    // 未到上限：不应提前重试
    await vi.advanceTimersByTimeAsync(29_999)
    expect(task).toHaveBeenCalledTimes(1)

    // 到达 30s：放行一次重试
    await vi.advanceTimersByTimeAsync(1)
    expect(task).toHaveBeenCalledTimes(2)

    await expect(run).resolves.toMatchObject({ kind: 'http' })
  })

  it('baseDelay: NaN 回退默认 300ms，不产生 0ms 紧循环', async () => {
    vi.useFakeTimers()
    const task = vi.fn(async () => {
      throw new ApiError({ kind: 'timeout', message: 'timeout' })
    })
    const run = withRetry(task, { retries: 1, baseDelay: Number.NaN }).catch(
      (error: unknown) => error,
    )

    await vi.advanceTimersByTimeAsync(0)
    expect(task).toHaveBeenCalledTimes(1)

    // 若 NaN 漏到 setTimeout，0ms 定时器会在这里被冲刷并立即重试
    await vi.advanceTimersByTimeAsync(1)
    expect(task).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(1000)
    expect(task).toHaveBeenCalledTimes(2)

    await expect(run).resolves.toMatchObject({ kind: 'timeout' })
  })
})
