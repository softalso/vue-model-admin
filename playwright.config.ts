/**
 * Playwright E2E 配置（T22 前置）。
 *
 * 与 vitest 分层的关系：
 * - vitest 负责 unit / components / integration（见 vitest.config.ts）；
 * - E2E 单独由 Playwright 驱动，tests/e2e 不再进入 vitest project。
 *
 * 数据隔离：webServer 跑 scripts/e2e-server.mjs，用临时 MOCK_DATA_DIR + MOCK_DELAY=0，
 * 每次运行都是新种子库，不写仓库 mock/data；单 worker 串行，避免同表并发写。
 */
import { defineConfig, devices } from '@playwright/test'

const BASE_URL = 'http://127.0.0.1:4173'

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  // 数据是磁盘表 + 单服务实例，串行执行最稳；用例内用唯一名避免重复
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  outputDir: 'test-results',
  use: {
    baseURL: BASE_URL,
    locale: 'zh-CN',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'node scripts/e2e-server.mjs',
    url: BASE_URL,
    // 不复用已有服务：复用会导致临时数据目录失效，测试写进 mock/data
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
})
