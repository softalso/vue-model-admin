import type { Pinia } from 'pinia'
import type { Router } from 'vue-router'

import { useAuthStore } from '@/stores/auth'

/**
 * 全局认证守卫：
 * - public 路由直接放行；已登录访问登录页回首页；
 * - 其余路由要求登录，未登录跳 /login 并携带 redirect。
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
    return true
  })
}
