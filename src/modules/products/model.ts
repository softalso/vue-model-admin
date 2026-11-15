/**
 * 商品模型：覆盖 金额/库存/销量/图片/百分比/嵌套对象/长文本/上下架枚举/标签。
 */
import { createModelApi } from '@/api/model'
import { createdAtField, idField, tagField, textField } from '@/models/common'
import type { ModelDef, RowFromFields } from '@/models/types'

const CATEGORIES = ['食品饮料', '家用电器', '数码配件', '美妆个护', '图书文娱'].map((c) => ({
  label: c,
  value: c,
}))

export const productsFields = [
  // 列配置演示：主键固定左侧吸定（columnProps.fixed: 'left'）
  idField('ID', { columnProps: { fixed: 'left' } }),
  textField('name', '商品名称', {
    required: true,
    // 表单配置演示：控件 props 透传（placeholder）+ 自定义校验（长度上限）
    formProps: { placeholder: '请输入商品名称', maxlength: 30 },
    formRules: [{ min: 2, max: 30, message: '名称长度需在 2-30 之间' }],
  }),
  textField('category', '品类', {
    kind: 'select',
    width: 110,
    options: CATEGORIES,
    // 搜索配置演示：该字段占 6 格，打开远程可搜索（filterOption）
    searchOptions: {
      span: 6,
      props: {
        showSearch: true,
        filterOption: (input: string, option: unknown) =>
          String((option as { value: string }).value).includes(input),
      },
    },
    // 表单配置演示：formComponent 用字符串短名（select→radio 单选组），选项经 formProps.options 透传
    formComponent: 'radio-group',
    formProps: { options: CATEGORIES },
  }),
  textField('brand', '品牌', { width: 100 }),
  textField('sku', 'SKU', { width: 130 }),
  // 列配置演示：表头可排序（columnProps.sorter）；表单校验价格 0-999999
  textField('price', '售价', {
    kind: 'money',
    required: true,
    columnProps: { sorter: true },
    formRules: [{ type: 'number', min: 0, message: '价格不能为负' }],
  }),
  textField('cost', '成本', { kind: 'money', hidden: true }),
  textField('stock', '库存', {
    kind: 'number',
    required: true,
    columnProps: { sorter: true },
    // 新增弹窗默认值：库存默认 0（defaultValue 仅在新增时注入）
    defaultValue: 0,
  }),
  textField('safeStock', '安全库存', { kind: 'number', hidden: true }),
  // 列配置演示：按销量排序，运营高频列默认展示
  textField('sales', '销量', { kind: 'number', columnProps: { sorter: true }, hidden: true }),
  textField('rating', '好评率', { kind: 'percent', hidden: true }),
  textField('weight', '重量(g)', { kind: 'number', width: 100, hidden: true }),
  textField('cover', '封面图', { kind: 'image', hidden: true }),
  textField('status', '上架状态', {
    kind: 'status',
    width: 90,
    // 搜索配置演示：状态搜索走默认栅格 8 格，不写 searchOptions.span，只提供下拉语义色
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
  textField('description', '商品描述', { kind: 'longtext', hidden: true, formProps: { rows: 4 } }),
  textField('publishedAt', '上架时间', { kind: 'datetime', editable: false, hidden: true }),
  createdAtField(),
] as const

export type ProductRow = RowFromFields<typeof productsFields>

export const productsModel = {
  key: 'products',
  rowKey: 'id',
  fields: [...productsFields],
  permissions: ['add', 'edit', 'delete', 'batchDelete', 'view'],
  sortable: { mode: 'row' },
} satisfies ModelDef

export const productsApi = createModelApi<ProductRow>('/products')
