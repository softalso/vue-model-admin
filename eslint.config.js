import pluginVue from 'eslint-plugin-vue'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import skipFormatting from '@vue/eslint-config-prettier/skip-formatting'

/**
 * Vue 3 + TypeScript 官方推荐的扁平配置（Flat Config）。
 * 职责分工：
 *  - ESLint：代码正确性 / 约定（vue/essential + strongly-recommended + recommended）
 *  - vue-tsc：类型感知规则（vueTsConfigs.recommended）
 *  - Prettier：唯一负责“格式”（skipFormatting 关闭 ESLint 内格式规则）
 */
export default defineConfigWithVueTs(
  {
    name: 'app/files-to-lint',
    files: ['**/*.{ts,mts,tsx,vue}'],
  },
  {
    name: 'app/files-to-ignore',
    ignores: [
      '**/dist/**',
      '**/dist-ssr/**',
      '**/coverage/**',
      '**/node_modules/**',
      '**/public/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/*.d.ts',
    ],
  },
  pluginVue.configs['flat/essential'],
  pluginVue.configs['flat/strongly-recommended'],
  pluginVue.configs['flat/recommended'],
  vueTsConfigs.recommended,
  {
    name: 'project/sfc-block-order',
    // 项目约定：SFC 顶层块顺序 template → script → style（写新组件时 eslint --fix 可自动调整）
    rules: {
      'vue/block-order': ['error', { order: ['template', 'script', 'style'] }],
    },
  },
  skipFormatting,
)
