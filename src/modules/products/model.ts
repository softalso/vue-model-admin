/**
 * 商品模型：覆盖 金额/库存/销量/图片/百分比/嵌套对象/长文本/上下架枚举/标签。
 */
import { createModelApi } from '@/api/model'
import { createdAtField, idField, tagField, textField } from '@/models/common'
import type { ModelDef, RowFromFields } from '@/models/types'
import { fetchProductCategories, fetchProductCategoryTree } from './productOptions'

const CATEGORIES = ['食品饮料', '家用电器', '数码配件', '美妆个护', '图书文娱'].map((c) => ({
  label: c,
  value: c,
}))

export const productsFields = [
  // 列配置演示：主键固定左侧吸定（columnProps.fixed: 'left'）
  idField('ID', { columnProps: { fixed: 'left' } }),
  textField('name', '商品名称', {
    required: true,
    // 表单层配置演示：控件 props 走 formOptions.props（placeholder + 长度上限）
    formOptions: { props: { placeholder: '请输入商品名称', maxlength: 30 } },
    formRules: [{ min: 2, max: 30, message: '名称长度需在 2-30 之间' }],
  }),
  textField('category', '品类', {
    kind: 'select',
    width: 110,
    options: CATEGORIES,
    // 远程选项统一源演示：字段级声明一次，搜索 / 表单 / 表格三处共享同一份数据，接口只打一次。
    // 本地 options 仅作为"统一源未返回时"的后备（表格标签/表单回显）。
    optionsRequest: { key: 'product-categories', fetcher: fetchProductCategories },
    searchOptions: {
      span: 6,
      props: { showSearch: true },
    },
    // 表单层配置演示：formOptions.formComponent 用字符串短名换 radio 单选组，
    // props.options 兜底静态选项（统一源加载后 mergedFormProps 会用远程结果覆盖它）
    formOptions: {
      formComponent: 'radio-group',
      props: { options: CATEGORIES },
    },
  }),
  // 远程选项统一源 + 双层 tree-select 演示：brand 表格列仍是文本，但编辑弹框用
  // formOptions 换成树形选择、搜索区用 searchOptions 也换成树形选择，两者共享统一源。
  // 注意：kind 保持 text（表格单元格渲染不受影响），控件形态只由各层配置驱动。
  textField('brand', '品牌', {
    width: 100,
    optionsRequest: { key: 'product-category-tree', fetcher: fetchProductCategoryTree },
    formOptions: {
      formComponent: 'tree-select',
      props: { placeholder: '请选择品类 / 品牌' },
    },
    searchOptions: {
      span: 8,
      type: 'tree-select',
      props: {
        placeholder: '请选择品类 / 品牌',
        showSearch: true,
        treeDefaultExpandAll: true,
        treeNodeFilterProp: 'label',
      },
    },
  }),
  textField('sku', 'SKU', { width: 130 }),
  // 列配置演示：表头可排序（columnProps.sorter）；表单校验价格 0-999999
  textField('price', '售价', {
    kind: 'money',
    required: true,
    columnProps: { sorter: true },
    formRules: [{ type: 'number', min: 0, message: '价格不能为负' }],
  }),
  // 敏感字段演示：hidden 只折叠表格列，detailable:false 才把详情里也摘掉
  textField('cost', '成本', { kind: 'money', hidden: true, detailable: false }),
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
  textField('cover', '封面图', {
    kind: 'image',
    hidden: true,
    formOptions: {
      props: { valueMode: { type: 'url' }, maxCount: 1, listType: 'picture-card' },
    },
  }),
  // 文件上传演示（kind:file → FormUpload）：多文件附件，仅上架状态显示；
  // 值 = url 列表（urls-array），表格隐藏（hidden），编辑弹框内上传图片/文档。
  textField('attachments', '附件', {
    kind: 'file',
    hidden: true,
    formOptions: {
      props: { valueMode: { type: 'urls-array' }, maxCount: 3, listType: 'picture-card' },
      // 联动：status=off（下架）时隐藏附件上传，清空已选值
      effect: ({ form, setState }) => {
        if (form.status === 'on') {
          setState('attachments', { visible: true })
        } else {
          setState('attachments', { visible: false })
          form.attachments = undefined
        }
      },
    },
  }),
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
  textField('description', '商品描述', {
    kind: 'longtext',
    hidden: true,
    formOptions: { props: { rows: 4 } },
  }),
  // 联动演示（effect）：默认隐藏；status=on（上架）时显示。取消上架自动清空已填值。
  textField('publishedAt', '上架时间', {
    kind: 'datetime',
    editable: true,
    hidden: true,
    formOptions: {
      effect: ({ form, setState }) => {
        if (form.status === 'on') {
          setState('publishedAt', { visible: true })
        } else {
          setState('publishedAt', { visible: false })
          form.publishedAt = undefined
        }
      },
    },
  }),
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
