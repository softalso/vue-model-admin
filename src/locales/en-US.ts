import antd from 'antdv-next/locale/en_US'

import type { MessageSchema } from './zh-CN'

export const messages: MessageSchema = {
  nav: {
    home: 'Home',
    about: 'About',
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
}

export default {
  antd,
  ...messages,
}
