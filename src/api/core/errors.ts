/**
 * 统一错误模型与提示策略。
 *
 * 所有失败都收敛为 ApiError，页面按 kind 分支即可：
 * - canceled 不提示；network/timeout 提示可重试；business 展示后端 message；
 * - validation 携带 details（字段级错误数组/对象），由表单按需展开。
 *
 * 提示去重：同一 message 1.5s 内只弹一次，避免并发失败刷屏。
 */
import axios from 'axios'

import { useApp } from '@/composables/app'
import { i18n } from '@/locales'
import type { ApiErrorKind } from './types'

/** 统一错误：kind 决定提示策略，status/code/details 保留后端上下文 */
export class ApiError extends Error {
  kind: ApiErrorKind
  status?: number
  code?: unknown
  details?: unknown
  traceId?: string
  /** 429 时后端给出的 Retry-After（秒） */
  retryAfter?: number

  constructor(init: {
    kind: ApiErrorKind
    message: string
    status?: number
    code?: unknown
    details?: unknown
    traceId?: string
    retryAfter?: number
  }) {
    super(init.message)
    this.name = 'ApiError'
    this.kind = init.kind
    this.status = init.status
    this.code = init.code
    this.details = init.details
    this.traceId = init.traceId
    this.retryAfter = init.retryAfter
  }
}

function t(key: string): string {
  return i18n.global.t(key)
}

/** 从响应体里挑一条可读文案：兼容 message/error/title/detail（字符串） */
function pickMessage(data: unknown): string | undefined {
  if (typeof data === 'string' && data.trim()) return data
  if (!data || typeof data !== 'object') return undefined
  const record = data as Record<string, unknown>
  for (const key of ['message', 'error', 'title', 'detail']) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value
  }
  return undefined
}

/** 从响应头取 traceId（大小写不敏感） */
export function pickTraceId(headers: unknown): string | undefined {
  if (!headers || typeof headers !== 'object') return undefined
  const record = headers as Record<string, unknown>
  const value = record['x-request-id'] ?? record['X-Request-Id']
  return typeof value === 'string' && value ? value : undefined
}

/** 按 HTTP 状态给默认文案（后端未带 message 时兜底） */
function statusMessage(status: number): string {
  switch (status) {
    case 401:
      return t('http.unauthorized')
    case 403:
      return t('http.forbidden')
    case 409:
      return t('http.conflict')
    case 429:
      return t('http.rateLimit')
    default:
      return status >= 500 ? t('http.serverError') : t('http.httpError')
  }
}

/** Retry-After 解析：只接受秒数（HTTP-date 形式交给默认退避） */
function pickRetryAfter(headers: unknown): number | undefined {
  if (!headers || typeof headers !== 'object') return undefined
  const record = headers as Record<string, unknown>
  const value = record['retry-after'] ?? record['Retry-After']
  const seconds = Number(value)
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined
}

/** 任意异常 → ApiError（幂等：已是 ApiError 直接返回） */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error

  if (axios.isCancel(error)) {
    return new ApiError({ kind: 'canceled', message: 'request canceled' })
  }

  if (axios.isAxiosError(error)) {
    if (!error.response) {
      const timedOut = error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT'
      return new ApiError({
        kind: timedOut ? 'timeout' : 'network',
        message: timedOut ? t('http.timeout') : t('http.networkError'),
        code: error.code,
      })
    }
    const { status, data, headers } = error.response
    const kind: ApiErrorKind = status === 400 || status === 422 ? 'validation' : 'http'
    return new ApiError({
      kind,
      status,
      message: pickMessage(data) ?? `${statusMessage(status)} ${status}`,
      code: status,
      details: data,
      traceId: pickTraceId(headers),
      retryAfter: status === 429 ? pickRetryAfter(headers) : undefined,
    })
  }

  return new ApiError({
    kind: 'unknown',
    message: error instanceof Error ? error.message : String(error),
  })
}

/** 提示去重窗口 */
const DEDUPE_MS = 1500
const recentMessages = new Map<string, number>()

/**
 * 统一提示：取消类静默；同一文案 1.5s 内只提示一次。
 * silent = true 时不提示（由调用方自行处理）。
 */
export function notifyError(error: ApiError, silent?: boolean): void {
  if (silent || error.kind === 'canceled') return

  const now = Date.now()
  for (const [message, at] of recentMessages) {
    if (now - at > DEDUPE_MS * 4) recentMessages.delete(message)
  }
  const last = recentMessages.get(error.message)
  if (last !== undefined && now - last < DEDUPE_MS) return
  recentMessages.set(error.message, now)

  useApp().message.error(error.message)
}
