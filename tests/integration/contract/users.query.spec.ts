/**
 * users 查询契约（T12）：T-01 / T-02 / T-03 / T-04 / T-11 / T-17。
 *
 * 全部请求走前端同一条链路（normalizeSearch → createTableApi → 真实 mock/routes.ts），
 * 不手写 handler、不读写仓库 mock/data（mockServer 已指向临时目录）。
 *
 * 编号缺口裁决（路线图 §4.5.2 未定义 T-05、T-06、T-11 ~ T-16）：
 * - T-05 关键字 keyword：本期不做 —— mock 路由未实现全文关键字语义，
 *   前端 keyword 编译已由 tests/unit/query.spec.ts 锁定。
 * - T-06 like 模糊：在 orders.search.spec.ts 补齐（orders 走条件数组）。
 * - T-11 比较操作符：users 走 field__op（本文件），orders 走条件数组（orders.search.spec.ts）。
 * - T-12 条件数组 in/eq：orders.search.spec.ts 补齐。
 * - T-13 集合搜索分页排序：orders.search.spec.ts 补齐。
 * - T-14 文件上传/下载：files.upload.spec.ts 补齐。
 * - T-15 远程选项接口：本期不做 —— 属 products 选项接口，T14/T15 组件用例覆盖 UI 消费路径。
 * - T-16 只读表保护：本期不做 —— 前端 logs 模型无写权限入口，无协议风险。
 *
 * T-17 的 204 分支属传输层行为（无实体语义），由 tests/unit/http.spec.ts 的
 * 「204 / 空 body」用例覆盖；本文件验证真实 mock 空结果回空页。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { defaultConfig } from '@/api/config'
import type { UserRow } from '@/modules/users/model'
import { usersModel } from '@/modules/users/model'
import { normalizeSearch } from '@/api/normalize'
import type { TableApi } from '@/api/table'
import { createTableApi } from '@/api/table'

import { createTestHttp } from '../../helpers/httpClient'
import { startMockServer, type MockServer } from '../../helpers/mockServer'

let mock: MockServer
let api: TableApi<UserRow>

beforeAll(async () => {
  mock = await startMockServer()
  api = createTableApi<UserRow>(createTestHttp(mock.baseURL), '/users', defaultConfig)
})

afterAll(() => mock.dispose())

/** id 升序，便于与种子推导出的精确集合比较 */
function sortedIds(rows: Array<{ id: number }>): number[] {
  return rows.map((row) => row.id).sort((a, b) => a - b)
}

/** 读出全表（mock 单页上限 200，users 种子里 26 行） */
async function listAll(): Promise<UserRow[]> {
  const { rows } = await api.list({ page: { index: 1, size: 200 } })
  return rows
}

describe('T-03 分页契约', () => {
  it('pageIndex / pageSize 只返回目标页，total 为过滤后总数', async () => {
    const { rows, total } = await api.list({ page: { index: 2, size: 5 } })

    expect(total).toBe(26)
    expect(rows.map((row) => row.id)).toEqual([6, 7, 8, 9, 10])
  })
})

describe('T-04 排序契约', () => {
  it('sortTag / sortDir 跨页保持全局顺序', async () => {
    const first = await api.list({
      page: { index: 1, size: 10 },
      sort: [{ field: 'id', order: 'desc' }],
    })
    const second = await api.list({
      page: { index: 2, size: 10 },
      sort: [{ field: 'id', order: 'desc' }],
    })

    const ids = [...first.rows, ...second.rows].map((row) => row.id)
    const expected = Array.from({ length: 20 }, (_, i) => 26 - i)

    expect(first.total).toBe(26)
    expect(ids).toEqual(expected)
  })
})

describe('T-01 多选标签契约', () => {
  it('tags=a&tags=b 按任意命中返回精确 id 集合', async () => {
    const { filters } = normalizeSearch({ tags: ['核心', '讲师'] }, usersModel.fields)
    expect(filters).toEqual([{ field: 'tags', op: 'in', value: ['核心', '讲师'] }])

    const { rows, total } = await api.list({
      filters,
      page: { index: 1, size: 200 },
    })

    expect(total).toBe(17)
    expect(sortedIds(rows)).toEqual([1, 3, 4, 6, 7, 9, 10, 12, 13, 15, 16, 18, 19, 21, 22, 24, 25])
  })
})

describe('T-02 区间契约', () => {
  it('日期区间只返回区间内记录', async () => {
    const from = '1995-02-01'
    const to = '1995-04-30'
    const { filters } = normalizeSearch({ birthDate: [from, to] }, usersModel.fields)
    expect(filters).toEqual([{ field: 'birthDate', op: 'between', value: [from, to] }])

    const all = await listAll()
    const expected = sortedIds(
      all.filter((row) => row.birthDate && row.birthDate >= from && row.birthDate <= to),
    )
    expect(expected.length).toBeGreaterThan(0)

    const { rows, total } = await api.list({
      filters,
      page: { index: 1, size: 200 },
    })

    expect(total).toBe(expected.length)
    expect(sortedIds(rows)).toEqual(expected)
    for (const row of rows) {
      expect(String(row.birthDate) >= from).toBe(true)
      expect(String(row.birthDate) <= to).toBe(true)
    }
  })

  it('数字区间只返回区间内记录（repeat 双值）', async () => {
    const from = 200
    const to = 500
    const all = await listAll()
    const expected = sortedIds(
      all.filter((row) => typeof row.score === 'number' && row.score >= from && row.score <= to),
    )
    expect(expected.length).toBeGreaterThan(0)

    const { rows, total } = await api.list({
      filters: [{ field: 'score', op: 'between', value: [from, to] }],
      page: { index: 1, size: 200 },
    })

    expect(total).toBe(expected.length)
    expect(sortedIds(rows)).toEqual(expected)
    for (const row of rows) {
      expect(Number(row.score)).toBeGreaterThanOrEqual(from)
      expect(Number(row.score)).toBeLessThanOrEqual(to)
    }
  })
})

describe('T-11 比较操作符契约', () => {
  it('field__gte / field__lt 落到前缀比较键，结果落在区间内', async () => {
    const from = 200
    const to = 500
    const all = await listAll()
    const expected = sortedIds(
      all.filter((row) => typeof row.score === 'number' && row.score >= from && row.score < to),
    )
    expect(expected.length).toBeGreaterThan(0)

    const { rows, total } = await api.list({
      filters: [
        { field: 'score', op: 'gte', value: from },
        { field: 'score', op: 'lt', value: to },
      ],
      page: { index: 1, size: 200 },
    })

    expect(total).toBe(expected.length)
    expect(sortedIds(rows)).toEqual(expected)
    for (const row of rows) {
      expect(Number(row.score)).toBeGreaterThanOrEqual(from)
      expect(Number(row.score)).toBeLessThan(to)
    }
  })
})

describe('T-17 空响应契约', () => {
  it('无命中时回空页且不报错', async () => {
    const { rows, total } = await api.list({
      filters: [{ field: 'username', op: 'eq', value: '__no_such_user__' }],
      page: { index: 1, size: 20 },
    })

    expect(total).toBe(0)
    expect(rows).toEqual([])
  })
})
