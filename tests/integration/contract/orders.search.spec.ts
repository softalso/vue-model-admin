/**
 * orders 条件数组搜索契约（T12）：T-06 / T-11 / T-12 / T-13。
 *
 * orders 是「POST /orders/search + conditions 数组」方言：过滤条件结构由
 * src/api/presets/conditionList.ts 编译，分页/排序仍沿用 pageIndex/sortTag。
 * 请求全程走前端 createTableApi 与真实 mock/routes.ts。
 * 编号缺口裁决见 users.query.spec.ts 文件头。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { defaultConfig, resolveConfig } from '@/api/config'
import type { HttpClient } from '@/api/core/http'
import { normalizeSearch } from '@/api/normalize'
import { conditionListConfig } from '@/api/presets/conditionList'
import type { TableApi } from '@/api/table'
import { createTableApi } from '@/api/table'
import type { OrderRow } from '@/modules/orders/model'
import { ordersModel } from '@/modules/orders/model'

import { createTestHttp } from '../../helpers/httpClient'
import { startMockServer, type MockServer } from '../../helpers/mockServer'

let mock: MockServer
let client: HttpClient
let api: TableApi<OrderRow>

beforeAll(async () => {
  mock = await startMockServer()
  client = createTestHttp(mock.baseURL)
  api = createTableApi<OrderRow>(
    client,
    '/orders',
    resolveConfig(defaultConfig, conditionListConfig),
    { method: 'POST', listPath: '/orders/search', placement: 'body' },
  )
})

afterAll(() => mock.dispose())

function sortedIds(rows: Array<{ id: number }>): number[] {
  return rows.map((row) => row.id).sort((a, b) => a - b)
}

describe('T-06 like 模糊匹配契约', () => {
  it('text 字段按 like 编译进 conditions，返回命中商户的精确 id 集合', async () => {
    const { filters } = normalizeSearch({ merchant: '星巴克' }, ordersModel.fields)
    expect(filters).toEqual([{ field: 'merchant', op: 'like', value: '星巴克' }])

    const { rows, total } = await api.list({
      filters,
      page: { index: 1, size: 200 },
    })

    expect(total).toBe(4)
    expect(sortedIds(rows)).toEqual([1, 9, 17, 25])
  })
})

describe('T-11 比较操作符契约', () => {
  it('conditions 的 gt / lt 组合只返回区间内记录', async () => {
    const from = 500
    const to = 800
    const all = (await api.list({ page: { index: 1, size: 200 } })).rows
    const expected = sortedIds(
      all.filter((row) => typeof row.amount === 'number' && row.amount > from && row.amount < to),
    )
    expect(expected.length).toBeGreaterThan(0)

    const { rows, total } = await api.list({
      filters: [
        { field: 'amount', op: 'gt', value: from },
        { field: 'amount', op: 'lt', value: to },
      ],
      page: { index: 1, size: 200 },
    })

    expect(total).toBe(expected.length)
    expect(sortedIds(rows)).toEqual(expected)
    for (const row of rows) {
      expect(Number(row.amount)).toBeGreaterThan(from)
      expect(Number(row.amount)).toBeLessThan(to)
    }
  })
})

describe('T-12 条件数组契约', () => {
  it('in 条件编译为 valueList，返回精确 id 集合', async () => {
    const { filters } = normalizeSearch({ status: ['pending', 'paid'] }, ordersModel.fields)
    expect(filters).toEqual([{ field: 'status', op: 'in', value: ['pending', 'paid'] }])

    const { rows, total } = await api.list({
      filters,
      page: { index: 1, size: 200 },
    })

    expect(total).toBe(12)
    expect(sortedIds(rows)).toEqual([1, 2, 6, 7, 11, 12, 16, 17, 21, 22, 26, 27])
  })

  it('conditions 非数组时返回 400 validation，不静默返回全表', async () => {
    await expect(
      client.request({
        method: 'POST',
        url: '/orders/search',
        body: { conditions: 'not-an-array' },
        silent: true,
      }),
    ).rejects.toMatchObject({ kind: 'validation', status: 400 })
  })

  it('未知操作符返回 400 validation，避免拼错后返回全表', async () => {
    await expect(
      client.request({
        method: 'POST',
        url: '/orders/search',
        body: { conditions: [{ name: 'amount', condition: 'unknown-op', value: 1 }] },
        silent: true,
      }),
    ).rejects.toMatchObject({ kind: 'validation', status: 400 })
  })
})

describe('T-13 集合搜索分页排序契约', () => {
  it('POST /orders/search 的 pageIndex / pageSize / sortTag / sortDir 跨页生效', async () => {
    const query = {
      page: { index: 1, size: 10 },
      sort: [{ field: 'id', order: 'desc' as const }],
    }
    const first = await api.list(query)
    const second = await api.list({
      ...query,
      page: { index: 2, size: 10 },
    })

    const ids = [...first.rows, ...second.rows].map((row) => row.id)
    const expected = Array.from({ length: 20 }, (_, i) => 30 - i)

    expect(first.total).toBe(30)
    expect(ids).toEqual(expected)
  })
})
