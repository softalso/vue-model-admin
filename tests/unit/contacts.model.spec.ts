/**
 * contacts 模块模型用例（T21）。
 *
 * 重点：头像 / 枚举等级 / 布尔合作状态 / 跟进时间的字段派生，以及批删与拖拽排序声明。
 * 页面链路见 tests/integration/contacts.list-flow.spec.ts。
 */
import { describe, expect, it } from 'vitest'

import { normalizePayload, normalizeSearch } from '@/api/normalize'
import { toColumns, toSearchFields } from '@/models/fields'
import type { FieldDef } from '@/models/types'
import { contactsFields, contactsModel } from '@/modules/contacts/model'

/** 按 prop 取字段声明 */
function fieldOf(prop: string): FieldDef {
  const field = contactsModel.fields.find((item) => item.prop === prop)
  if (!field) throw new Error(`contacts 模型缺少字段：${prop}`)
  return field
}

/** 按 key 取列定义 */
function columnOf(key: string): Record<string, unknown> {
  const columns = toColumns(contactsModel.fields) as Array<Record<string, unknown>>
  const column = columns.find((item) => item.key === key)
  if (!column) throw new Error(`contacts 列缺少字段：${key}`)
  return column
}

/** 按 field 取搜索项 */
function searchOf(field: string) {
  return toSearchFields(contactsModel.fields).find((item) => item.field === field)
}

describe('contacts 模型声明', () => {
  it('模型元信息：增删改批删权限、手柄拖拽排序', () => {
    expect(contactsModel).toMatchObject({
      key: 'contacts',
      rowKey: 'id',
      permissions: ['add', 'edit', 'delete', 'batchDelete'],
      sortable: { mode: 'handle' },
    })
  })

  it('字段顺序以 id 开头，姓名紧随其后', () => {
    expect(contactsFields.map((field) => field.prop).slice(0, 2)).toEqual(['id', 'name'])
  })

  it('姓名、公司与电话为必填，主键不可编辑且不参与搜索', () => {
    expect(fieldOf('name').required).toBe(true)
    expect(fieldOf('company').required).toBe(true)
    expect(fieldOf('phone').required).toBe(true)
    expect(fieldOf('id')).toMatchObject({ editable: false, searchable: false })
  })

  it('表格折叠字段与 schema hidden 一致', () => {
    const hidden = contactsModel.fields.filter((field) => field.hidden).map((field) => field.prop)

    expect(hidden).toEqual(['avatar', 'visitCount', 'lastContactAt', 'note', 'createdAt'])
  })

  it('性别 / 区域 / 客户等级 / 状态枚举完整', () => {
    expect(fieldOf('gender').options?.map((option) => option.value)).toEqual([
      'male',
      'female',
      'unknown',
    ])
    expect(fieldOf('region').options?.map((option) => option.value)).toEqual([
      '华东',
      '华南',
      '华北',
      '西南',
      '西北',
    ])
    expect(fieldOf('level').options).toEqual([
      { label: '普通', value: 'common' },
      { label: '重点', value: 'important', color: 'orange' },
      { label: '核心', value: 'core', color: 'red' },
    ])
    expect(fieldOf('status').options?.map((option) => option.value)).toEqual(['active', 'inactive'])
  })

  it('头像、合作状态、拜访次数与跟进时间的 kind 声明', () => {
    expect(fieldOf('avatar')).toMatchObject({ kind: 'avatar', hidden: true, width: 72 })
    expect(fieldOf('hasCooperation').kind).toBe('boolean')
    expect(fieldOf('visitCount')).toMatchObject({ kind: 'number', hidden: true })
    expect(fieldOf('lastContactAt')).toMatchObject({ kind: 'datetime', hidden: true })
    expect(fieldOf('note')).toMatchObject({ kind: 'longtext', hidden: true })
  })
})

describe('contacts 列派生', () => {
  it('头像、区域、等级与布尔列使用声明或 kind 默认宽度', () => {
    expect(columnOf('avatar')).toMatchObject({ width: 72 })
    expect(columnOf('title')).toMatchObject({ width: 100 })
    expect(columnOf('region')).toMatchObject({ width: 90 })
    expect(columnOf('level')).toMatchObject({ width: 100 })
    expect(columnOf('hasCooperation')).toMatchObject({ width: 90 })
    expect(columnOf('lastContactAt')).toMatchObject({ width: 170 })
    expect(columnOf('note')).toMatchObject({ width: 220, ellipsis: true })
  })

  it('模型未声明 sortable 列，表头不出现排序入口', () => {
    const sortable = (toColumns(contactsModel.fields) as Array<Record<string, unknown>>).filter(
      (column) => column.sorter,
    )

    expect(sortable).toEqual([])
  })
})

describe('contacts 搜索派生', () => {
  it('头像与主键不进入搜索区，文本字段全部可搜索', () => {
    const searchable = toSearchFields(contactsModel.fields).map((item) => item.field)

    expect(searchable).not.toContain('id')
    expect(searchable).not.toContain('avatar')
    expect(searchable).not.toContain('createdAt')
    expect(searchable).toContain('company')
    expect(searchable).toContain('phone')
    expect(searchable).toContain('wechat')
  })

  it('区域 / 等级 / 状态为单选框，合作状态为是否下拉', () => {
    expect(searchOf('region')).toMatchObject({ type: 'select' })
    expect(searchOf('level')).toMatchObject({ type: 'select' })
    expect(searchOf('status')).toMatchObject({ type: 'select' })
    expect(searchOf('hasCooperation')?.options).toEqual([
      { label: '是', value: 'true' },
      { label: '否', value: 'false' },
    ])
  })

  it('拜访次数为 numeric input，最近跟进为带时分秒的日期区间', () => {
    expect(searchOf('visitCount')).toMatchObject({ type: 'input', props: { inputMode: 'numeric' } })
    expect(searchOf('lastContactAt')).toMatchObject({
      type: 'date-range',
      props: { showTime: true, valueFormat: 'YYYY-MM-DD HH:mm:ss' },
    })
  })
})

describe('contacts 查询与载荷语义', () => {
  it('姓名模糊、区域 / 等级精确、合作状态转布尔、拜访次数转数字', () => {
    const { filters } = normalizeSearch(
      {
        name: '陈',
        region: '华东',
        level: 'core',
        hasCooperation: 'true',
        visitCount: '12',
      },
      contactsModel.fields,
    )

    expect(filters).toEqual([
      { field: 'name', op: 'like', value: '陈' },
      { field: 'region', op: 'eq', value: '华东' },
      { field: 'level', op: 'eq', value: 'core' },
      { field: 'hasCooperation', op: 'eq', value: true },
      { field: 'visitCount', op: 'eq', value: 12 },
    ])
  })

  it('最近跟进区间编译为 between', () => {
    const { filters } = normalizeSearch(
      { lastContactAt: ['2025-01-01 00:00:00', '2025-01-31 23:59:59'] },
      contactsModel.fields,
    )

    expect(filters).toEqual([
      {
        field: 'lastContactAt',
        op: 'between',
        value: ['2025-01-01 00:00:00', '2025-01-31 23:59:59'],
      },
    ])
  })

  it('新增省略空值，拜访 0 与合作 false 按原值提交', () => {
    const payload = normalizePayload(
      {
        name: '客户 A',
        company: '云起科技',
        phone: '13800000000',
        visitCount: 0,
        hasCooperation: false,
      },
      contactsModel.fields,
      { mode: 'create' },
    )

    expect(payload).toEqual({
      name: '客户 A',
      company: '云起科技',
      phone: '13800000000',
      visitCount: 0,
      hasCooperation: false,
    })
  })

  it('编辑显式提交空值：拜访次数与跟进时间为 null、文本为空串、合作为 false', () => {
    const payload = normalizePayload(
      { name: '', visitCount: '', lastContactAt: '', note: '' },
      contactsModel.fields,
      { mode: 'edit' },
    )

    expect(payload).toMatchObject({
      name: '',
      visitCount: null,
      lastContactAt: null,
      note: '',
      hasCooperation: false,
    })
  })
})
