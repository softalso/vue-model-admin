import type { Pinia } from 'pinia'
import type { Router } from 'vue-router'

import { useAuthStore } from '@/stores/auth'
import type { MenuKey } from '@/types/menu'

/**
 * 全局认证 + 菜单守卫（fail-closed）：
 * - 仅 `meta.public` 白名单路由放行；已登录访问登录页回首页；
 * - 其余路由一律要求登录，未登录跳 /login 并携带 redirect；
 * - 登录后汇总 `to.matched` 上的 `menuKey`，无对应菜单键跳 /forbidden 并携带 from。
 * 新增公开页面必须显式声明 public，默认不会漏保护。
 */
export function installAuthGuard(router: Router, pinia: Pinia): void {
  router.beforeEach(async (to) => {
    const auth = useAuthStore(pinia)

    if (to.matched.some((record) => record.meta.public)) {
      if (to.name === 'login' && auth.isAuthenticated) {
        return { name: 'home' }
      }
      return true
    }

    await auth.ensureReady()
    if (!auth.isAuthenticated) {
      return { name: 'login', query: { redirect: to.fullPath } }
    }

    // forbidden 路由本身不声明 menuKey，避免循环
    const requiredMenu = to.matched
      .map((record) => record.meta.menuKey)
      .find((key): key is MenuKey => Boolean(key))
    if (requiredMenu && !auth.hasMenu(requiredMenu)) {
      return { name: 'forbidden', query: { from: to.fullPath } }
    }

    return true
  })
}
