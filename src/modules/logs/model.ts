/**
 * 操作日志模型（只读表）：覆盖 布尔成功/耗时数字/嵌套设备信息/嵌套变更明细/日期时间。
 * 只读能力由后端角色配置决定（任何角色都不下发 model.logs 的写动作码），模型本身只描述字段。
 */
import { createModelApi } from '@/api/model'
import { idField, textField } from '@/models/common'
import type { ModelDef, RowFromFields } from '@/models/types'

export const logsFields = [
  idField(),
  textField('operator', '操作人', { width: 90 }),
  textField('action', '动作', {
    kind: 'select',
    width: 90,
    options: ['create', 'update', 'delete', 'export', 'login'].map((a) => ({
      label: a,
      value: a,
    })),
  }),
  textField('module', '模块', {
    kind: 'select',
    width: 90,
    options: ['用户', '订单', '商品', '权限', '发票'].map((m) => ({ label: m, value: m })),
  }),
  textField('targetId', '目标ID', { kind: 'number', width: 90 }),
  textField('ip', 'IP', { hidden: true }),
  textField('success', '是否成功', {
    kind: 'boolean',
    width: 90,
    options: [
      { label: '成功', value: 'true', color: 'green' },
      { label: '失败', value: 'false', color: 'red' },
    ],
  }),
  textField('durationMs', '耗时(ms)', { kind: 'number', hidden: true }),
  textField('device', '终端信息', { kind: 'json', editable: false, hidden: true }),
  textField('detail', '变更明细', { kind: 'json', editable: false, hidden: true }),
  textField('occurredAt', '发生时间', { kind: 'datetime', editable: false }),
] as const

export type LogRow = RowFromFields<typeof logsFields>

export const logsModel = {
  key: 'logs',
  rowKey: 'id',
  fields: [...logsFields],
} satisfies ModelDef

export const logsApi = createModelApi<LogRow>('/logs')
