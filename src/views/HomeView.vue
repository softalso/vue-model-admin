<template>
  <section>
    <div class="mb-6 flex items-center justify-between">
      <div>
        <h2 class="mb-1 text-2xl font-bold text-ant-primary">{{ t('home.title') }}</h2>
        <p class="mb-0 text-ant-text-secondary">
          {{ t('home.subtitle') }}
        </p>
      </div>
      <a-space>
        <a-button type="primary">{{ t('home.start') }}</a-button>
        <a-button>{{ t('home.secondary') }}</a-button>
      </a-space>
    </div>

    <a-row :gutter="[16, 16]">
      <a-col v-for="item in stack" :key="item.name" :xs="24" :sm="12" :lg="8">
        <a-card :title="item.name" hoverable>
          <template #extra>
            <a-tag color="blue">{{ item.purpose }}</a-tag>
          </template>
          <p class="mb-0 text-ant-text-secondary">{{ item.config }}</p>
        </a-card>
      </a-col>
    </a-row>
  </section>
</template>

<script setup lang="ts">
// useI18n / t 由 unplugin-auto-import 自动导入
const { t } = useI18n()

interface Tool {
  name: string
  purpose: string
  config: string
}

const stack: Tool[] = [
  { name: 'Vue 3', purpose: 'UI 框架（Composition API）', config: 'package.json' },
  { name: 'Vite', purpose: '构建与开发服务器', config: 'vite.config.ts' },
  { name: 'Vue Router', purpose: '路由', config: 'src/router/index.ts' },
  { name: 'TypeScript', purpose: '类型检查（严格）', config: 'tsconfig*.json' },
  { name: 'ESLint', purpose: '代码约定与可维护性', config: 'eslint.config.js' },
  { name: 'Prettier', purpose: '统一格式化', config: '.prettierrc.json' },
  { name: 'Tailwind CSS', purpose: '原子化样式', config: 'src/style.css' },
  {
    name: 'Antdv Next',
    purpose: 'Ant Design Vue3 组件库',
    config: 'src/App.vue / main.ts',
  },
  {
    name: '@antdv-next/tailwind',
    purpose: 'antd 主题变量 → Tailwind tooltip',
    config: 'src/style.css compat.css',
  },
  {
    name: 'PostCSS',
    purpose: '样式后处理（autoprefixer）',
    config: 'postcss.config.js',
  },
  {
    name: 'EditorConfig',
    purpose: '跨编辑器格式统一',
    config: '.editorconfig',
  },
  {
    name: 'Husky + Commitlint',
    purpose: 'Git 提交规范与提交前检查',
    config: '.husky/*, commitlint.config.js',
  },
]
</script>
