import { createRouter, createWebHistory } from 'vue-router'

/**
 * 数据模型 = 每张业务表一个独立页面（页面与表定义就近放在 src/modules/<表名>/），
 * 路径 /models/<key>。顶层保持极简：/ 与 /about 为脚手架演示页，/models/<key> 为各数据表页面。
 */
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('../views/HomeView.vue'),
    },
    {
      path: '/about',
      name: 'about',
      component: () => import('../views/AboutView.vue'),
    },
    {
      path: '/models',
      redirect: '/models/users',
    },
    {
      path: '/models/users',
      name: 'model-users',
      component: () => import('@/modules/users/UsersView.vue'),
    },
    {
      path: '/models/orders',
      name: 'model-orders',
      component: () => import('@/modules/orders/OrdersView.vue'),
    },
    {
      path: '/models/products',
      name: 'model-products',
      component: () => import('@/modules/products/ProductsView.vue'),
    },
    {
      path: '/models/contacts',
      name: 'model-contacts',
      component: () => import('@/modules/contacts/ContactsView.vue'),
    },
    {
      path: '/models/articles',
      name: 'model-articles',
      component: () => import('@/modules/articles/ArticlesView.vue'),
    },
    {
      path: '/models/invoices',
      name: 'model-invoices',
      component: () => import('@/modules/invoices/InvoicesView.vue'),
    },
    {
      path: '/models/tasks',
      name: 'model-tasks',
      component: () => import('@/modules/tasks/TasksView.vue'),
    },
    {
      path: '/models/logs',
      name: 'model-logs',
      component: () => import('@/modules/logs/LogsView.vue'),
    },
  ],
})

export default router
