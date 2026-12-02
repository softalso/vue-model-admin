/**
 * 认证 token 的唯一存取点。
 *
 * - access token 沿用既有键 `token`，与 core/http.ts 的 Bearer 注入保持一致；
 * - refresh token 使用独立键，避免与业务 localStorage 键冲突；
 * - 所有读写集中在此，组件与 store 不直接操作 localStorage。
 */
export const ACCESS_TOKEN_KEY = 'token'
export const REFRESH_TOKEN_KEY = 'refresh-token'

export interface AuthTokens {
  accessToken: string
  refreshToken?: string
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function getAccessToken(): string | null {
  return storage()?.getItem(ACCESS_TOKEN_KEY) ?? null
}

export function getRefreshToken(): string | null {
  return storage()?.getItem(REFRESH_TOKEN_KEY) ?? null
}

/** 写入 token；未提供 refreshToken 时保留已有值（刷新响应可能不轮换） */
export function saveTokens(tokens: AuthTokens): void {
  const target = storage()
  if (!target) return
  target.setItem(ACCESS_TOKEN_KEY, tokens.accessToken)
  if (tokens.refreshToken !== undefined) {
    target.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken)
  }
}

/** 清空认证 token（只删本模块的键，不动主题/语言等其他存储） */
export function clearTokens(): void {
  const target = storage()
  if (!target) return
  target.removeItem(ACCESS_TOKEN_KEY)
  target.removeItem(REFRESH_TOKEN_KEY)
}
