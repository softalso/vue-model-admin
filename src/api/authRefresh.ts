/**
 * 401 会话续期：单飞刷新 + 过期通知。
 *
 * 使用裸 axios 调用 `/auth/refresh`，不经过 createHttp 实例，避免刷新失败再次触发刷新。
 * 并发 401 共享同一个 Promise，只会发出一次刷新请求。
 */
import axios from 'axios'

import { apiConfig } from './config'
import { clearTokens, getRefreshToken, saveTokens } from './authStorage'

interface RefreshPayload {
  accessToken?: unknown
  refreshToken?: unknown
}

interface RefreshEnvelope {
  code?: unknown
  data?: RefreshPayload
}

let inflight: Promise<boolean> | null = null
let sessionExpiredHandler: (() => void) | null = null

/** 注册会话过期处理（由 main.ts 在 router/pinia 就绪后注入） */
export function setSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler
}

/** 通知会话过期：清理由注册方负责（store.clear + 跳登录） */
export function notifySessionExpired(): void {
  sessionExpiredHandler?.()
}

/** 单飞刷新 access token：成功返回 true，失败清理会话并返回 false */
export function refreshAccessToken(): Promise<boolean> {
  if (!inflight) {
    inflight = doRefresh().finally(() => {
      inflight = null
    })
  }
  return inflight
}

async function doRefresh(): Promise<boolean> {
  const refreshToken = getRefreshToken()
  if (!refreshToken) {
    clearTokens()
    return false
  }

  try {
    const baseURL = apiConfig.baseURL.replace(/\/+$/, '')
    const response = await axios.post<RefreshEnvelope>(
      `${baseURL}/auth/refresh`,
      { refreshToken },
      {
        timeout: Math.min(apiConfig.timeout, 10_000),
        headers: { Accept: 'application/json' },
      },
    )
    const body = response.data
    const accessToken = body?.data?.accessToken
    if (body?.code !== 0 || typeof accessToken !== 'string' || !accessToken) {
      throw new Error('refresh payload invalid')
    }

    const nextRefreshToken = body.data?.refreshToken
    saveTokens({
      accessToken,
      refreshToken: typeof nextRefreshToken === 'string' ? nextRefreshToken : undefined,
    })
    return true
  } catch {
    clearTokens()
    return false
  }
}
