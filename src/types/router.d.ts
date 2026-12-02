import 'vue-router'

declare module 'vue-router' {
  interface RouteMeta {
    /** i18n 标题键（菜单 / 面包屑 / 文档标题） */
    titleKey?: string
    /** 无需登录即可访问（如登录页） */
    public?: boolean
    /** 需要登录后访问（父路由声明后子路由继承） */
    requiresAuth?: boolean
  }
}
