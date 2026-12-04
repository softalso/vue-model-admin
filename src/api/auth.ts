/**
 * 认证业务 API：登录 / 登出 / 当前用户。
 *
 * 登录与登出都跳过 401 自动续期；登录失败保持静默，由登录页就地展示错误。
 */
import { request } from './http'

export interface AuthUser {
  id: number
  username: string
  name: string
  avatar?: string
  role: 'admin' | 'viewer'
  permissions: string[]
}

export interface LoginPayload {
  username: string
  password: string
}

export interface LoginResult {
  accessToken: string
  refreshToken: string
  expiresIn: number
  user: AuthUser
}

export function loginApi(payload: LoginPayload): Promise<LoginResult> {
  return request<LoginResult>({
    method: 'POST',
    url: '/auth/login',
    body: payload,
    expected: 'data',
    skipAuthRefresh: true,
    silent: true,
  })
}

export function logoutApi(): Promise<void> {
  return request<void>({
    method: 'POST',
    url: '/auth/logout',
    expected: 'none',
    skipAuthRefresh: true,
    silent: true,
  })
}

export function fetchMe(): Promise<AuthUser> {
  return request<AuthUser>({
    url: '/auth/me',
    expected: 'data',
    silent: true,
  })
}
