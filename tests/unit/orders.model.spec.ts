/**
 * orders 模块模型用例（T19）。
 *
 * 除常规字段派生外，本文件直接执行 formLayout 的 render 节点，锁定订单录入工作台、
 * 金额汇总与只读 JSON 预览的输出；页面链路见 tests/integration/orders.crud-flow.spec.ts。
 */
import { describe, expect, it } from 'vitest'

import { normalizePayload, normalizeSearch } from '@/api/normalize'
import { toColumns, toSearchFields } from '@/models/fields'
import type { FieldDef, FormLayoutItem } from '@/models/types'
import { ordersFreeFormLayout, ordersModel } from '@/modules/orders/model'

type RenderItem = Extract<FormLayoutItem, { type: 'render' }>

/** 按 prop 取字段声明 */
function fieldOf(prop: string): FieldDef {
  const field = ordersModel.fields.find((item) => item.prop === prop)
  if (!field) throw new Error(`orders 模型缺少字段：${prop}`)
  return field
}

/** 取出布局树里的 render 节点（保持声明顺序） */
function renderItems(): RenderItem[] {
  const groups: FormLayoutItem[] = ordersFreeFormLayout.groups ?? []
  return groups.filter((item): item is RenderItem => 'type' in item && item.type === 'render')
}

/** 递归拼出 VNode 文本，避免为断言引入 DOM 渲染 */
function textOf(node: unknown): string {
  if (node === null || node === undefined || node === false) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  const children = (node as { children?: unknown }).children
  return typeof children === 'string' ? children : textOf(children)
}

describe('orders 模型声明', () => {
  it('模型元信息：key / rowKey / 权限 / 拖拽排序', () => {
    expect(ordersModel).toMatchObject({
      key: 'orders',
      rowKey: 'id',
      permissions: ['add', 'edit', 'delete', 'batchDelete', 'view'],
      sortable: { mode: 'handle' },
    })
  })

  it('订单号、商户与订单金额为必填字段', () => {
    expect(fieldOf('orderNo').required).toBe(true)
    expect(fieldOf('merchant').required).toBe(true)
    expect(fieldOf('amount').required).toBe(true)
  })

  it('只读或派生字段默认折叠，不挤占表格主视图', () => {
    const hidden = ordersModel.fields.filter((field) => field.hidden).map((field) => field.prop)

    expect(hidden).toEqual([
      'payAmount',
      'discount',
      'paidAt',
      'shippedAt',
      'receiver',
      'items',
      'rating',
      'remark',
      'createdAt',
    ])
  })

  it('订单状态与支付方式选项完整，标签选项与种子一致', () => {
    expect(fieldOf('status').options?.map((option) => option.value)).toEqual([
      'pending',
      'paid',
      'shipped',
      'completed',
      'cancelled',
    ])
    expect(fieldOf('payMethod').options?.map((option) => option.value)).toEqual([
      'alipay',
      'wechat',
      'card',
      'cod',
    ])
    expect(fieldOf('tags').options?.map((option) => option.value)).toEqual(['加急', '企业订单'])
  })

  it('表单布局为 6 列 960 宽，所有字段引用均在字段字典内', () => {
    expect(ordersFreeFormLayout).toMatchObject({ width: 960, columns: 6 })

    const known = new Set(ordersModel.fields.map((field) => field.prop))
    const referenced: string[] = []
    const collect = (items: FormLayoutItem[]) => {
      for (const item of items) {
        if ('children' in item) collect(item.children)
        else if ('field' in item) referenced.push(item.field)
      }
    }
    collect(ordersFreeFormLayout.groups ?? [])

    expect(referenced.length).toBeGreaterThan(0)
    for (const prop of referenced) expect(known.has(prop)).toBe(true)
  })
})

describe('orders 列与搜索派生', () => {
  it('金额右对齐，状态与标签使用声明宽度，创建时间走 datetime 宽度', () => {
    const columns = toColumns(ordersModel.fields) as Array<Record<string, unknown>>
    const columnOf = (key: string) => columns.find((column) => column.key === key)

    expect(columnOf('amount')).toMatchObject({ align: 'right', width: 110 })
    expect(columnOf('status')).toMatchObject({ width: 100 })
    expect(columnOf('tags')).toMatchObject({ width: 170 })
    expect(columnOf('createdAt')).toMatchObject({ width: 170 })
  })

  it('搜索项：JSON 字段不参与搜索，状态/标签/布尔/时间按 kind 派生', () => {
    const searchFields = toSearchFields(ordersModel.fields)
    const searchOf = (field: string) => searchFields.find((item) => item.field === field)

    expect(searchOf('receiver')).toBeUndefined()
    expect(searchOf('items')).toBeUndefined()
    expect(searchOf('status')).toMatchObject({ type: 'select' })
    expect(searchOf('tags')).toMatchObject({ type: 'select', props: { mode: 'multiple' } })
    expect(searchOf('priority')).toMatchObject({ type: 'select' })
    expect(searchOf('createdAt')).toMatchObject({
      type: 'date-range',
      props: { showTime: true },
    })
    expect(searchOf('amount')).toMatchObject({ type: 'input', props: { inputMode: 'numeric' } })
  })

  it('商户模糊匹配、状态多选与加急布尔值编译为条件数组', () => {
    const { filters } = normalizeSearch(
      { merchant: '星巴克', status: ['pending', 'paid'], priority: 'true' },
      ordersModel.fields,
    )

    expect(filters).toEqual([
      { field: 'merchant', op: 'like', value: '星巴克' },
      { field: 'status', op: 'in', value: ['pending', 'paid'] },
      { field: 'priority', op: 'eq', value: true },
    ])
  })
})

describe('orders 提交载荷语义', () => {
  it('新增省略空值，金额字符串转数字，布尔与标签保留', () => {
    const payload = normalizePayload(
      {
        orderNo: 'D000001',
        merchant: '星巴克',
        amount: '128.5',
        priority: false,
        tags: ['加急'],
      },
      ordersModel.fields,
      { mode: 'create' },
    )

    expect(payload).toEqual({
      orderNo: 'D000001',
      merchant: '星巴克',
      amount: 128.5,
      priority: false,
      tags: ['加急'],
    })
    expect(payload).not.toHaveProperty('receiver')
  })

  it('编辑显式提交空值：金额与折扣为 null，标签为空数组', () => {
    const payload = normalizePayload(
      { orderNo: 'D000001', amount: '', discount: '', tags: [], priority: null },
      ordersModel.fields,
      { mode: 'edit' },
    )

    expect(payload).toMatchObject({ amount: null, discount: null, tags: [], priority: false })
  })
})

describe('orders formLayout render 节点', () => {
  it('录入工作台：订单号为空时展示引导，输入后实时带出订单号', () => {
    const [hero] = renderItems()
    expect(hero).toBeDefined()

    const emptyText = textOf(hero!.render({ form: {}, editing: false }))
    const filledText = textOf(hero!.render({ form: { orderNo: 'D000009' }, editing: false }))

    expect(emptyText).toContain('开始输入订单号')
    expect(filledText).toContain('D000009')
    expect(filledText).not.toContain('开始输入订单号')
  })

  it('金额汇总：订单金额、实付金额与差额按千分位展示', () => {
    const summary = renderItems()[1]
    expect(summary).toBeDefined()

    const text = textOf(
      summary!.render({ form: { amount: '1000', payAmount: '800' }, editing: true }),
    )

    expect(text).toContain('¥1,000')
    expect(text).toContain('¥800')
    expect(text).toContain('¥200')
  })

  it('金额为空或非法时按 0 兜底，不出现 NaN', () => {
    const summary = renderItems()[1]
    const text = textOf(summary!.render({ form: { amount: '', payAmount: 'abc' }, editing: false }))

    expect(text).not.toContain('NaN')
    expect(text).toContain('¥0')
  })

  it('只读 JSON 预览：对象与数组截断展示，空值给出占位', () => {
    const blocks = renderItems()[2]
    expect(blocks).toBeDefined()

    const text = textOf(
      blocks!.render({
        form: { receiver: { name: '张三', phone: '13800000000' }, items: [{ sku: 'SKU-1' }] },
        editing: true,
      }),
    )
    expect(text).toContain('"name":"张三"')
    expect(text).toContain('"sku":"SKU-1"')

    const emptyText = textOf(blocks!.render({ form: {}, editing: false }))
    expect(emptyText).toContain('（尚未填写）')
  })

  it('字符串预览超过 60 字符时截断，避免长文本撑开弹窗', () => {
    const blocks = renderItems()[2]
    const long = 'x'.repeat(80)

    const text = textOf(blocks!.render({ form: { receiver: long, items: null }, editing: true }))

    expect(text).toContain('x'.repeat(60))
    expect(text).not.toContain('x'.repeat(61))
  })
})
