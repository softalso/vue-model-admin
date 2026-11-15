/**
 * 订单模型：覆盖 金额/百分比/多状态枚举/布尔/日期时间/嵌套对象/嵌套数组/标签/长文本。
 */
import { createModelApi } from '@/api/model'
import { boolField, idField, remarkField, tagField, textField } from '@/models/common'
import type { ModelDef, RowFromFields } from '@/models/types'

export const ordersFields = [
  idField(),
  textField('orderNo', '订单号', { required: true, width: 120 }),
  textField('merchant', '商户', { required: true }),
  textField('amount', '订单金额', { kind: 'money', required: true }),
  textField('payAmount', '实付金额', { kind: 'money', editable: false, hidden: true }),
  textField('discount', '折扣率', { kind: 'percent', hidden: true }),
  textField('status', '订单状态', {
    kind: 'status',
    width: 100,
    options: [
      { label: '待支付', value: 'pending' },
      { label: '已支付', value: 'paid' },
      { label: '已发货', value: 'shipped' },
      { label: '已完成', value: 'completed' },
      { label: '已取消', value: 'cancelled' },
    ],
  }),
  textField('payMethod', '支付方式', {
    kind: 'select',
    width: 100,
    options: [
      { label: '支付宝', value: 'alipay' },
      { label: '微信', value: 'wechat' },
      { label: '银行卡', value: 'card' },
      { label: '货到付款', value: 'cod' },
    ],
  }),
  textField('paidAt', '支付时间', { kind: 'datetime', editable: false, hidden: true }),
  textField('shippedAt', '发货时间', { kind: 'datetime', editable: false, hidden: true }),
  textField('receiver', '收货信息', { kind: 'json', editable: false, hidden: true }),
  textField('items', '商品明细', { kind: 'json', editable: false, hidden: true }),
  boolField('priority', '加急'),
  textField('rating', '评分', { kind: 'number', hidden: true }),
  tagField('tags', '标签', [
    { label: '加急', value: '加急', color: 'volcano' },
    { label: '企业订单', value: '企业订单', color: 'geekblue' },
  ]),
  remarkField('备注'),
  textField('createdAt', '创建时间', { kind: 'datetime', editable: false, hidden: true }),
] as const

export type OrderRow = RowFromFields<typeof ordersFields>

export const ordersModel = {
  key: 'orders',
  rowKey: 'id',
  fields: [...ordersFields],
  permissions: ['add', 'edit', 'delete', 'batchDelete'],
  sortable: { mode: 'handle' },
} satisfies ModelDef

export const ordersApi = createModelApi<OrderRow>('/orders')
