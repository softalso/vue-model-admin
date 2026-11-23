import antd from 'antdv-next/locale/zh_CN'

export const messages = {
  nav: {
    home: '首页',
    about: '关于',
    models: '数据表',
    trade: '交易域',
    product: '商品域',
    collab: '协作域',
    ops: '运营域',
  },
  model: {
    users: '用户管理',
    orders: '订单管理',
    products: '商品管理',
    contacts: '客户管理',
    articles: '文章管理',
    invoices: '发票管理',
    tasks: '任务管理',
    logs: '操作日志',
  },
  orders: {
    promoTitle: '🎁 限时促销',
    promoDesc: '满 1000 减 100，大客户专属客服通道已开通——提交后由销售跟进。',
  },
  modelCrud: {
    add: '新增',
    edit: '编辑',
    delete: '删除',
    batchDelete: '批量删除',
    action: '操作',
    cancel: '取消',
    required: '请填写该字段',
    pleaseSelect: '请选择',
    createSuccess: '新增成功',
    updateSuccess: '更新成功',
    deleteSuccess: '删除成功',
    deleteConfirmTitle: '确认删除',
    deleteConfirmContent: '确定要删除记录（id={id}）吗？',
    batchDeleteSuccess: '已批量删除',
    batchDeleteConfirmTitle: '确认批量删除',
    batchDeleteConfirmContent: '确定要删除选中的 {count} 条记录吗？',
    export: '导出',
    exportPlaceholder: '演示动作：真实项目在此接导出接口',
    import: '导入',
    view: '查看',
    detail: '详情',
    noDetailFields: '该记录暂无详情字段',
    notImplemented: '该操作尚未接入，敬请期待',
    uploadPending: '存在未完成的文件，请等待上传完成',
    descriptionHint: '补充说明：描述字段用于商品详情页展示，支持 Markdown。',
  },
  home: {
    title: 'Vue 3 + TypeScript Starter',
    subtitle: '脚手架已预置完整工程化工具链，antdv-next 与 Tailwind CSS 已就绪。',
    start: '开始开发',
    secondary: '次要按钮',
  },
  about: {
    title: '关于此工程',
    desc: '配置好的 Vue 3 + TypeScript 起步工程：路由、Lint、格式化、antdv-next、Tailwind、vue-i18n 与 Pinia 一应俱全。',
    tip: '本页同时使用了 antdv-next（表格 / 提示条）、Tailwind（间距 / 文字工具类）与 vue-i18n（多语言），用于演示模块协同。',
    commands: '常用命令',
    colCmd: '命令',
    colDesc: '说明',
    commit: '提交规范',
    commitTip:
      '采用 Conventional Commits：type(scope): subject。commit-msg 由 commitlint 校验，pre-commit 由 lint-staged 执行 ESLint 与 Prettier。',
  },
  app: {
    name: 'vue3-ts-starter',
    tagline: '管理后台',
  },
  common: {
    langLabel: '语言',
    themeLabel: '主题',
    light: '浅色',
    dark: '深色',
    auto: '跟随系统',
    collapseMenu: '折叠 / 展开菜单',
    breadcrumbPlaceholder: '面包屑（二期）',
    closeTab: '关闭标签页',
    userMenuLabel: '用户菜单',
    userMenu: {
      profile: '个人中心',
      settings: '偏好设置',
      logout: '退出登录',
      logoutPlaceholder: '退出登录（占位，待接入登录体系）',
    },
  },
  http: {
    businessError: '请求失败',
    networkError: '网络异常，请稍后重试',
    timeout: '请求超时，请稍后重试',
    httpError: '请求错误',
    emptyData: '响应缺少数据',
  },
  proSearch: {
    search: '查询',
    reset: '重置',
    expand: '展开',
    collapse: '收起',
  },
  proTable: {
    selected: '已选 {count} 项',
    total: '共 {total} 条',
    clearSelect: '取消选择',
    columnSettings: '列设置',
    columnSettingsHidden: '已隐藏 {count} 列',
    columnSettingsAll: '全选',
    columnSettingsReset: '恢复默认',
  },
}

export default {
  // antdv-next 组件语言包：由 locales/index.ts 挂进 i18n，
  // base.vue 通过 messages[locale].antd 取给 <a-config-provider :locale>
  antd,
  ...messages,
}

export type MessageSchema = typeof messages
