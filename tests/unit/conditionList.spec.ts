/**
 * 示例查询方言（条件数组）：只定制「过滤条件结构」，分页/排序仍走默认扁平编译。
 */
import { describe, expect, it } from 'vitest'

import { defaultConfig, resolveConfig } from '@/api/config'
import { compileFilters, compileListQuery } from '@/api/core/query'
import type { Filter } from '@/api/core/types'
import { conditionListConfig } from '@/api/presets/conditionList'

const config = resolveConfig(defaultConfig, conditionListConfig)

describe('conditionListFilters', () => {
  it('各操作符映射到 { name, condition, value | valueList }', () => {
    const filters: Filter[] = [
      { field: 'status', op: 'in', value: ['a', 'b'] },
      { field: 'createdAt', op: 'between', value: ['2026-01-01', '2026-01-31'] },
      { field: 'name', op: 'like', value: 'tom' },
      { field: 'role', op: 'eq', value: 'admin' },
      { field: 'age', op: 'gte', value: 18 },
    ]

    expect(compileFilters(filters, config)).toEqual({
      conditions: [
        { name: 'status', condition: 'in', valueList: ['a', 'b'] },
        { name: 'createdAt', condition: 'between', value: ['2026-01-01', '2026-01-31'] },
        { name: 'name', condition: 'like', value: 'tom' },
        { name: 'role', condition: 'eq', value: 'admin' },
        { name: 'age', condition: 'gte', value: 18 },
      ],
    })
  })

  it('空过滤产出空条件数组', () => {
    expect(compileFilters([], config)).toEqual({ conditions: [] })
  })

  it('ne / gt / lt / lte 映射为同名 condition', () => {
    const filters: Filter[] = [
      { field: 'status', op: 'ne', value: 'paid' },
      { field: 'amount', op: 'gt', value: 100 },
      { field: 'amount', op: 'lt', value: 200 },
      { field: 'amount', op: 'lte', value: 300 },
    ]

    expect(compileFilters(filters, config)).toEqual({
      conditions: [
        { name: 'status', condition: 'ne', value: 'paid' },
        { name: 'amount', condition: 'gt', value: 100 },
        { name: 'amount', condition: 'lt', value: 200 },
        { name: 'amount', condition: 'lte', value: 300 },
      ],
    })
  })

  it('分页 / 排序仍平铺在条件数组之外', () => {
    const params = compileListQuery(
      {
        filters: [{ field: 'role', op: 'eq', value: 'admin' }],
        page: { index: 2, size: 10 },
        sort: [{ field: 'id', order: 'desc' }],
      },
      config,
    )

    expect(params).toEqual({
      conditions: [{ name: 'role', condition: 'eq', value: 'admin' }],
      pageIndex: 2,
      pageSize: 10,
      sortTag: 'id',
      sortDir: 'desc',
    })
  })

  it('preset 只声明 filters 与 JSON body，不改请求方法/路径', () => {
    expect(typeof conditionListConfig.query?.filters).toBe('function')
    expect(conditionListConfig.body).toEqual({ type: 'json', empty: 'omit' })
    expect(conditionListConfig).not.toHaveProperty('baseURL')
  })
})
