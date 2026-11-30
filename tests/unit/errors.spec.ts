/**
 * 错误归一与提示策略：Axios 各类异常 → ApiError，提示去重 / 静默。
 */
import {
  AxiosError,
  CanceledError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { messageError } = vi.hoisted(() => ({ messageError: vi.fn() }))

vi.mock('@/composables/app', () => ({
  useApp: () => ({ message: { error: messageError } }),
}))

import { ApiError, notifyError, pickTraceId, toApiError } from '@/api/core/errors'

/** 构造带 response 的 AxiosError */
function axiosHttpError(status: number, data: unknown, headers: Record<string, string> = {}) {
  const config = { headers: {} } as InternalAxiosRequestConfig
  const response = {
    data,
    status,
    statusText: 'ERR',
    headers,
    config,
  } as AxiosResponse

  return new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, undefined, response)
}

beforeEach(() => {
  messageError.mockClear()
  // 去重依赖 Date.now：固定时间，避免真实时间跨用例串扰
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('ApiError', () => {
  it('保留 kind 与后端上下文', () => {
    const error = new ApiError({
      kind: 'validation',
      message: 'bad',
      status: 422,
      code: 'E1',
      details: [{ field: 'name' }],
      traceId: 't-1',
      retryAfter: 3,
    })

    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('ApiError')
    expect(error.kind).toBe('validation')
    expect(error.status).toBe(422)
    expect(error.code).toBe('E1')
    expect(error.details).toEqual([{ field: 'name' }])
    expect(error.traceId).toBe('t-1')
    expect(error.retryAfter).toBe(3)
  })
})

describe('toApiError', () => {
  it('已是 ApiError 时原样返回（幂等）', () => {
    const original = new ApiError({ kind: 'http', message: 'x' })

    expect(toApiError(original)).toBe(original)
  })

  it('取消请求归一为 canceled', () => {
    expect(toApiError(new CanceledError('canceled'))).toMatchObject({ kind: 'canceled' })
  })

  it('无 response 时区分超时与网络错误', () => {
    expect(toApiError(new AxiosError('t', 'ECONNABORTED'))).toMatchObject({ kind: 'timeout' })
    expect(toApiError(new AxiosError('t', 'ETIMEDOUT'))).toMatchObject({ kind: 'timeout' })
    expect(toApiError(new AxiosError('n', 'ERR_NETWORK'))).toMatchObject({ kind: 'network' })
  })

  it('400 / 422 归一为 validation，并保留 data 与 status', () => {
    const error = toApiError(axiosHttpError(400, { message: '字段错误' }))

    expect(error).toMatchObject({
      kind: 'validation',
      status: 400,
      code: 400,
      message: '字段错误',
      details: { message: '字段错误' },
    })
  })

  it('其余状态归一为 http，无 message 时用状态兜底文案', () => {
    // 文案随运行期语言变化，这里只断言状态与「兜底文案包含状态码」
    expect(toApiError(axiosHttpError(500, null))).toMatchObject({
      kind: 'http',
      status: 500,
      message: expect.stringContaining('500'),
    })
    expect(toApiError(axiosHttpError(404, null))).toMatchObject({
      status: 404,
      message: expect.stringContaining('404'),
    })
  })

  it('429 解析 Retry-After（秒）', () => {
    const error = toApiError(axiosHttpError(429, null, { 'retry-after': '2' }))

    expect(error).toMatchObject({ kind: 'http', status: 429, retryAfter: 2 })
  })

  it('401 / 403 / 409 归一为 http，并用状态兜底文案', () => {
    for (const status of [401, 403, 409]) {
      const error = toApiError(axiosHttpError(status, null))

      expect(error).toMatchObject({ kind: 'http', status })
      expect(error.message).toContain(String(status))
    }
  })

  it('429 无 Retry-After 时 retryAfter 为 undefined', () => {
    expect(toApiError(axiosHttpError(429, null))).toMatchObject({
      kind: 'http',
      status: 429,
      retryAfter: undefined,
    })
  })

  it('null / undefined 入参与未知异常一致，归一为 unknown', () => {
    expect(toApiError(null)).toMatchObject({ kind: 'unknown', message: 'null' })
    expect(toApiError(undefined)).toMatchObject({ kind: 'unknown', message: 'undefined' })
  })

  it('从响应头提取 traceId', () => {
    const error = toApiError(axiosHttpError(500, null, { 'x-request-id': 'trace-1' }))

    expect(error.traceId).toBe('trace-1')
  })

  it('非 Axios 异常归一为 unknown', () => {
    expect(toApiError(new Error('boom'))).toMatchObject({ kind: 'unknown', message: 'boom' })
    expect(toApiError('raw')).toMatchObject({ kind: 'unknown', message: 'raw' })
  })
})

describe('pickTraceId', () => {
  it('大小写不敏感，非法值返回 undefined', () => {
    expect(pickTraceId({ 'x-request-id': 'a' })).toBe('a')
    expect(pickTraceId({ 'X-Request-Id': 'b' })).toBe('b')
    expect(pickTraceId({ 'x-request-id': '' })).toBeUndefined()
    expect(pickTraceId(null)).toBeUndefined()
    expect(pickTraceId({ 'x-request-id': 1 })).toBeUndefined()
  })
})

describe('notifyError', () => {
  it('正常错误调用 message.error', () => {
    notifyError(new ApiError({ kind: 'http', message: '提示-正常' }))

    expect(messageError).toHaveBeenCalledWith('提示-正常')
  })

  it('silent 与 canceled 不提示', () => {
    notifyError(new ApiError({ kind: 'http', message: '提示-silent' }), true)
    notifyError(new ApiError({ kind: 'canceled', message: '提示-canceled' }))

    expect(messageError).not.toHaveBeenCalled()
  })

  it('同一文案在去重窗口内只提示一次', () => {
    const error = new ApiError({ kind: 'http', message: '提示-去重' })

    notifyError(error)
    notifyError(error)

    expect(messageError).toHaveBeenCalledTimes(1)
  })

  it('超过去重窗口后同一文案再次提示', () => {
    const error = new ApiError({ kind: 'http', message: '提示-过期' })

    notifyError(error)
    vi.advanceTimersByTime(1600)
    notifyError(error)

    expect(messageError).toHaveBeenCalledTimes(2)
  })
})
