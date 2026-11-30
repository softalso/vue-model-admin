// @vitest-environment jsdom
/**
 * 表格数据流组合式函数：分页/搜索/重置/排序、回包探测、latest-wins、错误处理。
 * 需要 jsdom：useCrudTable 引入 ApiError，间接加载 locales。
 */
import { describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/core/errors'
import type { SortInput } from '@/api/core/types'
import { createListQueryParams, useCrudTable } from '@/composables/useCrudTable'
import type { FieldDef } from '@/models/types'

describe('useCrudTable 默认契约', () => {
  it('默认入参是 { ...查询条件, page: { pageIndex, pageSize } }，并回填 data/limit', async () => {
    const request = vi.fn(async () => ({ data: [{ id: 1 }], limit: 1 }))
    const table = useCrudTable<{ id: number }>({ request })

    await table.load()

    expect(request).toHaveBeenCalledWith({ page: { pageIndex: 1, pageSize: 20 } })
    expect(table.dataSource.value).toEqual([{ id: 1 }])
    expect(table.total.value).toBe(1)
    expect(table.loading.value).toBe(false)
  })

  it('pageSize / pageSizeOptions 可配置，buildParams 暴露当前参数', () => {
    const table = useCrudTable({
      request: vi.fn(async () => ({})),
      pageSize: 50,
      pageSizeOptions: [50, 100],
    })

    expect(table.pageSize.value).toBe(50)
    expect(table.pageSizeOptions.value).toEqual([50, 100])
    expect(table.buildParams()).toEqual({ page: { pageIndex: 1, pageSize: 50 } })
  })

  it('搜索记录条件并把页码重置到 1', async () => {
    const request = vi.fn(async () => ({ data: [], limit: 0 }))
    const table = useCrudTable({ request })
    table.pageIndex.value = 3

    await table.search({ name: 'tom' })

    expect(request).toHaveBeenLastCalledWith({
      name: 'tom',
      page: { pageIndex: 1, pageSize: 20 },
    })
    expect(table.lastQuery.value).toEqual({ name: 'tom' })
  })

  it('翻页与每页条数变化', async () => {
    const request = vi.fn(async () => ({ data: [], limit: 0 }))
    const table = useCrudTable({ request })

    await table.onPageChange(4)
    expect(request).toHaveBeenLastCalledWith({ page: { pageIndex: 4, pageSize: 20 } })

    await table.onPageSizeChange(50)
    expect(table.pageSize.value).toBe(50)
    expect(request).toHaveBeenLastCalledWith({ page: { pageIndex: 1, pageSize: 50 } })
  })

  it('排序通过 buildParams 第 4 参带入并重置页码', async () => {
    const buildParams = vi.fn(
      (
        query: Record<string, unknown>,
        pageIndex: number,
        pageSize: number,
        sort: SortInput[],
      ): unknown => ({ query, pageIndex, pageSize, sort }),
    )
    const request = vi.fn(async () => ({}))
    const table = useCrudTable<unknown, unknown>({ request, buildParams })
    const sort: SortInput[] = [{ field: 'id', order: 'asc' }]

    await table.onSortChange(sort)

    expect(buildParams).toHaveBeenLastCalledWith({}, 1, 20, sort)
  })

  it('重置清空条件与勾选、页码回 1', async () => {
    const request = vi.fn(async () => ({ data: [], limit: 0 }))
    const table = useCrudTable({ request })
    table.selectedRowKeys.value = ['1']
    await table.search({ name: 'x' })

    await table.reset()

    expect(table.lastQuery.value).toEqual({})
    expect(table.selectedRowKeys.value).toEqual([])
    expect(request).toHaveBeenLastCalledWith({ page: { pageIndex: 1, pageSize: 20 } })
  })

  it('reset 清空条件与勾选，但保留排序（与 pageSize 行为一致）', async () => {
    const buildParams = vi.fn(
      (query: Record<string, unknown>, pageIndex: number, pageSize: number, sort: SortInput[]) => ({
        query,
        pageIndex,
        pageSize,
        sort,
      }),
    )
    const request = vi.fn(async () => ({}))
    const table = useCrudTable<unknown, unknown>({ request, buildParams })
    const sort: SortInput[] = [{ field: 'id', order: 'asc' }]

    await table.onSortChange(sort)
    table.selectedRowKeys.value = ['1']
    await table.search({ name: 'x' })
    await table.reset()

    expect(table.selectedRowKeys.value).toEqual([])
    expect(buildParams).toHaveBeenLastCalledWith({}, 1, 20, sort)
  })

  // CQ-08（search 部分）：换查询条件后上一批勾选已不属于当前视图，必须清空。
  it('search 切换条件后清空勾选', async () => {
    const request = vi.fn(async () => ({ data: [], limit: 0 }))
    const table = useCrudTable({ request })
    table.selectedRowKeys.value = ['1']

    await table.search({ name: 'x' })

    expect(table.selectedRowKeys.value).toEqual([])
  })

  it('search 后 hasSelection 为 false、selectionCount 为 0', async () => {
    const request = vi.fn(async () => ({ data: [], limit: 0 }))
    const table = useCrudTable({ request })
    table.selectedRowKeys.value = ['1', '2']
    expect(table.hasSelection.value).toBe(true)

    await table.search({ name: 'x' })

    expect(table.hasSelection.value).toBe(false)
    expect(table.selectionCount.value).toBe(0)
  })
})

describe('回包解析', () => {
  it.each([
    ['res 本身是数组', [{ id: 1 }], [{ id: 1 }], 1],
    ['data + limit', { data: [{ id: 2 }], limit: 10 }, [{ id: 2 }], 10],
    ['rows + total', { rows: [{ id: 3 }], total: 3 }, [{ id: 3 }], 3],
    ['list + count', { list: [{ id: 4 }], count: 7 }, [{ id: 4 }], 7],
    ['无命中回退空', { foo: 1 }, [], 0],
  ])('默认白名单：%s', async (_name, response, rows, total) => {
    const table = useCrudTable<{ id: number }>({ request: vi.fn(async () => response) })

    await table.load()

    expect(table.dataSource.value).toEqual(rows)
    expect(table.total.value).toBe(total)
  })

  it('自定义 parseResponse 覆盖默认探测', async () => {
    const table = useCrudTable<{ id: number }>({
      request: vi.fn(async () => ({ items: [{ id: 1 }], totalCount: 9 })),
      parseResponse: (res) => {
        const body = res as { items: Array<{ id: number }>; totalCount: number }
        return { data: body.items, limit: body.totalCount }
      },
    })

    await table.load()

    expect(table.dataSource.value).toEqual([{ id: 1 }])
    expect(table.total.value).toBe(9)
  })
})

describe('latest-wins 与错误处理', () => {
  it('后发请求先返回时，先发请求的迟到结果被丢弃', async () => {
    const resolvers: Array<(value: unknown) => void> = []
    const request = vi.fn(
      () =>
        new Promise<unknown>((resolve) => {
          resolvers.push(resolve)
        }),
    )
    const table = useCrudTable<{ id: number }>({ request })

    const first = table.load()
    const second = table.refresh()
    resolvers[1]({ data: [{ id: 2 }], limit: 1 })
    await second
    resolvers[0]({ data: [{ id: 1 }], limit: 1 })
    await first

    expect(table.dataSource.value).toEqual([{ id: 2 }])
    expect(table.total.value).toBe(1)
    expect(table.loading.value).toBe(false)
  })

  it('ApiError 被静默吞掉，非 ApiError 继续抛出', async () => {
    const swallowed = useCrudTable({
      request: vi.fn(async () => {
        throw new ApiError({ kind: 'network', message: 'x' })
      }),
    })
    await expect(swallowed.load()).resolves.toBeUndefined()
    expect(swallowed.loading.value).toBe(false)

    const boom = new Error('boom')
    const broken = useCrudTable({
      request: vi.fn(async () => {
        throw boom
      }),
    })
    await expect(broken.load()).rejects.toBe(boom)
  })

  it('勾选状态与派生值', () => {
    const table = useCrudTable({ request: vi.fn(async () => ({})) })

    expect(table.hasSelection.value).toBe(false)
    table.selectedRowKeys.value = ['1', '2']
    expect(table.hasSelection.value).toBe(true)
    expect(table.selectionCount.value).toBe(2)
    table.clearSelection()
    expect(table.selectedRowKeys.value).toEqual([])
  })
})

describe('createListQueryParams', () => {
  const fields: FieldDef[] = [{ prop: 'name', label: 'name', kind: 'text' }]

  it('搜索值归一为 filters，并附上分页与排序', () => {
    const build = createListQueryParams(fields)

    expect(build({ name: 'tom' }, 2, 10, [{ field: 'id', order: 'asc' }])).toEqual({
      filters: [{ field: 'name', op: 'like', value: 'tom' }],
      page: { index: 2, size: 10 },
      sort: [{ field: 'id', order: 'asc' }],
    })
  })

  it('无排序时不产生 sort 键', () => {
    const build = createListQueryParams(fields)

    expect(build({}, 1, 20, [])).toEqual({
      filters: [],
      page: { index: 1, size: 20 },
    })
  })
})
