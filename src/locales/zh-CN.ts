import antd from 'antdv-next/locale/zh_CN'

export const messages = {
  nav: {
    home: '首页',
    about: '关于',
    crudDemo: 'CRUD 模板',
  },
  home: {
    title: 'Vue 3 + TypeScript Starter',
    subtitle: '脚手架已预置完整工程化工具链，antdv-next 与 Tailwind CSS 已就绪。',
    start: '开始开发',
    secondary: '次要按钮',
  },
  about: {
    title: '关于此工程',
    desc: '配置好的 Vue 3 + TypeScript 起步工程：路由、Lint、格式化、PostCSS、antdv-next、Tailwind、vue-i18n 与 Pinia 一应俱全。',
    tip: '本页同时使用了 antdv-next（表格 / 提示条）、Tailwind（间距 / 文字工具类）与 vue-i18n（多语言），用于演示模块协同。',
    commands: '常用命令',
    colCmd: '命令',
    colDesc: '说明',
    commit: '提交规范',
    commitTip:
      '采用 Conventional Commits：type(scope): subject。commit-msg 由 commitlint 校验，pre-commit 由 lint-staged 执行 ESLint 与 Prettier。',
  },
  common: {
    langLabel: '语言',
    themeLabel: '主题',
    light: '浅色',
    dark: '深色',
    auto: '跟随系统',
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
  crudDemo: {
    title: 'CRUD 模板页',
    desc: 'ProCrudPage 模板切片演示：只传查询字段、列与请求函数，搜索/翻页/勾选/分页开箱即用。',
    add: '新增',
    batchDelete: '批量删除',
    edit: '编辑',
    delete: '删除',
    name: '名称',
    namePh: '输入名称关键词',
    status: '状态',
    active: '启用',
    inactive: '停用',
    createdAt: '创建日期',
    action: '操作',
    record: '记录',
    type: '类型',
    addTodo: '此处接入新增逻辑',
    editTodo: '此处接入编辑逻辑',
    deleteTodo: '此处接入删除逻辑',
    batchDeleteTodo: '此处接入批量删除逻辑',
    category: '所属区域',
    catGuangzhou: '广州',
    catShenzhen: '深圳',
    catStore: '门店',
    catFactory: '工厂',
    catOffice: '办公室',
    org: '组织架构',
    orgHq: '总部',
    orgSales: '销售部',
    orgOps: '运营部',
    orgBranch: '分公司',
    startTime: '开始时间',
    activeWindow: '营业时段',
    rowSortMoved: '已从第 {from} 行移动到第 {to} 行',
    rowSortTodo: '行序已变,此处接入后端排序接口',
    resetColumnWidths: '重置列宽',
    resetColumnWidthsDone: '列宽已恢复默认',
  },
}

export default {
  // antdv-next 组件语言包：由 locales/index.ts 挂进 i18n，
  // base.vue 通过 messages[locale].antd 取给 <a-config-provider :locale>
  antd,
  ...messages,
}

export type MessageSchema = typeof messages
