/**
 * 任务模型：覆盖 百分比进度/日期区间/优先级枚举/里程碑布尔/标签/嵌套变更记录。
 */
import { createModelApi } from '@/api/model'
import { boolField, createdAtField, idField, tagField, textField } from '@/models/common'
import type { ModelDef, RowFromFields } from '@/models/types'

export const tasksFields = [
  idField(),
  textField('title', '任务标题', { required: true }),
  textField('owner', '负责人', { width: 90 }),
  textField('project', '所属项目', {
    kind: 'select',
    width: 110,
    options: ['官网重构', '后台管理', '数据中台', '移动端 H5'].map((p) => ({ label: p, value: p })),
  }),
  textField('priority', '优先级', {
    kind: 'select',
    width: 90,
    options: [
      { label: '低', value: 'low' },
      { label: '中', value: 'medium' },
      { label: '高', value: 'high', color: 'orange' },
      { label: '紧急', value: 'urgent', color: 'red' },
    ],
  }),
  textField('status', '任务状态', {
    kind: 'status',
    width: 90,
    options: [
      { label: '待办', value: 'todo' },
      { label: '进行中', value: 'doing', color: 'blue' },
      { label: '已完成', value: 'done', color: 'green' },
    ],
  }),
  textField('progress', '进度', { kind: 'percent', required: true }),
  tagField('labels', '标签', [
    { label: '前端', value: '前端', color: 'geekblue' },
    { label: '后端', value: '后端', color: 'green' },
    { label: '设计', value: '设计', color: 'purple' },
    { label: '测试', value: '测试', color: 'gold' },
    { label: '需求', value: '需求', color: 'cyan' },
  ]),
  boolField('isMilestone', '里程碑'),
  textField('startDate', '开始日期', { kind: 'date' }),
  textField('dueDate', '截止日期', { kind: 'date' }),
  textField('changes', '变更记录', { kind: 'json', editable: false, hidden: true }),
  createdAtField(),
] as const

export type TaskRow = RowFromFields<typeof tasksFields>

export const tasksModel = {
  key: 'tasks',
  rowKey: 'id',
  fields: [...tasksFields],
  permissions: ['add', 'edit', 'delete', 'import'],
  /** 演示整行拖拽模式：无手柄列，行内任意位置可拖 */
  sortable: { mode: 'row' },
} satisfies ModelDef

export const tasksApi = createModelApi<TaskRow>('/tasks')
