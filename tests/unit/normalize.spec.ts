/**
 * 提交 / 回填语义整理：纯逻辑用例（对应 docs/api-integration-design-v2 §8.2 T-09~T-14）。
 *
 * 覆盖 normalize.ts 的搜索归一、载荷归一、线格式双向转换。
 * 这里同时锁住几条易回归的边界：0 / false 是有效值、编辑态显式空值、日期不猜粒度。
 */
import { describe, expect, it } from 'vitest'

import {
  fromWire,
  fromWireRecord,
  normalizePayload,
  normalizeSearch,
  toWire,
} from '@/api/normalize'
import type { FieldDef } from '@/models/types'

/** 造一个最小 FieldDef，未声明的部分取默认 */
function field(partial: Partial<FieldDef> & Pick<FieldDef, 'prop' | 'kind'>): FieldDef {
  return { label: partial.prop, ...partial }
}

describe('normalizeSearch', () => {
  const fields = [
    field({ prop: 'name', kind: 'text' }),
    field({ prop: 'age', kind: 'number' }),
    field({ prop: 'status', kind: 'select' }),
    field({ prop: 'createdAt', kind: 'date' }),
  ]

  it('按 kind 推断操作符：text→like、number→eq、数组→in、两段日期→between', () => {
    const { filters } = normalizeSearch(
      {
        name: 'tom',
        age: '18',
        status: ['a', 'b'],
        createdAt: ['2026-01-01', '2026-01-31'],
      },
      fields,
    )

    expect(filters).toEqual([
      { field: 'name', op: 'like', value: 'tom' },
      { field: 'age', op: 'eq', value: 18 },
      { field: 'status', op: 'in', value: ['a', 'b'] },
      { field: 'createdAt', op: 'between', value: ['2026-01-01', '2026-01-31'] },
    ])
  })

  it('空值被跳过，不产生空过滤条件', () => {
    const { filters } = normalizeSearch({ name: '', age: null, status: [] }, fields)

    expect(filters).toEqual([])
  })

  it('纯空白字符串不作为查询条件', () => {
    const { filters } = normalizeSearch({ name: '   ' }, fields)

    expect(filters).toEqual([])
  })

  it('非法数字搜索条件被丢弃，不产出 null / NaN', () => {
    const { filters } = normalizeSearch({ age: 'abc' }, fields)

    expect(filters).toEqual([])
  })

  it('未知字段被丢弃，只保留 schema 声明字段', () => {
    const { filters } = normalizeSearch({ unknown: 'x', name: 'tom' }, fields)

    expect(filters).toEqual([{ field: 'name', op: 'like', value: 'tom' }])
  })

  it('undefined 与纯空白数组不产生过滤条件', () => {
    const { filters } = normalizeSearch({ name: undefined, status: ['', '   '] }, fields)

    expect(filters).toEqual([])
  })

  it('searchOptions.op 显式声明优先于 kind 推断', () => {
    const overridden = [field({ prop: 'age', kind: 'number', searchOptions: { op: 'gte' } })]
    const { filters } = normalizeSearch({ age: 18 }, overridden)

    expect(filters).toEqual([{ field: 'age', op: 'gte', value: 18 }])
  })

  it('between 的值形状不匹配时退回等价语义，避免静默丢条件', () => {
    const declared = [field({ prop: 'createdAt', kind: 'date', searchOptions: { op: 'between' } })]
    const { filters } = normalizeSearch({ createdAt: '2026-01-01' }, declared)

    expect(filters).toEqual([{ field: 'createdAt', op: 'eq', value: '2026-01-01' }])
  })
})

describe('normalizePayload', () => {
  const fields = [
    field({ prop: 'name', kind: 'text' }),
    field({ prop: 'qty', kind: 'number' }),
    field({ prop: 'active', kind: 'boolean' }),
    field({ prop: 'tags', kind: 'tag' }),
  ]

  it('create 省略空值，但保留 0 / false 这类有效值', () => {
    expect(
      normalizePayload({ name: '', qty: null, active: false, tags: [] }, fields, {
        mode: 'create',
      }),
    ).toEqual({ active: false })

    expect(normalizePayload({ qty: 0 }, fields, { mode: 'create' })).toEqual({ qty: 0 })
  })

  it('edit 显式提交空值，避免 merge 型更新留下旧值', () => {
    expect(
      normalizePayload({ name: '', qty: null, active: null, tags: [] }, fields, {
        mode: 'edit',
      }),
    ).toEqual({ name: '', qty: null, active: false, tags: [] })
  })

  it('空值策略可覆盖为 null / empty-string（此时缺省字段也显式补齐）', () => {
    expect(normalizePayload({ name: '' }, fields, { mode: 'create', empty: 'null' })).toEqual({
      name: null,
      qty: null,
      active: null,
      tags: null,
    })

    expect(
      normalizePayload({ qty: null }, fields, { mode: 'create', empty: 'empty-string' }),
    ).toEqual({ name: '', qty: '', active: '', tags: '' })
  })

  it('有效值统一过 toWire（数字字符串转 number）', () => {
    expect(normalizePayload({ qty: '12' }, fields, { mode: 'edit' })).toEqual({
      name: '',
      qty: 12,
      active: false,
      tags: [],
    })
  })

  it('纯空白字符串：create 省略、edit 提交空串', () => {
    expect(normalizePayload({ name: '   ' }, fields, { mode: 'create' })).toEqual({})
    expect(normalizePayload({ name: '   ' }, fields, { mode: 'edit' })).toEqual({
      name: '',
      qty: null,
      active: false,
      tags: [],
    })
  })
})

describe('toWire / fromWire', () => {
  it('数字字符串转 number、布尔字符串转 boolean、文本原样', () => {
    expect(toWire(field({ prop: 'qty', kind: 'number' }), '42')).toBe(42)
    expect(toWire(field({ prop: 'qty', kind: 'number' }), '  ')).toBe('  ')
    expect(toWire(field({ prop: 'active', kind: 'boolean' }), 'true')).toBe(true)
    expect(toWire(field({ prop: 'active', kind: 'boolean' }), 'false')).toBe(false)
    expect(toWire(field({ prop: 'name', kind: 'text' }), 'tom')).toBe('tom')
  })

  it('日期未声明 wireFormat 时字符串原样下发，Date 走配置格式', () => {
    const dateField = field({ prop: 'd', kind: 'date' })

    expect(toWire(dateField, '2026-01-02')).toBe('2026-01-02')
    expect(toWire(dateField, new Date(2026, 0, 2))).toBe('2026-01-02')
  })

  it('声明 wireFormat 时按控件格式解析后转线格式，回填方向对称', () => {
    const dateField = field({ prop: 'd', kind: 'date', wireFormat: 'YYYY/MM/DD' })

    expect(toWire(dateField, '2026-01-02')).toBe('2026/01/02')
    expect(fromWire(dateField, '2026/01/02')).toBe('2026-01-02')
  })

  it('formOptions.props.valueFormat 可覆盖控件格式', () => {
    const dateField = field({
      prop: 'd',
      kind: 'date',
      wireFormat: 'YYYY-MM-DD',
      formOptions: { props: { valueFormat: 'YYYY/MM/DD' } },
    })

    expect(toWire(dateField, '2026/01/02')).toBe('2026-01-02')
    expect(fromWire(dateField, '2026-01-02')).toBe('2026/01/02')
  })

  it('无法解析的字符串原样返回，不静默改成错误时间', () => {
    expect(toWire(field({ prop: 'd', kind: 'date', wireFormat: 'YYYY/MM/DD' }), 'not-a-date')).toBe(
      'not-a-date',
    )
  })

  it('非日期字段回填原样，不做隐式转换', () => {
    expect(fromWire(field({ prop: 'qty', kind: 'number' }), '12')).toBe('12')
  })

  it('非法数字返回 null，0 / false 仍保留', () => {
    const qty = field({ prop: 'qty', kind: 'number' })

    expect(toWire(qty, 'abc')).toBeNull()
    expect(toWire(qty, '1.2.3')).toBeNull()
    expect(toWire(qty, 0)).toBe(0)
    expect(toWire(field({ prop: 'active', kind: 'boolean' }), false)).toBe(false)
  })

  it('fromWireRecord 只转换已知字段，保留未知字段', () => {
    const record = { d: '2026-01-02', extra: 1 }
    const fields = [
      field({
        prop: 'd',
        kind: 'date',
        wireFormat: 'YYYY-MM-DD',
        formOptions: { props: { valueFormat: 'YYYY/MM/DD' } },
      }),
    ]

    expect(fromWireRecord(record, fields)).toEqual({ d: '2026/01/02', extra: 1 })
  })
})
