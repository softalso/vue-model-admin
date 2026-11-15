import antd from 'antdv-next/locale/en_US'

import type { MessageSchema } from './zh-CN'

export const messages: MessageSchema = {
  nav: {
    home: 'Home',
    about: 'About',
    models: 'Data Tables',
  },
  modelCrud: {
    add: 'Add',
    edit: 'Edit',
    delete: 'Delete',
    batchDelete: 'Batch Delete',
    action: 'Actions',
    cancel: 'Cancel',
    required: 'This field is required',
    pleaseSelect: 'Please select',
    createSuccess: 'Created',
    updateSuccess: 'Updated',
    deleteSuccess: 'Deleted',
    deleteConfirmTitle: 'Confirm delete',
    deleteConfirmContent: 'Delete record (id={id})?',
    batchDeleteSuccess: 'Batch deleted',
    batchDeleteConfirmTitle: 'Confirm batch delete',
    batchDeleteConfirmContent: 'Delete the {count} selected records?',
    export: 'Export',
    exportPlaceholder: 'Demo action: wire up the real export API here.',
    descriptionHint: 'Note: this field is shown on the product detail page, Markdown supported.',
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
  http: {
    businessError: 'Request failed',
    networkError: 'Network error, please try again',
    timeout: 'Request timed out, please try again',
    httpError: 'HTTP error',
    emptyData: 'Response missing data',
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
    columnSettings: 'Columns',
    columnSettingsHidden: '{count} hidden',
    columnSettingsAll: 'Select all',
    columnSettingsReset: 'Reset',
  },
}

export default {
  antd,
  ...messages,
}
