/**
 * users 分页契约（T07 占位，正式用例随 T12 补齐）。
 *
 * 为什么现在不能写：契约层必须起真实 `mock/routes.ts` 并指向临时数据目录，
 * 该能力由 T08（mock 可测性：MOCK_DATA_DIR / MOCK_DELAY）与 T09（mockServer / httpClient helper）提供。
 * 在此之前不写空断言（见 testing-standards §5 A10），用带追踪编号的 skip 占位。
 */
import { describe, it } from 'vitest'

describe('users 列表契约', () => {
  // 阻塞：T08 + T09；正式断言见 T12 的 T-03（分页）
  it.skip('pageIndex / pageSize 应只返回目标页数据')
})
