/**
 * invoices 模块模型用例（T20）。
 *
 * 重点：金额字段 0 与空值的区分（联动 T04）、只读权限门槛、状态筛选派生。
 * 页面链路见 tests/integration/invoices.list-flow.spec.ts 与 invoices.batch-flow.spec.ts。
 */
import { describe, expect, it } from 'vitest'

import { normalizePayload, normalizeSearch } from '@/api/normalize'
import { toColumns, toSearchFields } from '@/models/fields'
import type { FieldDef } from '@/models/types'
import { invoicesFields, invoicesModel } from '@/modules/invoices/model'

/** 按 prop 取字段声明 */
function fieldOf(prop: string): FieldDef {
  const field = invoicesModel.fields.find((item) => item.prop === prop)
  if (!field) throw new Error(`invoices 模型缺少字段：${prop}`)
  return field
}

/** 按 key 取列定义 */
function columnOf(key: string): Record<string, unknown> {
  const columns = toColumns(invoicesModel.fields) as Array<Record<string, unknown>>
  const column = columns.find((item) => item.key === key)
  if (!column) throw new Error(`invoices 列缺少字段：${key}`)
  return column
}

/** 按 field 取搜索项 */
function searchOf(field: string) {
  return toSearchFields(invoicesModel.fields).find((item) => item.field === field)
}

describe('invoices 模型声明', () => {
  it('模型元信息：只读权限、无批删、无拖拽排序', () => {
    expect(invoicesModel).toMatchObject({
      key: 'invoices',
      rowKey: 'id',
      permissions: ['view', 'export'],
    })
    expect(invoicesModel).not.toHaveProperty('sortable')
  })

  it('字段顺序以 id 开头，发票号紧随其后', () => {
    expect(invoicesFields.map((field) => field.prop).slice(0, 2)).toEqual(['id', 'invoiceNo'])
  })

  it('主键不可编辑且不参与搜索', () => {
    expect(fieldOf('id')).toMatchObject({ editable: false, searchable: false, kind: 'number' })
  })

  it('发票号、开票方、购方与金额为必填字段', () => {
    expect(fieldOf('invoiceNo').required).toBe(true)
    expect(fieldOf('company').required).toBe(true)
    expect(fieldOf('buyer').required).toBe(true)
    expect(fieldOf('amount').required).toBe(true)
  })

  it('表格折叠字段与 schema hidden 一致', () => {
    const hidden = invoicesModel.fields.filter((field) => field.hidden).map((field) => field.prop)

    expect(hidden).toEqual(['taxNo', 'taxRate', 'taxAmount', 'remark', 'createdAt'])
  })

  it('类型与审核状态枚举完整，税额只读、税率为百分比、开票日期为 date', () => {
    expect(fieldOf('type').options?.map((option) => option.value)).toEqual(['专用', '普通', '电子'])
    expect(fieldOf('status').options?.map((option) => option.value)).toEqual([
      'pending',
      'approved',
      'void',
    ])
    expect(fieldOf('taxAmount').editable).toBe(false)
    expect(fieldOf('taxRate').kind).toBe('percent')
    expect(fieldOf('issueDate').kind).toBe('date')
  })
})

describe('invoices 列与搜索派生', () => {
  it('金额右对齐，发票号 / 状态使用声明宽度，创建时间走 datetime 宽度', () => {
    expect(columnOf('amount')).toMatchObject({ align: 'right', width: 110 })
    expect(columnOf('invoiceNo')).toMatchObject({ width: 140 })
    expect(columnOf('status')).toMatchObject({ width: 100 })
    expect(columnOf('createdAt')).toMatchObject({ width: 170 })
  })

  it('模型未声明可排序列，表头不出现排序入口', () => {
    const sortable = (toColumns(invoicesModel.fields) as Array<Record<string, unknown>>).filter(
      (column) => column.sorter,
    )

    expect(sortable).toEqual([])
  })

  it('创建时间不参与搜索，税号与备注按文本进入搜索区', () => {
    const searchable = toSearchFields(invoicesModel.fields).map((item) => item.field)

    expect(searchable).not.toContain('id')
    expect(searchable).not.toContain('createdAt')
    expect(searchable).toContain('taxNo')
    expect(searchable).toContain('remark')
  })

  it('类型与审核状态为 select，金额 / 税率为 numeric input，开票日期为区间', () => {
    expect(searchOf('type')).toMatchObject({ type: 'select' })
    expect(searchOf('status')).toMatchObject({ type: 'select' })
    expect(searchOf('amount')).toMatchObject({ type: 'input', props: { inputMode: 'numeric' } })
    expect(searchOf('taxRate')).toMatchObject({ type: 'input', props: { inputMode: 'numeric' } })
    expect(searchOf('issueDate')).toMatchObject({ type: 'date-range' })
  })
})

describe('invoices 查询与载荷语义', () => {
  it('状态 / 类型精确、发票号模糊、金额字符串转数字', () => {
    const { filters } = normalizeSearch(
      { invoiceNo: 'INV-2025', type: '专用', amount: '1000', status: 'approved' },
      invoicesModel.fields,
    )

    expect(filters).toEqual([
      { field: 'invoiceNo', op: 'like', value: 'INV-2025' },
      { field: 'type', op: 'eq', value: '专用' },
      { field: 'amount', op: 'eq', value: 1000 },
      { field: 'status', op: 'eq', value: 'approved' },
    ])
  })

  it('金额 0 是有效条件，不被当作空值丢弃', () => {
    const { filters } = normalizeSearch({ amount: 0 }, invoicesModel.fields)

    expect(filters).toEqual([{ field: 'amount', op: 'eq', value: 0 }])
  })

  it('多选状态编译为 in，空白条件不产生过滤项', () => {
    const { filters } = normalizeSearch(
      { status: ['pending', 'void'], invoiceNo: '   ' },
      invoicesModel.fields,
    )

    expect(filters).toEqual([{ field: 'status', op: 'in', value: ['pending', 'void'] }])
  })

  it('新增省略空值，金额 0 按原值提交', () => {
    const payload = normalizePayload(
      { invoiceNo: 'INV-0001', amount: 0, taxRate: '' },
      invoicesModel.fields,
      { mode: 'create' },
    )

    expect(payload).toEqual({ invoiceNo: 'INV-0001', amount: 0 })
  })

  it('编辑显式提交空值：金额与税率为 null，金额 0 仍保留', () => {
    const cleared = normalizePayload(
      { invoiceNo: 'INV-0001', amount: '', taxRate: '' },
      invoicesModel.fields,
      { mode: 'edit' },
    )
    expect(cleared).toMatchObject({ invoiceNo: 'INV-0001', amount: null, taxRate: null })

    const zero = normalizePayload({ amount: 0 }, invoicesModel.fields, { mode: 'edit' })
    expect(zero).toMatchObject({ amount: 0 })
  })

  it('编辑清空文本字段提交空串，避免 merge 更新保留旧值', () => {
    const payload = normalizePayload({ company: '', buyer: '', remark: '' }, invoicesModel.fields, {
      mode: 'edit',
    })

    expect(payload).toMatchObject({ company: '', buyer: '', remark: '' })
  })

  it('只读模型不具备新增 / 编辑 / 删除 / 批删权限', () => {
    const permissions = invoicesModel.permissions ?? []

    expect(permissions).not.toContain('add')
    expect(permissions).not.toContain('edit')
    expect(permissions).not.toContain('delete')
    expect(permissions).not.toContain('batchDelete')
    expect(permissions).toContain('view')
  })
})
