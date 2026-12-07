import { defineStore } from 'pinia'

import { fetchMe, loginApi, logoutApi, type AuthUser, type LoginPayload } from '../api/auth'
import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from '../api/authStorage'
import type { MenuKey } from '@/types/menu'
import type { PermissionCode } from '@/types/permission'

/** 401（token 失效 / 无权限续期）才视为会话过期；网络错误不能把用户登出 */
function isUnauthorized(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  return (error as { status?: unknown }).status === 401
}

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
    /** 菜单键集合：登录/登出后自动随 user 收敛 */
    menuSet: (state): Set<string> => new Set(state.user?.menus ?? []),
    /** 动作权限码集合：未知码自然不命中 */
    permissionSet: (state): Set<string> => new Set(state.user?.permissions ?? []),
  },
  actions: {
    /** 是否可进入指定菜单（页面访问） */
    hasMenu(key: MenuKey): boolean {
      return this.menuSet.has(key)
    },

    /**
     * 是否拥有指定动作权限（按钮 + 写接口）。
     * 传 `menuKey` 时按资源级动作码 `<menuKey>:<code>` 判定；不传时回退裸动作码，
     * 供引擎/单测在不依赖具体页面的场景使用。
     */
    hasPermission(code: PermissionCode, menuKey?: MenuKey): boolean {
      return this.permissionSet.has(menuKey ? `${menuKey}:${code}` : code)
    },

    /** 任一动作权限命中（可选按菜单收敛） */
    hasAnyPermission(codes: readonly PermissionCode[], menuKey?: MenuKey): boolean {
      return codes.some((code) => this.hasPermission(code, menuKey))
    },

    /** 全部动作权限命中（可选按菜单收敛） */
    hasAllPermissions(codes: readonly PermissionCode[], menuKey?: MenuKey): boolean {
      return codes.every((code) => this.hasPermission(code, menuKey))
    },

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

    /**
     * 重新拉取当前用户（角色保存 / 账号改绑 / 跨标签页同步后调用），让菜单与按钮实时收敛。
     * 只有 401 才清理本地会话；网络 / 超时等瞬时故障保留登录态，等待下次同步重试。
     */
    async refreshUser(): Promise<AuthUser | null> {
      if (!this.accessToken) return null
      try {
        this.user = await fetchMe()
        return this.user
      } catch (error) {
        if (isUnauthorized(error)) this.clear()
        return null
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
