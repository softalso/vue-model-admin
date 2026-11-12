import antd from 'antdv-next/locale/en_US'

import type { MessageSchema } from './zh-CN'

export const messages: MessageSchema = {
  nav: {
    home: 'Home',
    about: 'About',
    crudDemo: 'CRUD Demo',
  },
  home: {
    title: 'Vue 3 + TypeScript Starter',
    subtitle: 'A scaffold with the full engineering toolchain — antdv-next and Tailwind CSS ready.',
    start: 'Get Started',
    secondary: 'Secondary',
  },
  about: {
    title: 'About this project',
    desc: 'A Vue 3 + TypeScript starter: Router, Lint, formatting, PostCSS, antdv-next, Tailwind, vue-i18n and Pinia all wired up.',
    tip: 'This page combines antdv-next (table / alerts), Tailwind (spacing / typography utilities) and vue-i18n (i18n) to demonstrate modules working together.',
    commands: 'Common commands',
    colCmd: 'Command',
    colDesc: 'Description',
    commit: 'Commit conventions',
    commitTip:
      'Conventional Commits: type(scope): subject. commit-msg is validated by commitlint; pre-commit runs ESLint and Prettier via lint-staged.',
  },
  common: {
    langLabel: 'Language',
    themeLabel: 'Theme',
    light: 'Light',
    dark: 'Dark',
    auto: 'Auto',
  },
  proSearch: {
    search: 'Search',
    reset: 'Reset',
    expand: 'Expand',
    collapse: 'Collapse',
  },
  proTable: {
    selected: 'Selected {count}',
    total: 'Total {total}',
    clearSelect: 'Clear selection',
  },
  crudDemo: {
    title: 'CRUD Template Page',
    desc: 'ProCrudPage template demo: pass search fields, columns and a request fn — search/pagination/selection out of the box.',
    add: 'Add',
    batchDelete: 'Batch Delete',
    edit: 'Edit',
    delete: 'Delete',
    name: 'Name',
    namePh: 'Input name keyword',
    status: 'Status',
    active: 'Active',
    inactive: 'Inactive',
    createdAt: 'Created At',
    action: 'Actions',
    record: 'Record',
    type: 'Type',
    addTodo: 'Wire up add logic here',
    editTodo: 'Wire up edit logic here',
    deleteTodo: 'Wire up delete logic here',
    batchDeleteTodo: 'Wire up batch delete logic here',
    category: 'Category',
    catGuangzhou: 'Guangzhou',
    catShenzhen: 'Shenzhen',
    catStore: 'Store',
    catFactory: 'Factory',
    catOffice: 'Office',
    org: 'Org',
    orgHq: 'HQ',
    orgSales: 'Sales',
    orgOps: 'Operations',
    orgBranch: 'Branch',
    startTime: 'Start Time',
    activeWindow: 'Active Window',
  },
}

export default {
  antd,
  ...messages,
}
