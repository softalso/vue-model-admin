/**
 * 订单模型：覆盖 金额/百分比/多状态枚举/布尔/日期时间/嵌套对象/嵌套数组/标签/长文本。
 */
import { createModelApi } from '@/api/model'
import { conditionListConfig } from '@/api/presets/conditionList'
import { boolField, idField, remarkField, tagField, textField } from '@/models/common'
import type { FormLayout, ModelDef, RowFromFields } from '@/models/types'

export const ordersFields = [
  idField(),
  textField('orderNo', '订单号', { required: true, width: 120 }),
  textField('merchant', '商户', { required: true }),
  textField('amount', '订单金额', { kind: 'money', required: true }),
  textField('payAmount', '实付金额', { kind: 'money', editable: true, hidden: true }),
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

/**
 * 表单布局排版：无分组自由排版示例（当前启用）。
 * 分组的排版布局「较早方案」注释保留在文件底部，想换回分组版把这里的
 * formLayout 指向换成分组常量即可。
 */
export const ordersFreeFormLayout = {
  width: 960,
  columns: 6,
  /**
   * label 用「固定像素 flex」而非「span 栅格」：字段列宽不一（3格半行/2格1/3行），
   * span 是相对比例，换算出的绝对 label 宽随列宽漂移——宽列 label 大、控件右倾，
   * 窄列 label 挤没。flex 固定后 label 恒定，控件自动吃满剩余（antd control 区
   * flexGrow:1）。个别字段 label 更宽/更窄时用该字段节点的 labelCol 覆盖。
   *
   * ⚠️ 固定像素必须写成带单位的字符串：{ flex: '118px' } → CSS flex: 0 0 118px。
   * 写无单位数字 { flex: 118 } 会被 antd 当成伸缩比例（flex: 118 118 auto），不是宽度！
   * 全局统一 118px 兜底；下方字段级已演示「按字段固定宽」覆盖。
   */
  labelCol: { flex: '118px' },
  groups: [
    // ① 顶部 hero：实时读用户已输入的订单号（class 必须写成完整字符串，Tailwind 才扫描得到）
    {
      type: 'render',
      span: 6,
      render: ({ form }) =>
        h(
          'div',
          {
            class:
              'rounded-xl border border-ant-primary-border bg-ant-primary-bg px-4 py-3 ' +
              'dark:border-zinc-700 dark:bg-zinc-800/60',
          },
          [
            h('div', { class: 'text-ant-primary text-sm font-semibold' }, '🚀 订单录入工作台'),
            h(
              'div',
              { class: 'text-xs text-ant-text-secondary' },
              form.orderNo
                ? `正在录入：${form.orderNo}（实时联动，输入即变化）`
                : '开始输入订单号，顶部标题会跟随实时变化（点这里验证响应式）',
            ),
          ],
        ),
    },

    // ② 核心字段跨列错落：2+2+2 一步到 3+3 一步到，形成节奏
    { field: 'orderNo', span: 3 },
    { field: 'merchant', span: 3 },
    { field: 'amount', span: 2 },
    { field: 'payAmount', span: 2, labelCol: { flex: '108px' } },
    { field: 'discount', span: 2, labelCol: { flex: '92px' } },

    // ③ 金额实时汇总卡：读 form 计算，输入即变
    {
      type: 'render',
      span: 6,
      render: ({ form }) => {
        const amount = Number(form.amount) || 0
        const payAmount = Number(form.payAmount) || 0
        return h('div', { class: 'grid grid-cols-3 gap-3 px-1' }, [
          statTile('订单金额', amount, 'primary', '¥'),
          statTile('实付金额', payAmount, 'success', '¥'),
          statTile('差额（优惠）', amount - payAmount, 'warning', '¥'),
        ])
      },
    },

    // ④ 分割线切板块（无 group 也能分段）
    { type: 'divider', title: '状态与履约' },

    // ⑤ 履约字段：3+3 → 2+2+2 → 2+2+2
    { field: 'status', span: 3 },
    { field: 'payMethod', span: 3 },
    { field: 'priority', span: 2 },
    { field: 'rating', span: 2 },
    { field: 'tags', span: 2 },

    // ⑥ 页面 slot 横幅：OrdersView 写 #orders-free-banner 注入营销区
    { type: 'slot', slot: 'orders-free-banner', span: 6 },

    // ⑦ 只读 json 展示块（不走 input，render 里直接打印结构）
    {
      type: 'render',
      span: 6,
      render: ({ form }) =>
        h('div', { class: 'grid grid-cols-2 gap-4 px-1' }, [
          jsonBlock('收货信息', form.receiver),
          jsonBlock('商品明细', form.items),
        ]),
    },

    // ⑧ 收尾：整行备注
    { field: 'remark', span: 6 },
  ],
} satisfies FormLayout

/** stat 卡片三色的壳/文字 class（整串字面量，Tailwind 才能扫到） */
const STAT_TILE_CLASS = {
  primary: {
    box: 'border-ant-primary-border',
    num: 'text-ant-primary',
  },
  success: {
    box: 'border-ant-success-border',
    num: 'text-ant-success',
  },
  warning: {
    box: 'border-ant-warning-border',
    num: 'text-ant-warning',
  },
} as const

/** stat 卡片小构件：给 render 节点复用（演示 render 内可再拆小组件） */
function statTile(
  label: string,
  value: number,
  color: keyof typeof STAT_TILE_CLASS,
  prefix: string,
) {
  return h(
    'div',
    {
      class:
        `rounded-lg border bg-ant-fill-secondary px-3 py-2 dark:bg-zinc-800/60 ` +
        STAT_TILE_CLASS[color].box,
    },
    [
      h('div', { class: 'text-[11px] text-ant-text-secondary' }, label),
      h(
        'div',
        {
          class: `text-lg font-semibold tabular-nums ${STAT_TILE_CLASS[color].num}`,
        },
        `${prefix}${value.toLocaleString('zh-CN')}`,
      ),
    ],
  )
}

/** json 只读块：打印结构示意（value 可能是对象/数组，容错展示） */
function jsonBlock(title: string, value: unknown) {
  const preview =
    typeof value === 'string'
      ? value.slice(0, 60)
      : value
        ? JSON.stringify(value).slice(0, 80)
        : '（尚未填写）'
  return h('div', { class: 'rounded-lg bg-ant-fill-secondary p-3 dark:bg-zinc-800/80' }, [
    h('div', { class: 'mb-1 text-[11px] font-medium text-ant-text-secondary' }, title),
    h('code', { class: 'block text-xs leading-relaxed text-ant-text break-all' }, preview),
  ])
}

/** 模型入口：当前启用自由排版，较早的分组排版在文件底部注释保留 */
export const ordersModel = {
  key: 'orders',
  rowKey: 'id',
  fields: [...ordersFields],
  permissions: ['add', 'edit', 'delete', 'batchDelete', 'view'],
  sortable: { mode: 'handle' },
  formLayout: ordersFreeFormLayout,
} satisfies ModelDef

/*
 * ===== 较早的分组排版 formLayout（注释保留，便于对照/切换）=====
 * 想换回分组版：把上面的 formLayout 改为 ordersGroupedFormLayout。
 */
// const ordersGroupedFormLayout: FormLayout = {
//   width: 860,
//   columns: 2,
//   labelCol: { span: 6 },
//   groups: [
//     {
//       title: '订单信息',
//       children: [
//         { field: 'orderNo' },
//         { field: 'merchant' },
//         { field: 'amount' },
//         { field: 'payMethod' },
//       ],
//     },
//     { type: 'divider', title: '支付与配送' },
//     {
//       title: '配送与状态',
//       children: [
//         { field: 'status' },
//         { field: 'priority' },
//         { type: 'slot', slot: 'order-remark-tip', span: 2 },
//         { field: 'tags' },
//       ],
//     },
//     {
//       type: 'render',
//       render: ({ form }) =>
//         h(
//           'div',
//           { class: 'text-ant-text-tertiary text-xs leading-relaxed' },
//           form.orderNo
//             ? `当前订单号：${form.orderNo}（提交后团队内部检索用）`
//             : '填写说明：带 * 为必填，订单号建议使用业务侧约定前缀。',
//         ),
//     },
//   ],
// }

/**
 * 订单 API：POST /orders/search + 自定义条件数组（查询协议示例）。
 *
 * 与默认 GET 平铺参数的区别：
 * - 列表查询改为 POST /orders/search，查询参数整体放进 body；
 * - 新增 / 更新 / 删除仍走 /orders，保持 RESTful；
 * - 过滤条件编译为 conditions: [{ name, condition, value | valueList }]；
 * - 分页 / 排序仍沿用默认词汇（pageIndex/pageSize、sortTag/sortDir），与 conditions 平铺。
 * 想恢复默认 GET 扁平查询，把第二个、第三个参数删掉即可。
 */
export const ordersApi = createModelApi<OrderRow>(
  '/orders',
  { method: 'POST', listPath: '/orders/search', placement: 'body' },
  conditionListConfig,
)
