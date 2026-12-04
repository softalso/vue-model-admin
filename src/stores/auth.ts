import { defineStore } from 'pinia'

import { fetchMe, loginApi, logoutApi, type AuthUser, type LoginPayload } from '../api/auth'
import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from '../api/authStorage'

interface AuthState {
  user: AuthUser | null
  accessToken: string | null
  refreshToken: string | null
  /** 是否已完成首次会话恢复，避免守卫重复请求 me */
  ready: boolean
  loading: boolean
}

/**
 * 登录态：token 由 authStorage 持久化，user 只在内存中；刷新页面通过 /auth/me 恢复。
 */
export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    user: null,
    accessToken: getAccessToken(),
    refreshToken: getRefreshToken(),
    ready: false,
    loading: false,
  }),
  getters: {
    isAuthenticated: (state): boolean => Boolean(state.accessToken),
  },
  actions: {
    async login(payload: LoginPayload): Promise<AuthUser> {
      this.loading = true
      try {
        const result = await loginApi(payload)
        saveTokens({
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
        })
        this.accessToken = result.accessToken
        this.refreshToken = result.refreshToken
        this.user = result.user
        this.ready = true
        return result.user
      } finally {
        this.loading = false
      }
    },

    /** 路由守卫首次进入时恢复会话；无 token 直接完成 */
    async ensureReady(): Promise<void> {
      if (this.ready) return
      const accessToken = getAccessToken()
      this.accessToken = accessToken
      this.refreshToken = getRefreshToken()

      if (!accessToken) {
        this.ready = true
        return
      }

      try {
        this.user = await fetchMe()
      } catch {
        this.clear()
      } finally {
        this.ready = true
      }
    },

    clear(): void {
      clearTokens()
      this.user = null
      this.accessToken = null
      this.refreshToken = null
      this.ready = true
    },

    async logout(): Promise<void> {
      try {
        await logoutApi()
      } catch {
        // 服务端登出失败不阻塞本地会话清理
      }
      this.clear()
    },
  },
})
