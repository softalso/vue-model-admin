/**
 * tasks 模块模型用例（T20）。
 *
 * 重点：进度百分比与布尔里程碑的线值语义、日期字段、标签多选与分页编辑链路的数据面。
 * 页面链路见 tests/integration/tasks.list-flow.spec.ts。
 */
import { describe, expect, it } from 'vitest'

import { normalizePayload, normalizeSearch } from '@/api/normalize'
import { toColumns, toSearchFields } from '@/models/fields'
import type { FieldDef } from '@/models/types'
import { tasksFields, tasksModel } from '@/modules/tasks/model'

/** 按 prop 取字段声明 */
function fieldOf(prop: string): FieldDef {
  const field = tasksModel.fields.find((item) => item.prop === prop)
  if (!field) throw new Error(`tasks 模型缺少字段：${prop}`)
  return field
}

/** 按 key 取列定义 */
function columnOf(key: string): Record<string, unknown> {
  const columns = toColumns(tasksModel.fields) as Array<Record<string, unknown>>
  const column = columns.find((item) => item.key === key)
  if (!column) throw new Error(`tasks 列缺少字段：${key}`)
  return column
}

/** 按 field 取搜索项 */
function searchOf(field: string) {
  return toSearchFields(tasksModel.fields).find((item) => item.field === field)
}

describe('tasks 模型声明', () => {
  it('模型元信息：key / rowKey / 权限 / 整行拖拽排序', () => {
    expect(tasksModel).toMatchObject({
      key: 'tasks',
      rowKey: 'id',
      permissions: ['add', 'edit', 'delete', 'import'],
      sortable: { mode: 'row' },
    })
  })

  it('字段顺序以 id 开头，任务标题紧随其后', () => {
    expect(tasksFields.map((field) => field.prop).slice(0, 2)).toEqual(['id', 'title'])
  })

  it('主键不可编辑且不参与搜索', () => {
    expect(fieldOf('id')).toMatchObject({ editable: false, searchable: false, kind: 'number' })
  })

  it('任务标题与进度为必填字段', () => {
    expect(fieldOf('title').required).toBe(true)
    expect(fieldOf('progress')).toMatchObject({ required: true, kind: 'percent' })
  })

  it('表格折叠字段与 schema hidden 一致', () => {
    const hidden = tasksModel.fields.filter((field) => field.hidden).map((field) => field.prop)

    expect(hidden).toEqual(['changes', 'createdAt'])
  })

  it('项目、优先级与状态枚举完整，标签选项与种子一致', () => {
    expect(fieldOf('project').options?.map((option) => option.value)).toEqual([
      '官网重构',
      '后台管理',
      '数据中台',
      '移动端 H5',
    ])
    expect(fieldOf('priority').options?.map((option) => option.value)).toEqual([
      'low',
      'medium',
      'high',
      'urgent',
    ])
    expect(fieldOf('status').options?.map((option) => option.value)).toEqual([
      'todo',
      'doing',
      'done',
    ])
    expect(fieldOf('labels').options?.map((option) => option.value)).toEqual([
      '前端',
      '后端',
      '设计',
      '测试',
      '需求',
    ])
  })

  it('里程碑为布尔开关，变更记录为只读 JSON 且不进表单', () => {
    expect(fieldOf('isMilestone').kind).toBe('boolean')
    expect(fieldOf('changes')).toMatchObject({ kind: 'json', editable: false, hidden: true })
  })
})

describe('tasks 列派生', () => {
  it('进度百分比与枚举使用声明宽度，变更记录走 json 宽度', () => {
    expect(columnOf('progress')).toMatchObject({ width: 90 })
    expect(columnOf('project')).toMatchObject({ width: 110 })
    expect(columnOf('priority')).toMatchObject({ width: 90 })
    expect(columnOf('status')).toMatchObject({ width: 90 })
    expect(columnOf('labels')).toMatchObject({ width: 170 })
    expect(columnOf('changes')).toMatchObject({ width: 220, ellipsis: true })
  })

  it('模型未声明可排序列，表头不出现排序入口', () => {
    const sortable = (toColumns(tasksModel.fields) as Array<Record<string, unknown>>).filter(
      (column) => column.sorter,
    )

    expect(sortable).toEqual([])
  })
})

describe('tasks 搜索派生', () => {
  it('变更记录、创建时间不进搜索，标题与负责人按文本搜索', () => {
    const searchable = toSearchFields(tasksModel.fields).map((item) => item.field)

    expect(searchable).not.toContain('id')
    expect(searchable).not.toContain('changes')
    expect(searchable).not.toContain('createdAt')
    expect(searchable).toContain('title')
    expect(searchable).toContain('owner')
  })

  it('项目 / 优先级 / 状态为 select，优先级与状态使用完整选项', () => {
    expect(searchOf('project')).toMatchObject({ type: 'select' })
    expect(searchOf('priority')).toMatchObject({ type: 'select' })
    expect(searchOf('status')).toMatchObject({ type: 'select' })
    expect(searchOf('priority')?.options?.map((option) => option.value)).toEqual([
      'low',
      'medium',
      'high',
      'urgent',
    ])
  })

  it('进度为 numeric input，标签多选、里程碑为是否下拉', () => {
    expect(searchOf('progress')).toMatchObject({ type: 'input', props: { inputMode: 'numeric' } })
    expect(searchOf('labels')).toMatchObject({ type: 'select', props: { mode: 'multiple' } })
    expect(searchOf('isMilestone')?.options).toEqual([
      { label: '是', value: 'true' },
      { label: '否', value: 'false' },
    ])
  })

  it('开始 / 截止日期派生为日期区间', () => {
    expect(searchOf('startDate')).toMatchObject({ type: 'date-range' })
    expect(searchOf('dueDate')).toMatchObject({ type: 'date-range' })
  })
})

describe('tasks 查询与载荷语义', () => {
  it('标题模糊、优先级 / 状态精确、进度转数字、标签多选、里程碑转布尔', () => {
    const { filters } = normalizeSearch(
      {
        title: '修复',
        priority: 'urgent',
        status: 'doing',
        progress: '50',
        labels: ['前端'],
        isMilestone: 'true',
      },
      tasksModel.fields,
    )

    expect(filters).toEqual([
      { field: 'title', op: 'like', value: '修复' },
      { field: 'priority', op: 'eq', value: 'urgent' },
      { field: 'status', op: 'eq', value: 'doing' },
      { field: 'progress', op: 'eq', value: 50 },
      { field: 'labels', op: 'in', value: ['前端'] },
      { field: 'isMilestone', op: 'eq', value: true },
    ])
  })

  it('日期区间编译为 between，单值日期编译为 eq', () => {
    const { filters } = normalizeSearch(
      { startDate: ['2026-01-01', '2026-01-31'], dueDate: '2026-02-01' },
      tasksModel.fields,
    )

    expect(filters).toEqual([
      { field: 'startDate', op: 'between', value: ['2026-01-01', '2026-01-31'] },
      { field: 'dueDate', op: 'eq', value: '2026-02-01' },
    ])
  })

  it('新增省略空值，进度 0 与布尔 false 按原值提交', () => {
    const payload = normalizePayload(
      { title: '任务 A', progress: 0, labels: ['前端'], isMilestone: false },
      tasksModel.fields,
      { mode: 'create' },
    )

    expect(payload).toEqual({
      title: '任务 A',
      progress: 0,
      labels: ['前端'],
      isMilestone: false,
    })
  })

  it('编辑显式提交空值：进度为 null、标签为空数组、标题为空串', () => {
    const payload = normalizePayload({ title: '', progress: '', labels: [] }, tasksModel.fields, {
      mode: 'edit',
    })

    expect(payload).toMatchObject({ title: '', progress: null, labels: [] })
  })

  it('编辑回填保持日期与进度原始线值', () => {
    const payload = normalizePayload(
      { title: '任务 B', progress: 66, startDate: '2026-01-01', dueDate: '2026-02-01' },
      tasksModel.fields,
      { mode: 'edit' },
    )

    expect(payload).toMatchObject({
      progress: 66,
      startDate: '2026-01-01',
      dueDate: '2026-02-01',
    })
  })
})
