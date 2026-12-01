/**
 * 订单 CRUD 端到端占位（T07 骨架，T19 决策暂不接入）。
 *
 * 为什么现在不能写：仓库尚无 E2E 运行器（Playwright 未接入）；应用当前无登录页与守卫，
 * 真实阻塞是运行器与测试数据隔离。先占位保证 `pnpm test:e2e` 可用。
 */
import { describe, it } from 'vitest'

describe('orders 端到端', () => {
  // 阻塞：T19（Playwright 暂不接入，T22 前重评）
  it.skip('登录后新增、查询、删除一条订单应全程可见')
})
