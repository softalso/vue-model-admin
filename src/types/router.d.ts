import 'vue-router'

declare module 'vue-router' {
  interface RouteMeta {
    /** i18n 标题键（菜单 / 面包屑 / 文档标题） */
    titleKey?: string
    /** 公开路由白名单；未声明时一律要求登录（fail-closed） */
    public?: boolean
  }
}
