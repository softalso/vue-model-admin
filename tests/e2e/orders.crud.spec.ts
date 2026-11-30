/**
 * 订单 CRUD 端到端占位（T07 骨架，正式用例随 T19 接入）。
 *
 * 为什么现在不能写：仓库尚无 E2E 运行器（Playwright 未接入），
 * 且登录态与完整路由依赖 T19 的批次 A 范围。先占位保证 `pnpm test:e2e` 可用。
 */
import { describe, it } from 'vitest'

describe('orders 端到端', () => {
  // 阻塞：T19（业务模块补测批次 A）+ Playwright 接入
  it.skip('登录后新增、查询、删除一条订单应全程可见')
})
