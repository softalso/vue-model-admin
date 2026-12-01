/**
 * invoices 批量操作链路（T20）：状态筛选 → 批量删除 → 复核。
 *
 * 契约层用例：起真实 mock/routes.ts（临时数据目录 + 系统端口），
 * 不手写 MSW handler，确保「前端序列化 ↔ 后端解析」一致。
 * 页面只读权限（不开放批删入口）由 tests/integration/invoices.list-flow.spec.ts 锁定。
 */
import { afterAll, beforeAll, expect, it } from 'vitest'

import { defaultConfig, resolveConfig } from '@/api/config'
import { createTableApi, type TableApi } from '@/api/table'
import type { InvoiceRow } from '@/modules/invoices/model'

import { createTestHttp } from '../helpers/httpClient'
import { startMockServer, type MockServer } from '../helpers/mockServer'

let mock: MockServer
let api: TableApi<InvoiceRow>

beforeAll(async () => {
  mock = await startMockServer()
  api = createTableApi<InvoiceRow>(
    createTestHttp(mock.baseURL),
    '/invoices',
    resolveConfig(defaultConfig, { auth: { type: 'none' } }),
  )
})

afterAll(async () => {
  await mock.dispose()
})

/** 按审核状态查询全部行 */
async function listByStatus(status: string) {
  return api.list({
    page: { index: 1, size: 200 },
    filters: [{ field: 'status', op: 'eq', value: status }],
  })
}

it('状态筛选 → 批量删除 → 复核：只删所选记录，其余状态不受影响', async () => {
  const pendingBefore = await listByStatus('pending')
  const approvedBefore = await listByStatus('approved')
  expect(approvedBefore.rows.length).toBeGreaterThan(1)

  const targets = approvedBefore.rows.slice(0, 2).map((row) => row.id)
  const deleted = await api.batchRemove(targets)

  expect(deleted).toBe(2)

  const approvedAfter = await listByStatus('approved')
  expect(approvedAfter.total).toBe(approvedBefore.total - 2)
  expect(approvedAfter.rows.some((row) => targets.includes(row.id))).toBe(false)

  const pendingAfter = await listByStatus('pending')
  expect(pendingAfter.total).toBe(pendingBefore.total)
})

it('重复删除同一批 id 返回 0，不误删其他记录', async () => {
  const { rows } = await listByStatus('void')
  expect(rows.length).toBeGreaterThan(0)

  const ids = rows.slice(0, 1).map((row) => row.id)
  await expect(api.batchRemove(ids)).resolves.toBe(1)
  await expect(api.batchRemove(ids)).resolves.toBe(0)

  const after = await listByStatus('void')
  expect(after.rows.some((row) => ids.includes(row.id))).toBe(false)
})
