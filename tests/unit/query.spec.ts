/**
 * 查询协议编译：纯逻辑用例（对应 docs/api-integration-design-v2 §8.2 T-01~T-08）。
 *
 * 覆盖 core/query.ts 的全部导出——这是「表格状态 → 后端方言」的唯一转换点，
 * 任何分页/排序/过滤/编码回归都会先在 api 层炸，锁住这里就能挡住大部分契约漂移。
 */
import { describe, expect, it } from 'vitest'

import { defaultConfig, resolveConfig } from '@/api/config'
import {
  compileFilters,
  compileListQuery,
  compilePagination,
  compileRequest,
  compileSort,
  encodeQuery,
  encodeScalar,
  isBlank,
} from '@/api/core/query'
import type { ApiConfig, ListQuery } from '@/api/core/types'

/** 基于默认配置派生一份只改 query 段的配置，避免每处重复拼全量字段 */
function configWith(query: Partial<ApiConfig['query']>): ApiConfig {
  return resolveConfig(defaultConfig, { query })
}

describe('isBlank', () => {
  it('把 undefined / null / 空串视为空，但不把 0 和 false 当空', () => {
    expect(isBlank(undefined)).toBe(true)
    expect(isBlank(null)).toBe(true)
    expect(isBlank('')).toBe(true)
    expect(isBlank(0)).toBe(false)
    expect(isBlank(false)).toBe(false)
  })

  it('数组：全空才算空，含有效值（含 0）就不算空', () => {
    expect(isBlank([])).toBe(true)
    expect(isBlank(['', null, undefined])).toBe(true)
    expect(isBlank([0])).toBe(false)
    expect(isBlank(['a'])).toBe(false)
  })

  it('字符串按 trim 判空：纯空白视为空，但不改写原值', () => {
    expect(isBlank('   ')).toBe(true)
    expect(isBlank('\t\n')).toBe(true)
    expect(isBlank(' a ')).toBe(false)
    expect(isBlank(['', '   '])).toBe(true)
    expect(isBlank(['a', '   '])).toBe(false)
  })
})

describe('encodeScalar', () => {
  it('布尔按配置输出 true/false 或 1/0，其余走 String', () => {
    expect(encodeScalar(true, defaultConfig)).toBe('true')
    expect(encodeScalar(false, defaultConfig)).toBe('false')
    expect(encodeScalar(true, configWith({ boolean: '1-0' }))).toBe('1')
    expect(encodeScalar(false, configWith({ boolean: '1-0' }))).toBe('0')
    expect(encodeScalar(42, defaultConfig)).toBe('42')
    expect(encodeScalar('x', defaultConfig)).toBe('x')
  })
})

describe('compilePagination', () => {
  const page = { index: 3, size: 20 }

  it('pageIndex 1 基、page 0 基、offset+limit 三种方言', () => {
    expect(compilePagination('pageIndex', page)).toEqual({ pageIndex: 3, pageSize: 20 })
    expect(compilePagination('page', page)).toEqual({ page: 2, size: 20 })
    expect(compilePagination('offset', page)).toEqual({ offset: 40, limit: 20 })
  })

  it('函数模式完全交给后端专属实现', () => {
    expect(compilePagination((p) => ({ start: (p.index - 1) * p.size }), page)).toEqual({
      start: 40,
    })
  })
})

describe('compileSort', () => {
  const sort = [
    { field: 'createdAt', order: 'desc' as const },
    { field: 'id', order: 'asc' as const },
  ]

  it('空排序不产生任何参数', () => {
    expect(compileSort('sortTag', [])).toEqual({})
    expect(compileSort('ordering', [])).toEqual({})
  })

  it('sortTag 只取首个（单列排序语义）', () => {
    expect(compileSort('sortTag', sort)).toEqual({ sortTag: 'createdAt', sortDir: 'desc' })
  })

  it('sort 用 field,order 数组，ordering 用 -field 前缀', () => {
    expect(compileSort('sort', sort)).toEqual({ sort: ['createdAt,desc', 'id,asc'] })
    expect(compileSort('ordering', sort)).toEqual({ ordering: ['-createdAt', 'id'] })
  })

  it('函数模式交出自定义键名', () => {
    expect(compileSort((s) => ({ orderBy: s[0].field }), sort)).toEqual({ orderBy: 'createdAt' })
  })
})

describe('compileFilters', () => {
  const flat = configWith({ filters: 'flat' })

  it('eq / like / in 走同名字段，in 保留数组给编码层', () => {
    expect(compileFilters([{ field: 'name', op: 'like', value: 'tom' }], flat)).toEqual({
      name: 'tom',
    })
    expect(compileFilters([{ field: 'status', op: 'in', value: ['a', 'b'] }], flat)).toEqual({
      status: ['a', 'b'],
    })
  })

  it('between 在 range=repeat 下保留区间数组', () => {
    expect(
      compileFilters(
        [{ field: 'createdAt', op: 'between', value: ['2026-01-01', '2026-01-31'] }],
        flat,
      ),
    ).toEqual({ createdAt: ['2026-01-01', '2026-01-31'] })
  })

  it('between 在函数模式下降级为后端专属键名', () => {
    const ranged = configWith({
      range: (field, [from, to]) => ({ [`${field}From`]: from, [`${field}To`]: to }),
    })
    expect(
      compileFilters(
        [{ field: 'createdAt', op: 'between', value: ['2026-01-01', '2026-01-31'] }],
        ranged,
      ),
    ).toEqual({ createdAtFrom: '2026-01-01', createdAtTo: '2026-01-31' })
  })

  it('比较操作符在 suffix 下生成 field__op', () => {
    expect(compileFilters([{ field: 'age', op: 'gte', value: 18 }], flat)).toEqual({
      age__gte: 18,
    })
  })

  it('比较操作符在函数模式下降级为后端专属键名', () => {
    const compared = configWith({
      compare: (field, op, value) => ({ [`${field}_${op}`]: value }),
    })
    expect(compileFilters([{ field: 'age', op: 'gte', value: 18 }], compared)).toEqual({
      age_gte: 18,
    })
  })

  it('filters 为函数时整体交出自定义结构', () => {
    const custom = configWith({
      filters: (filters) => ({ conditions: filters.map((filter) => filter.field) }),
    })
    expect(compileFilters([{ field: 'status', op: 'eq', value: 'active' }], custom)).toEqual({
      conditions: ['status'],
    })
  })
})

describe('compileListQuery', () => {
  it('关键字 + 过滤 + 分页 + 排序合并成扁平参数', () => {
    const query: ListQuery = {
      keyword: 'tom',
      filters: [{ field: 'status', op: 'eq', value: 'active' }],
      page: { index: 2, size: 10 },
      sort: [{ field: 'id', order: 'asc' }],
    }

    expect(compileListQuery(query, defaultConfig)).toEqual({
      keyword: 'tom',
      status: 'active',
      pageIndex: 2,
      pageSize: 10,
      sortTag: 'id',
      sortDir: 'asc',
    })
  })

  it('关键字参数名可配置（q / search）', () => {
    expect(compileListQuery({ keyword: 'x' }, configWith({ keyword: 'q' }))).toEqual({ q: 'x' })
  })
})

describe('compileRequest', () => {
  it('未配置 compile 时只产出 params（无 body）', () => {
    expect(compileRequest({ page: { index: 1, size: 10 } }, defaultConfig)).toEqual({
      params: { pageIndex: 1, pageSize: 10 },
    })
  })

  it('配置 compile 后完全接管，params 与 body 都按返回值输出', () => {
    const custom = configWith({
      compile: () => ({ params: { pageIndex: 9 }, body: { q: 'x' } }),
    })

    expect(compileRequest({ page: { index: 1, size: 10 } }, custom)).toEqual({
      params: { pageIndex: 9 },
      body: { q: 'x' },
    })
  })
})

describe('encodeQuery', () => {
  const repeat = configWith({ arrayFormat: 'repeat' })

  it('空值不发（undefined / null / 空串）', () => {
    expect(encodeQuery({ a: undefined, b: null, c: '', d: 1 }, repeat).toString()).toBe('d=1')
  })

  it('repeat 展开重复键，并过滤数组内空值', () => {
    expect(encodeQuery({ tags: ['a', 'b'] }, repeat).getAll('tags')).toEqual(['a', 'b'])
    expect(encodeQuery({ tags: ['a', '', null] }, repeat).getAll('tags')).toEqual(['a'])
  })

  it('comma 拼接、bracket 用 key[]', () => {
    expect(
      encodeQuery({ tags: ['a', 'b'] }, configWith({ arrayFormat: 'comma' })).get('tags'),
    ).toBe('a,b')
    expect(
      encodeQuery({ tags: ['a', 'b'] }, configWith({ arrayFormat: 'bracket' })).getAll('tags[]'),
    ).toEqual(['a', 'b'])
  })

  it('布尔按配置编码（true-false / 1-0）', () => {
    expect(encodeQuery({ active: false }, repeat).get('active')).toBe('false')
    expect(encodeQuery({ active: false }, configWith({ boolean: '1-0' })).get('active')).toBe('0')
  })

  it('数字转字符串、嵌套对象保留 JSON 兜底', () => {
    const search = encodeQuery({ n: 42, meta: { a: 1 } }, repeat)
    expect(search.get('n')).toBe('42')
    expect(search.get('meta')).toBe('{"a":1}')
  })

  it('纯空白字符串与数组内空白项不参与编码', () => {
    expect(encodeQuery({ a: '   ', b: 'x' }, repeat).toString()).toBe('b=x')
    expect(encodeQuery({ tags: ['a', '   '] }, repeat).getAll('tags')).toEqual(['a'])
    expect(encodeQuery({ tags: ['   '] }, configWith({ arrayFormat: 'comma' })).has('tags')).toBe(
      false,
    )
  })
})
