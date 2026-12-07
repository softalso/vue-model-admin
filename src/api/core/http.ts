/**
 * 传输层基座：唯一 axios 工厂 + request 包装。
 *
 * core 只做五件事：建实例、注入头、编码 query/body、错误归一、取消/重试。
 * 不认识 table / 分页 / rows·total / 业务码 —— 这些由 config 的 response 规则描述。
 *
 * 逃生口：raw / 单请求 config 覆盖 / 直接使用 instance。
 */
import axios, { type AxiosInstance, type AxiosRequestConfig, type AxiosResponse } from 'axios'

import { i18n } from '@/locales'
import { resolveConfig } from '../config'
import { encodeBody } from './body'
import { releaseSignal, signalFor } from './cancel'
import { ApiError, notifyError, pickTraceId, toApiError } from './errors'
import { compileRequest, encodeQuery } from './query'
import { resolveRetries, withRetry } from './retry'
import type { ApiConfig, CompiledQuery, HttpMethod, RequestOptions } from './types'

export interface HttpClient {
  /** 基座 axios 实例（极端特殊请求可直接使用） */
  instance: AxiosInstance
  /** 统一请求入口：编码 + 鉴权 + 取消 + 重试 + 错误归一 */
  request: <T = unknown>(options: RequestOptions) => Promise<T>
}

export interface HttpClientHooks {
  /** 401 时尝试续期；返回 true 表示已拿到新 token，可重放一次 */
  refresh?: () => Promise<boolean>
  /** 续期失败或重放仍 401 时通知（清理会话、跳登录） */
  onSessionExpired?: () => void
  /** 403 时通知（权限同步）；失败不覆盖原始 403 */
  onForbidden?: () => void | Promise<void>
}

/** 幂等方法才默认重试（写请求需显式声明次数或幂等键） */
function isIdempotent(method: HttpMethod): boolean {
  return method === 'GET' || method === 'HEAD' || method === 'OPTIONS'
}

/** 轻量 traceId：优先 randomUUID，降级时间戳 + 随机串 */
function createTraceId(): string {
  const cryptoApi = globalThis.crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** 创建传输层基座（同一后端只建一个；不同 baseURL/鉴权才需要第二个实例） */
export function createHttp(baseConfig: ApiConfig, hooks: HttpClientHooks = {}): HttpClient {
  const instance = axios.create({
    baseURL: baseConfig.baseURL,
    timeout: baseConfig.timeout,
  })

  // 请求拦截器：Accept / traceId / 鉴权 / 全局头
  instance.interceptors.request.use((requestConfig) => {
    requestConfig.headers.set('Accept', 'application/json, text/plain, */*')
    requestConfig.headers.set('X-Request-Id', createTraceId())

    if (baseConfig.auth.type === 'bearer') {
      const tokenKey = baseConfig.auth.tokenKey ?? 'token'
      const token = typeof localStorage !== 'undefined' ? localStorage.getItem(tokenKey) : null
      if (token) requestConfig.headers.set('Authorization', `Bearer ${token}`)
    }

    for (const [key, value] of Object.entries(baseConfig.headers ?? {})) {
      requestConfig.headers.set(key, value)
    }
    return requestConfig
  })

  async function request<T = unknown>(options: RequestOptions): Promise<T> {
    const config = resolveConfig(baseConfig, options.config)
    const method = options.method ?? 'GET'

    // 1) query：编译 + 放置。扩展函数（filters/compile）是用户代码，异常也要收敛为 ApiError
    const queryInBody = options.queryPlacement === 'body' && Boolean(options.query)
    const customCompile = Boolean(config.query.compile)

    let compiled: CompiledQuery | undefined
    try {
      compiled = options.query ? compileRequest(options.query, config) : undefined
      if (compiled?.body !== undefined && (method === 'GET' || method === 'HEAD')) {
        throw new ApiError({
          kind: 'contract',
          message:
            'query.compile 返回了 body，但 GET/HEAD 无法携带请求体；请改用 POST 并设置 queryPlacement',
        })
      }
      if (queryInBody && (method === 'GET' || method === 'HEAD')) {
        throw new ApiError({
          kind: 'contract',
          message: "queryPlacement: 'body' 仅适用于 POST/PUT/PATCH 等可携带请求体的方法",
        })
      }
      // 查询整体进 body 时再显式传 body，编译结果会被覆盖而静默丢失；交给 compile 自定义才算明确意图
      if (queryInBody && !customCompile && options.body !== undefined) {
        throw new ApiError({
          kind: 'contract',
          message: "queryPlacement: 'body' 时不要再传 body；如需自定义请求体请配置 query.compile",
        })
      }
    } catch (error) {
      const apiError =
        error instanceof ApiError
          ? error
          : new ApiError({
              kind: 'contract',
              message: `查询编译失败：${error instanceof Error ? error.message : String(error)}`,
            })
      notifyError(apiError, options.silent)
      throw apiError
    }

    const compiledParams = compiled?.params ?? {}
    // M-02：自定义 compile 的 params 始终走 URL；默认扁平结果才按 placement 整体进 body
    const queryParams = {
      ...(options.params ?? {}),
      ...(queryInBody && !customCompile ? {} : compiledParams),
    }
    const search = encodeQuery(queryParams, config)

    // 2) body：显式 body 优先；body 放置时默认扁平结果整体进 body，自定义 compile 用其 body
    const resolvedBody =
      options.body !== undefined
        ? options.body
        : queryInBody
          ? customCompile
            ? compiled?.body
            : compiledParams
          : compiled?.body
    const body = encodeBody(resolvedBody, options.bodyType ?? config.body.type)
    const headers: Record<string, string> = { ...(options.headers ?? {}) }
    if (body.contentType && !headers['Content-Type']) headers['Content-Type'] = body.contentType
    if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey

    // 3) 取消：显式 signal 优先，否则按 cancelKey 管理 latest-wins
    const cancelKey = options.cancelKey
    const ownedSignal = cancelKey && !options.signal ? signalFor(cancelKey) : undefined
    const signal = options.signal ?? ownedSignal

    const axiosConfig: AxiosRequestConfig = {
      method,
      url: options.url,
      params: search.toString() ? search : undefined,
      data: method === 'GET' || method === 'HEAD' ? undefined : body.data,
      headers,
      timeout: options.timeout ?? config.timeout,
      responseType: options.responseType,
      signal,
      onUploadProgress: options.onUploadProgress,
    }

    // 写请求仅当携带 Idempotency-Key 时才允许重试：超时 ≠ 后端未处理，
    // 无幂等键的自动重试可能把一次创建变成两次（设计 §5.9）。
    const allowRetry = isIdempotent(method) || Boolean(options.idempotencyKey)
    const retries = allowRetry
      ? resolveRetries(options.retry ?? (isIdempotent(method) ? true : false))
      : 0

    // 4) 执行 + 重试 + 401 续期：错误先归一为 ApiError，重试层只认瞬时故障
    async function executeRequest(): Promise<AxiosResponse<unknown>> {
      let authAttempted = false
      for (;;) {
        try {
          return await withRetry(
            async () => {
              try {
                return await instance.request(axiosConfig)
              } catch (error) {
                throw toApiError(error)
              }
            },
            { retries },
          )
        } catch (error) {
          const apiError = toApiError(error)

          // 403 可能是角色被他人修改：静默同步一次权限，由页面 watcher 收敛菜单 / 页签
          if (apiError.status === 403 && !options.skipPermissionRefresh && hooks.onForbidden) {
            try {
              await hooks.onForbidden()
            } catch {
              // 同步失败不覆盖原始 403；等下一次聚焦 / 广播再试
            }
          }

          // 首次 401 先静默续期；成功后用同一 config 重放，拦截器会读取新 token。
          if (apiError.status === 401 && !options.skipAuthRefresh && hooks.refresh) {
            if (!authAttempted) {
              authAttempted = true
              let refreshed = false
              try {
                refreshed = await hooks.refresh()
              } catch {
                refreshed = false
              }
              if (refreshed) continue
            }
            hooks.onSessionExpired?.()
          }

          notifyError(apiError, options.silent)
          throw apiError
        }
      }
    }

    try {
      const response = await executeRequest()

      // 5) 逃生口：完整 AxiosResponse
      if (options.raw) return response as T

      const raw = response.data

      const businessError = config.response.businessError?.(raw)
      if (businessError) {
        // 优先取后端回传的 traceId（同 HTTP 错误分支），回退请求侧生成值
        const traceIdValue =
          pickTraceId(response.headers) ?? response.config.headers.get('X-Request-Id')
        const apiError = new ApiError({
          kind: 'business',
          status: response.status,
          code: businessError.code,
          message: businessError.message || i18n.global.t('http.businessError'),
          traceId: typeof traceIdValue === 'string' ? traceIdValue : undefined,
        })
        notifyError(apiError, options.silent)
        throw apiError
      }

      // 6) 空响应容错：204 / 201+Location / 200+空 body
      const isEmpty = response.status === 204 || raw === undefined || raw === null || raw === ''
      if (isEmpty) {
        if (options.expected === 'list') return { rows: [], total: 0 } as T
        if (options.expected === 'data') {
          const apiError = new ApiError({
            kind: 'contract',
            status: response.status,
            message: i18n.global.t('http.emptyData'),
          })
          notifyError(apiError, options.silent)
          throw apiError
        }
        return undefined as T
      }

      // 7) 列表解包 / 单对象解包（规则来自配置）
      if (options.expected === 'list') {
        return (config.response.paginate?.(raw) ?? { rows: [], total: 0 }) as T
      }
      return (config.response.unwrap?.(raw) ?? raw) as T
    } finally {
      if (cancelKey && ownedSignal) releaseSignal(cancelKey, ownedSignal)
    }
  }

  return { instance, request }
}
