/**
 * 发票模型：覆盖 税号字符串/金额/税率百分比/日期/类型与状态枚举。
 */
import { createModelApi } from '@/api/model'
import { createdAtField, idField, remarkField, textField } from '@/models/common'
import type { ModelDef, RowFromFields } from '@/models/types'

export const invoicesFields = [
  idField(),
  textField('invoiceNo', '发票号', { required: true, width: 140 }),
  textField('type', '类型', {
    kind: 'select',
    width: 90,
    options: [
      { label: '专用', value: '专用', color: 'green' },
      { label: '普通', value: '普通' },
      { label: '电子', value: '电子', color: 'blue' },
    ],
  }),
  textField('company', '开票方', { required: true }),
  textField('buyer', '购方', { required: true }),
  textField('taxNo', '税号', { hidden: true }),
  textField('amount', '金额', { kind: 'money', required: true }),
  textField('taxRate', '税率', { kind: 'percent', hidden: true }),
  textField('taxAmount', '税额', { kind: 'money', editable: false, hidden: true }),
  textField('status', '审核状态', {
    kind: 'status',
    width: 100,
    options: [
      { label: '待审核', value: 'pending' },
      { label: '已通过', value: 'approved', color: 'green' },
      { label: '已作废', value: 'void', color: 'red' },
    ],
  }),
  textField('issueDate', '开票日期', { kind: 'date' }),
  textField('operator', '经办人', { width: 90 }),
  remarkField('备注'),
  createdAtField(),
] as const

export type InvoiceRow = RowFromFields<typeof invoicesFields>

export const invoicesModel = {
  key: 'invoices',
  rowKey: 'id',
  fields: [...invoicesFields],
  /** 演示：只读不改删、不批删、可查看详情（批删按钮需勾选列，这里不开） */
  permissions: ['view', 'export'],
} satisfies ModelDef

export const invoicesApi = createModelApi<InvoiceRow>('/invoices')
