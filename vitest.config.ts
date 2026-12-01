/**
 * Vitest 配置：复用 vite.config.ts 的插件与别名，避免维护第二套构建链。
 *
 * 分层（T07）：按目录拆 projects，各层独立 include / environment，互不干扰。
 * - `pnpm test:unit`         → tests/unit，node（少数 DOM 依赖用例用文件头 docblock 显式覆盖）
 * - `pnpm test:components`   → tests/components，jsdom
 * - `pnpm test:integration`  → tests/integration（含 contract），node
 * - `pnpm test:e2e`          → tests/e2e，node（浏览器层由 Playwright 承接，尚未接入）
 *
 * 补充约定：
 * - 默认 environment 为 node（纯逻辑 / 契约用例最快）；
 * - 需要 DOM 的用例在文件头加 `// @vitest-environment jsdom`；
 * - 刻意不挂 mockServerPlugin / stripSourcemapForEdge / tailwindcss：
 *   前两者是 dev server 专用，tailwind 对断言无意义。
 * - dts 关闭：跑测试不重写 types/*.d.ts，避免脏 diff。
 */
import { AntdvNextResolver } from '@antdv-next/auto-import-resolver'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { defineConfig } from 'vitest/config'

/** 各层共享的用例配置，避免只改一层导致环境差异 */
const sharedTest = {
  globals: false,
  // 每个用例前清空 mock 调用记录，避免跨用例串扰
  clearMocks: true,
  setupFiles: ['./tests/setup.ts'],
}

export default defineConfig({
  plugins: [
    AutoImport({
      imports: ['vue', 'vue-router', '@vueuse/core', 'vue-i18n', 'pinia'],
      dts: false,
    }),
    Components({
      dts: false,
      resolvers: [AntdvNextResolver()],
    }),
    vue(),
  ],
  resolve: {
    alias: {
      // 与 vite.config.ts 保持同序：更长的 '@/c' 必须在 '@' 之前
      '@/c': fileURLToPath(new URL('./src/components', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    ...sharedTest,
    environment: 'node',
    // 用例归属由下面各 project 的 include 决定：根配置不再声明 include，
    // 否则根会被当成一个额外 project，把全部目录重复跑一遍（`--project` 也就失效）。
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.spec.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'components',
          include: ['tests/components/**/*.spec.ts'],
          environment: 'jsdom',
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.spec.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'e2e',
          include: ['tests/e2e/**/*.spec.ts'],
          environment: 'node',
        },
      },
    ],
    coverage: {
      provider: 'v8',
      // 显式声明报告产物：json / json-summary 供 diff 覆盖率脚本（T17）读取，
      // clover 保留供外部覆盖率平台消费，text / html 供人读。
      reporter: ['text', 'html', 'clover', 'json', 'json-summary'],
      // 口径覆盖全部运行时代码：业务模块与组件不再排除在外（T01）。
      // 阈值先锁实测 G0 减 2，阶段 3 后按路线图抬升。
      include: [
        'src/api/**/*.ts',
        'src/composables/**/*.ts',
        'src/models/**/*.ts',
        'src/components/**/*.{ts,vue}',
        'src/modules/**/*.{ts,vue}',
        'src/stores/**/*.ts',
      ],
      // 纯类型 / 纯再导出文件不计入，避免恒 0% 拉低口径可信度
      // （models/types.ts 含运行时常量，不能排除）
      exclude: [
        'src/api/types.ts',
        'src/api/core/types.ts',
        'src/components/**/types.ts',
        'src/models/index.ts',
        'src/**/*.d.ts',
      ],
      // G0（2026-11-30 实测）：语句 35.02 / 分支 42.52 / 函数 23.83 / 行 36.83。
      // 阈值取 G0 - 2 作为回归护栏，阶段 3 后按路线图逐批抬升。
      //
      // 分目录阈值（T17，2026-12-01 实测 - 2，先锁「不下降」）：
      // api 97.22 / api-core 99.23 / models 100 / composables 98.35 / components 56.17。
      // 路线图 §4.5.7 的目标是各目录行覆盖 ≥ 85%，由阶段 3（T19-T21）补测后逐批抬升，
      // 现在直接设 85% 会让存量低覆盖目录把整条门禁卡死。
      thresholds: {
        lines: 34.83,
        statements: 33.02,
        functions: 21.83,
        branches: 40.52,
        'src/api/**': { lines: 95 },
        'src/api/core/**': { lines: 97 },
        'src/models/**': { lines: 98 },
        'src/composables/**': { lines: 96 },
        'src/components/**': { lines: 54 },
      },
    },
  },
})
