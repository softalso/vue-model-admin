/**
 * 商品模型：覆盖 金额/库存/销量/图片/百分比/嵌套对象/长文本/上下架枚举/标签。
 */
import { createModelApi } from '@/api/model'
import { createdAtField, idField, tagField, textField } from './common'
import type { ModelDef, RowFromFields } from './types'

const CATEGORIES = ['食品饮料', '家用电器', '数码配件', '美妆个护', '图书文娱'].map((c) => ({
  label: c,
  value: c,
}))

export const productsFields = [
  idField(),
  textField('name', '商品名称', { required: true }),
  textField('category', '品类', { kind: 'select', width: 110, options: CATEGORIES }),
  textField('brand', '品牌', { width: 100 }),
  textField('sku', 'SKU', { width: 130 }),
  textField('price', '售价', { kind: 'money', required: true }),
  textField('cost', '成本', { kind: 'money', hidden: true }),
  textField('stock', '库存', { kind: 'number', required: true }),
  textField('safeStock', '安全库存', { kind: 'number', hidden: true }),
  textField('sales', '销量', { kind: 'number', hidden: true }),
  textField('rating', '好评率', { kind: 'percent', hidden: true }),
  textField('weight', '重量(g)', { kind: 'number', width: 100, hidden: true }),
  textField('cover', '封面图', { kind: 'image', hidden: true }),
  textField('status', '上架状态', {
    kind: 'status',
    width: 90,
    options: [
      { label: '上架', value: 'on', color: 'green' },
      { label: '下架', value: 'off', color: 'default' },
    ],
  }),
  tagField('tags', '标签', [
    { label: '热销', value: '热销', color: 'red' },
    { label: '新品', value: '新品', color: 'green' },
    { label: '限时折扣', value: '限时折扣', color: 'orange' },
  ]),
  textField('attributes', '规格参数', { kind: 'json', editable: false, hidden: true }),
  textField('description', '商品描述', { kind: 'longtext', hidden: true, rows: 4 }),
  textField('publishedAt', '上架时间', { kind: 'datetime', editable: false, hidden: true }),
  createdAtField(),
] as const

export type ProductRow = RowFromFields<typeof productsFields>

export const productsModel = {
  key: 'products',
  title: '商品管理',
  desc: '价格/库存/图片/评分（百分比）/规格（嵌套）等商品域字段。',
  rowKey: 'id',
  fields: [...productsFields],
  sortable: true,
} satisfies ModelDef

export const productsApi = createModelApi<ProductRow>('/products')
