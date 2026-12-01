/**
 * logs 模块模型用例（T21）。
 *
 * logs 是唯一纯只读表（permissions=[]），重点锁定「无写权限入口」与
 * 嵌套 JSON / 布尔 / 日期时间的字段派生、搜索语义。
 * 页面链路与空态 / 错误态见 tests/integration/logs.list-flow.spec.ts。
 */
import { describe, expect, it } from 'vitest'

import { normalizeSearch } from '@/api/normalize'
import { toColumns, toSearchFields } from '@/models/fields'
import type { FieldDef } from '@/models/types'
import { logsFields, logsModel } from '@/modules/logs/model'

/** 按 prop 取字段声明 */
function fieldOf(prop: string): FieldDef {
  const field = logsModel.fields.find((item) => item.prop === prop)
  if (!field) throw new Error(`logs 模型缺少字段：${prop}`)
  return field
}

/** 按 key 取列定义 */
function columnOf(key: string): Record<string, unknown> {
  const columns = toColumns(logsModel.fields) as Array<Record<string, unknown>>
  const column = columns.find((item) => item.key === key)
  if (!column) throw new Error(`logs 列缺少字段：${key}`)
  return column
}

/** 按 field 取搜索项 */
function searchOf(field: string) {
  return toSearchFields(logsModel.fields).find((item) => item.field === field)
}

describe('logs 模型声明', () => {
  it('纯只读模型：permissions 为空且不声明排序', () => {
    expect(logsModel).toMatchObject({ key: 'logs', rowKey: 'id', permissions: [] })
    expect(logsModel).not.toHaveProperty('sortable')
  })

  it('字段顺序以 id 开头，操作人紧随其后', () => {
    expect(logsFields.map((field) => field.prop).slice(0, 2)).toEqual(['id', 'operator'])
  })

  it('主键不可编辑、不参与搜索', () => {
    expect(fieldOf('id')).toMatchObject({ editable: false, searchable: false, kind: 'number' })
  })

  it('表格折叠字段与 schema hidden 一致', () => {
    const hidden = logsModel.fields.filter((field) => field.hidden).map((field) => field.prop)

    expect(hidden).toEqual(['ip', 'durationMs', 'device', 'detail'])
  })

  it('动作与模块枚举完整，目标 ID 为数字', () => {
    expect(fieldOf('action').options?.map((option) => option.value)).toEqual([
      'create',
      'update',
      'delete',
      'export',
      'login',
    ])
    expect(fieldOf('module').options?.map((option) => option.value)).toEqual([
      '用户',
      '订单',
      '商品',
      '权限',
      '发票',
    ])
    expect(fieldOf('targetId').kind).toBe('number')
  })

  it('成功状态为布尔语义标签，耗时与嵌套信息只读且默认折叠', () => {
    expect(fieldOf('success')).toMatchObject({
      kind: 'boolean',
      width: 90,
      options: [
        { label: '成功', value: 'true', color: 'green' },
        { label: '失败', value: 'false', color: 'red' },
      ],
    })
    expect(fieldOf('durationMs')).toMatchObject({ kind: 'number', hidden: true })
    expect(fieldOf('device')).toMatchObject({ kind: 'json', editable: false, hidden: true })
    expect(fieldOf('detail')).toMatchObject({ kind: 'json', editable: false, hidden: true })
  })

  it('发生时间可见但不可编辑', () => {
    expect(fieldOf('occurredAt')).toMatchObject({ kind: 'datetime', editable: false })
    expect(fieldOf('occurredAt').hidden).toBeUndefined()
  })
})

describe('logs 列派生', () => {
  it('目标 ID 右对齐，JSON 列省略且使用 220 宽度，时间列 170', () => {
    expect(columnOf('targetId')).toMatchObject({ align: 'right', width: 90 })
    expect(columnOf('device')).toMatchObject({ width: 220, ellipsis: true })
    expect(columnOf('detail')).toMatchObject({ width: 220, ellipsis: true })
    expect(columnOf('occurredAt')).toMatchObject({ width: 170 })
    expect(columnOf('success')).toMatchObject({ width: 90 })
  })

  it('模型未声明可排序列，表头不出现排序入口', () => {
    const sortable = (toColumns(logsModel.fields) as Array<Record<string, unknown>>).filter(
      (column) => column.sorter,
    )

    expect(sortable).toEqual([])
  })
})

describe('logs 搜索派生', () => {
  it('嵌套 JSON 不进入搜索区，隐藏的 IP 仍可搜索', () => {
    const searchable = toSearchFields(logsModel.fields).map((item) => item.field)

    expect(searchable).not.toContain('id')
    expect(searchable).not.toContain('device')
    expect(searchable).not.toContain('detail')
    expect(searchable).toContain('ip')
  })

  it('动作 / 模块 / 成功状态为下拉，数字字段统一 numeric input', () => {
    expect(searchOf('action')).toMatchObject({ type: 'select' })
    expect(searchOf('module')).toMatchObject({ type: 'select' })
    expect(searchOf('success')?.options).toEqual([
      { label: '是', value: 'true' },
      { label: '否', value: 'false' },
    ])
    expect(searchOf('targetId')).toMatchObject({ type: 'input', props: { inputMode: 'numeric' } })
    expect(searchOf('durationMs')).toMatchObject({
      type: 'input',
      props: { inputMode: 'numeric' },
    })
  })

  it('发生时间为带时分秒的日期区间', () => {
    expect(searchOf('occurredAt')).toMatchObject({
      type: 'date-range',
      props: { showTime: true, valueFormat: 'YYYY-MM-DD HH:mm:ss' },
    })
  })
})

describe('logs 查询语义', () => {
  it('操作人模糊、动作 / 模块精确、目标 ID 与耗时转数字、成功转布尔', () => {
    const { filters } = normalizeSearch(
      {
        operator: '张',
        action: 'update',
        module: '订单',
        targetId: '42',
        durationMs: '300',
        success: 'false',
      },
      logsModel.fields,
    )

    expect(filters).toEqual([
      { field: 'operator', op: 'like', value: '张' },
      { field: 'action', op: 'eq', value: 'update' },
      { field: 'module', op: 'eq', value: '订单' },
      { field: 'targetId', op: 'eq', value: 42 },
      { field: 'success', op: 'eq', value: false },
      { field: 'durationMs', op: 'eq', value: 300 },
    ])
  })

  it('发生时间区间编译为 between', () => {
    const { filters } = normalizeSearch(
      { occurredAt: ['2025-01-01 00:00:00', '2025-01-31 23:59:59'] },
      logsModel.fields,
    )

    expect(filters).toEqual([
      {
        field: 'occurredAt',
        op: 'between',
        value: ['2025-01-01 00:00:00', '2025-01-31 23:59:59'],
      },
    ])
  })

  it('空白条件与非法数字不产生过滤项', () => {
    const { filters } = normalizeSearch({ operator: '  ', targetId: 'abc' }, logsModel.fields)

    expect(filters).toEqual([])
  })

  it('只读模型不包含任何写权限', () => {
    const permissions = logsModel.permissions ?? []

    expect(permissions).toHaveLength(0)
    expect(permissions).not.toContain('add')
    expect(permissions).not.toContain('edit')
    expect(permissions).not.toContain('delete')
    expect(permissions).not.toContain('batchDelete')
  })
})
