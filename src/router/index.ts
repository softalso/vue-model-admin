import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

import { MODEL_RESOURCES, SYSTEM_RESOURCES, type ResourceDef } from '@/config/resources'
import type { MenuKey } from '@/types/menu'

/** 路由按资源 order 注册，保证 `/models` 默认页与列表顺序稳定 */
function byOrder(a: ResourceDef, b: ResourceDef): number {
  return a.order - b.order
}

/**
 * 数据模型 = 每张业务表一个独立页面（页面与表定义就近放在 src/modules/<表名>/），
 * 路径来自资源注册表。`/` 挂 AdminLayout 作为统一后台壳（左栏菜单 + 右侧内容），
 * 页面作为其 children；登录页等无需壳的页面平级独立注册。
 */
const modelRoutes: RouteRecordRaw[] = [...MODEL_RESOURCES].sort(byOrder).map((resource) => ({
  // 子路由使用相对路径，挂载在 `/`（AdminLayout）下：`models/orders`
  path: resource.path.replace(/^\//, ''),
  name: resource.routeName,
  component: resource.component,
  meta: { titleKey: resource.titleKey, menuKey: resource.key as MenuKey },
}))

const systemRoutes: RouteRecordRaw[] = [...SYSTEM_RESOURCES].sort(byOrder).map((resource) => ({
  path: resource.path.replace(/^\//, ''),
  name: resource.routeName,
  component: resource.component,
  meta: { titleKey: resource.titleKey, menuKey: resource.key as MenuKey },
}))

const defaultModelPath = MODEL_RESOURCES[0]?.path ?? '/models'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { titleKey: 'auth.title', public: true },
    },
    {
      path: '/',
      component: () => import('@/c/layout/AdminLayout.vue'),
      children: [
        {
          path: '',
          name: 'home',
          component: () => import('../views/HomeView.vue'),
          meta: { titleKey: 'nav.home' },
        },
        {
          path: 'about',
          name: 'about',
          component: () => import('../views/AboutView.vue'),
          meta: { titleKey: 'nav.about' },
        },
        {
          path: 'models',
          redirect: defaultModelPath,
          meta: { titleKey: 'nav.models' },
        },
        ...modelRoutes,
        ...systemRoutes,
        {
          path: 'forbidden',
          name: 'forbidden',
          component: () => import('@/views/ForbiddenView.vue'),
          meta: { titleKey: 'nav.forbidden' },
        },
        {
          path: ':pathMatch(.*)*',
          name: 'not-found',
          component: () => import('@/views/NotFoundView.vue'),
          meta: { titleKey: 'nav.notFound' },
        },
      ],
    },
  ],
})

export default router
