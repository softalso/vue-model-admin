/**
 * 字段派生逻辑：可搜索判定、列定义、搜索控件契约、状态色。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { columnWidth, isSearchable, statusColor, toColumns, toSearchFields } from '@/models/fields'
import { optionStore } from '@/models/options'
import { DATETIME_VALUE_FORMAT } from '@/models/types'
import type { FieldDef, FieldKind } from '@/models/types'

beforeEach(() => {
  // 选项缓存是模块级单例，跨用例/重跑必须清理，避免 fetcher 命中缓存而不被调用
  optionStore.clear()
})

/** 造一个最小 FieldDef，label 默认取 prop */
function field(partial: Partial<FieldDef> & Pick<FieldDef, 'prop' | 'kind'>): FieldDef {
  return { label: partial.prop, ...partial }
}

describe('isSearchable', () => {
  it('默认参与搜索，显式 false 关闭', () => {
    expect(isSearchable(field({ prop: 'name', kind: 'text' }))).toBe(true)
    expect(isSearchable(field({ prop: 'name', kind: 'text', searchable: false }))).toBe(false)
  })

  it('avatar / image / json / file 恒不参与搜索，即使声明 searchable:true', () => {
    const kinds: FieldKind[] = ['avatar', 'image', 'json', 'file']

    for (const kind of kinds) {
      expect(isSearchable(field({ prop: kind, kind, searchable: true }))).toBe(false)
    }
  })
})

describe('columnWidth', () => {
  it('按 kind 给默认宽度，未知 kind 回退 120', () => {
    expect(columnWidth(field({ prop: 'desc', kind: 'longtext' }))).toBe(220)
    expect(columnWidth(field({ prop: 'amount', kind: 'money' }))).toBe(110)
    expect(columnWidth(field({ prop: 'flag', kind: 'boolean' }))).toBe(90)
    expect(columnWidth(field({ prop: 'name', kind: 'text' }))).toBe(120)
  })

  it('字段 width 优先于 kind 默认', () => {
    expect(columnWidth(field({ prop: 'name', kind: 'text', width: 200 }))).toBe(200)
  })
})

describe('toColumns', () => {
  it('结构：title/dataIndex/key/width/ellipsis/align 按 kind 派生', () => {
    const columns = toColumns([
      field({ prop: 'name', kind: 'text' }),
      field({ prop: 'amount', kind: 'money' }),
      field({ prop: 'qty', kind: 'number' }),
      field({ prop: 'desc', kind: 'longtext' }),
    ]) as Array<Record<string, unknown>>

    expect(columns[0]).toMatchObject({
      title: 'name',
      dataIndex: 'name',
      key: 'name',
      width: 120,
      ellipsis: true,
      align: 'left',
    })
    expect(columns[1]).toMatchObject({ width: 110, ellipsis: false, align: 'right' })
    expect(columns[2]).toMatchObject({ width: 100, ellipsis: false, align: 'right' })
    expect(columns[3]).toMatchObject({ width: 220, ellipsis: true, align: 'left' })
  })

  it('columnProps 全量透传，且可覆盖 kind 默认', () => {
    const [column] = toColumns([
      field({ prop: 'name', kind: 'text', columnProps: { fixed: 'left', width: 300 } }),
    ]) as Array<Record<string, unknown>>

    expect(column).toMatchObject({ fixed: 'left', width: 300, ellipsis: true })
  })

  it('hidden 字段仍进列定义（折叠由页面 hiddenKeys 接管），特殊 kind 宽度与对齐正确', () => {
    const columns = toColumns([
      field({ prop: 'score', kind: 'number', hidden: true }),
      field({ prop: 'tags', kind: 'tag' }),
      field({ prop: 'avatar', kind: 'avatar' }),
      field({ prop: 'meta', kind: 'json' }),
    ]) as Array<Record<string, unknown>>

    expect(columns[0]).toMatchObject({ key: 'score', align: 'right', width: 100 })
    expect(columns[1]).toMatchObject({ key: 'tags', align: 'left', width: 170 })
    expect(columns[2]).toMatchObject({ key: 'avatar', align: 'left', width: 64, ellipsis: false })
    expect(columns[3]).toMatchObject({ key: 'meta', align: 'left', width: 220, ellipsis: true })
  })
})

describe('toSearchFields', () => {
  it('text 默认 input：placeholder 取 label，props 默认 allowClear', () => {
    const [searchField] = toSearchFields([field({ prop: 'name', kind: 'text' })])

    expect(searchField).toMatchObject({
      field: 'name',
      label: 'name',
      type: 'input',
      placeholder: 'name',
      props: { allowClear: true },
    })
  })

  it('select / status 用 select 并带字段 options', () => {
    const options = [{ label: '启用', value: 'active' }]
    const [searchField] = toSearchFields([field({ prop: 'status', kind: 'select', options })])

    expect(searchField).toMatchObject({ type: 'select', options })
  })

  it('tag 用多选 select', () => {
    const options = [{ label: 'A', value: 'a' }]
    const [searchField] = toSearchFields([field({ prop: 'tags', kind: 'tag', options })])

    expect(searchField).toMatchObject({ type: 'select', options })
    expect(searchField.props).toEqual({ allowClear: true, mode: 'multiple' })
  })

  it('boolean 用「是 / 否」选项', () => {
    const [searchField] = toSearchFields([field({ prop: 'active', kind: 'boolean' })])

    expect(searchField.type).toBe('select')
    expect(searchField.options).toEqual([
      { label: '是', value: 'true' },
      { label: '否', value: 'false' },
    ])
  })

  it('date 用 date-range；datetime 追加 showTime 与 valueFormat', () => {
    const [dateField] = toSearchFields([field({ prop: 'd', kind: 'date' })])
    const [datetimeField] = toSearchFields([field({ prop: 'dt', kind: 'datetime' })])

    expect(dateField).toMatchObject({ type: 'date-range', props: { allowClear: true } })
    expect(datetimeField).toMatchObject({
      type: 'date-range',
      props: {
        allowClear: true,
        showTime: true,
        valueFormat: DATETIME_VALUE_FORMAT,
      },
    })
  })

  it('number / money / percent 用 input + 数值键盘提示', () => {
    for (const kind of ['number', 'money', 'percent'] as const) {
      const [searchField] = toSearchFields([field({ prop: 'qty', kind })])

      expect(searchField).toMatchObject({
        type: 'input',
        props: { allowClear: true, placeholder: 'qty', inputMode: 'numeric' },
      })
    }
  })

  it('searchOptions 可覆盖 type / props / span / op', () => {
    const [searchField] = toSearchFields([
      field({
        prop: 'name',
        kind: 'text',
        searchOptions: {
          type: 'tree-select',
          span: 12,
          op: 'like',
          props: { allowClear: false, showSearch: true },
        },
      }),
    ])

    expect(searchField).toMatchObject({
      type: 'tree-select',
      span: 12,
      op: 'like',
      props: { allowClear: false, showSearch: true },
    })
  })

  it('不可搜索字段不产出搜索项', () => {
    const kinds: FieldKind[] = ['avatar', 'image', 'json', 'file']
    const fields = [
      ...kinds.map((kind) => field({ prop: kind, kind })),
      field({ prop: 'hidden', kind: 'text', searchable: false }),
    ]

    expect(toSearchFields(fields)).toEqual([])
  })

  it('optionsRequest 注入共享 request，同一 key 只拉一次', async () => {
    const fetcher = vi.fn(async () => [{ label: 'A', value: 1 }])
    const target = field({
      prop: 'category',
      kind: 'select',
      optionsRequest: { key: 'test-category-shared', fetcher },
    })
    const [searchField] = toSearchFields([target])

    await expect(searchField.request?.()).resolves.toEqual([{ label: 'A', value: 1 }])
    await searchField.request?.()

    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('searchOptions.request 显式声明时优先，不注入统一源', () => {
    const explicit = vi.fn(async () => [])
    const fetcher = vi.fn(async () => [])
    const [searchField] = toSearchFields([
      field({
        prop: 'category',
        kind: 'select',
        optionsRequest: { key: 'test-category-explicit', fetcher },
        searchOptions: { request: explicit },
      }),
    ])

    expect(searchField.request).toBe(explicit)
  })
})

describe('statusColor', () => {
  it('正向 / 进行中 / 失败 / 未知分别映射颜色', () => {
    expect(statusColor('success')).toBe('green')
    expect(statusColor('active')).toBe('green')
    expect(statusColor(true)).toBe('green')
    expect(statusColor('pending')).toBe('orange')
    expect(statusColor('待审核中')).toBe('orange')
    expect(statusColor('order-failed')).toBe('red')
    expect(statusColor('已取消')).toBe('red')
    expect(statusColor('unknown')).toBe('blue')
    expect(statusColor(42)).toBe('blue')
    expect(statusColor(false)).toBe('blue')
    expect(statusColor(0)).toBe('blue')
  })
})
