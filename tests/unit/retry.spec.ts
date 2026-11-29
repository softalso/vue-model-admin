// @vitest-environment jsdom
/**
 * 重试与退避：次数归一、可重试判定、执行语义。
 * 需要 jsdom：ApiError 依赖的 locales 在模块加载时访问 localStorage/document。
 */
import { describe, expect, it, vi } from 'vitest'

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
})
