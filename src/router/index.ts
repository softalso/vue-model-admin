import { createRouter, createWebHistory } from 'vue-router'

/**
 * 数据模型 = 每张业务表一个独立页面（页面与表定义就近放在 src/modules/<表名>/），
 * 路径 /models/<key>。/ 挂 AdminLayout 作为统一后台壳（左栏菜单 + 右侧内容），
 * 页面作为其 children；将来登录页等无需壳的页面可平级独立注册。
 */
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
          redirect: '/models/users',
          meta: { titleKey: 'nav.models' },
        },
        {
          path: 'models/users',
          name: 'model-users',
          component: () => import('@/modules/users/UsersView.vue'),
          meta: { titleKey: 'model.users', menuKey: 'model.users' },
        },
        {
          path: 'models/orders',
          name: 'model-orders',
          component: () => import('@/modules/orders/OrdersView.vue'),
          meta: { titleKey: 'model.orders', menuKey: 'model.orders' },
        },
        {
          path: 'models/products',
          name: 'model-products',
          component: () => import('@/modules/products/ProductsView.vue'),
          meta: { titleKey: 'model.products', menuKey: 'model.products' },
        },
        {
          path: 'models/contacts',
          name: 'model-contacts',
          component: () => import('@/modules/contacts/ContactsView.vue'),
          meta: { titleKey: 'model.contacts', menuKey: 'model.contacts' },
        },
        {
          path: 'models/articles',
          name: 'model-articles',
          component: () => import('@/modules/articles/ArticlesView.vue'),
          meta: { titleKey: 'model.articles', menuKey: 'model.articles' },
        },
        {
          path: 'models/invoices',
          name: 'model-invoices',
          component: () => import('@/modules/invoices/InvoicesView.vue'),
          meta: { titleKey: 'model.invoices', menuKey: 'model.invoices' },
        },
        {
          path: 'models/tasks',
          name: 'model-tasks',
          component: () => import('@/modules/tasks/TasksView.vue'),
          meta: { titleKey: 'model.tasks', menuKey: 'model.tasks' },
        },
        {
          path: 'models/logs',
          name: 'model-logs',
          component: () => import('@/modules/logs/LogsView.vue'),
          meta: { titleKey: 'model.logs', menuKey: 'model.logs' },
        },
        {
          path: 'system/roles',
          name: 'system-roles',
          component: () => import('@/modules/system/roles/RolesView.vue'),
          meta: { titleKey: 'system.roles.title', menuKey: 'system.roles' },
        },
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
