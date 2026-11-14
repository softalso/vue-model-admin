import { createRouter, createWebHistory } from 'vue-router'

/**
 * 数据模型 = 每张业务表一个独立页面（views/models/*），路径 /models/<key>。
 * 顶层保持极简：/ 与 /about 为脚手架演示页，/models 为数据表集合。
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
      component: () => import('../views/models/ModelHost.vue'),
      children: [
        {
          path: 'users',
          name: 'model-users',
          component: () => import('../views/models/UsersView.vue'),
          meta: { title: '用户管理' },
        },
        {
          path: 'orders',
          name: 'model-orders',
          component: () => import('../views/models/OrdersView.vue'),
          meta: { title: '订单管理' },
        },
        {
          path: 'products',
          name: 'model-products',
          component: () => import('../views/models/ProductsView.vue'),
          meta: { title: '商品管理' },
        },
        {
          path: 'contacts',
          name: 'model-contacts',
          component: () => import('../views/models/ContactsView.vue'),
          meta: { title: '客户管理' },
        },
        {
          path: 'articles',
          name: 'model-articles',
          component: () => import('../views/models/ArticlesView.vue'),
          meta: { title: '文章管理' },
        },
        {
          path: 'invoices',
          name: 'model-invoices',
          component: () => import('../views/models/InvoicesView.vue'),
          meta: { title: '发票管理' },
        },
        {
          path: 'tasks',
          name: 'model-tasks',
          component: () => import('../views/models/TasksView.vue'),
          meta: { title: '任务管理' },
        },
        {
          path: 'logs',
          name: 'model-logs',
          component: () => import('../views/models/LogsView.vue'),
          meta: { title: '操作日志' },
        },
      ],
    },
  ],
})

export default router
