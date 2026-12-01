/**
 * products 模块模型用例（T20）。
 *
 * 边界：只验证模型声明、字段派生与远程选项统一源，不渲染页面；
 * 页面链路见 tests/integration/products.list-flow.spec.ts。
 * 远程选项 fetcher 走 mock 的 request，避免在单元层发起真实网络。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('@/api/http', () => ({
  request,
  httpClient: { request: vi.fn() },
}))

import { normalizePayload, normalizeSearch } from '@/api/normalize'
import { toColumns, toSearchFields } from '@/models/fields'
import {
  loadedFormOptions,
  loadedOptions,
  optionStore,
  resolveFieldOptions,
  resolveFormOptions,
} from '@/models/options'
import type { FieldDef } from '@/models/types'
import { productsModel } from '@/modules/products/model'
import { fetchProductCategories, fetchProductCategoryTree } from '@/modules/products/productOptions'

/** 按 prop 取字段声明 */
function fieldOf(prop: string): FieldDef {
  const field = productsModel.fields.find((item) => item.prop === prop)
  if (!field) throw new Error(`products 模型缺少字段：${prop}`)
  return field
}

/** 按 key 取列定义 */
function columnOf(key: string): Record<string, unknown> {
  const columns = toColumns(productsModel.fields) as Array<Record<string, unknown>>
  const column = columns.find((item) => item.key === key)
  if (!column) throw new Error(`products 列缺少字段：${key}`)
  return column
}

/** 按 field 取搜索项 */
function searchOf(field: string) {
  return toSearchFields(productsModel.fields).find((item) => item.field === field)
}

const CATEGORIES = ['食品饮料', '家用电器', '数码配件', '美妆个护', '图书文娱']

beforeEach(() => {
  request.mockReset()
  optionStore.clear()
})

describe('products 模型声明', () => {
  it('模型元信息：key / rowKey / 权限 / 整行拖拽排序', () => {
    expect(productsModel).toMatchObject({
      key: 'products',
      rowKey: 'id',
      permissions: ['add', 'edit', 'delete', 'batchDelete', 'view'],
      sortable: { mode: 'row' },
    })
  })

  it('主键不可编辑、不参与搜索，并通过 columnProps 吸定左侧', () => {
    expect(fieldOf('id')).toMatchObject({
      prop: 'id',
      kind: 'number',
      width: 64,
      editable: false,
      searchable: false,
      columnProps: { fixed: 'left' },
    })
  })

  it('商品名称、售价、库存为必填，库存新增默认值为 0', () => {
    expect(fieldOf('name').required).toBe(true)
    expect(fieldOf('price').required).toBe(true)
    expect(fieldOf('stock')).toMatchObject({ required: true, kind: 'number', defaultValue: 0 })
  })

  it('表格折叠字段与 schema hidden 一致', () => {
    const hidden = productsModel.fields.filter((field) => field.hidden).map((field) => field.prop)

    expect(hidden).toEqual([
      'cost',
      'safeStock',
      'sales',
      'rating',
      'weight',
      'cover',
      'attachments',
      'attributes',
      'description',
      'publishedAt',
      'createdAt',
    ])
  })

  it('品类、上架状态与标签选项完整', () => {
    expect(fieldOf('category').options?.map((option) => option.value)).toEqual(CATEGORIES)
    expect(fieldOf('status').options).toEqual([
      { label: '上架', value: 'on', color: 'green' },
      { label: '下架', value: 'off', color: 'default' },
    ])
    expect(fieldOf('tags').options?.map((option) => option.value)).toEqual([
      '热销',
      '新品',
      '限时折扣',
    ])
  })

  it('上下架联动：上架显示附件与上架时间，下架隐藏并清空已填值', () => {
    const setState = vi.fn()
    const attachments = fieldOf('attachments').formOptions?.effect
    const publishedAt = fieldOf('publishedAt').formOptions?.effect
    if (!attachments || !publishedAt) throw new Error('products 模型缺少上下架联动 effect')

    const onForm: Record<string, unknown> = {
      status: 'on',
      attachments: ['/files/a.pdf'],
      publishedAt: '2026-01-01 10:00:00',
    }
    attachments({ form: onForm, editing: false, setState })
    publishedAt({ form: onForm, editing: false, setState })

    expect(setState).toHaveBeenCalledWith('attachments', { visible: true })
    expect(setState).toHaveBeenCalledWith('publishedAt', { visible: true })
    expect(onForm).toMatchObject({
      attachments: ['/files/a.pdf'],
      publishedAt: '2026-01-01 10:00:00',
    })

    const offForm: Record<string, unknown> = {
      status: 'off',
      attachments: ['/files/a.pdf'],
      publishedAt: '2026-01-01 10:00:00',
    }
    attachments({ form: offForm, editing: true, setState })
    publishedAt({ form: offForm, editing: true, setState })

    expect(setState).toHaveBeenCalledWith('attachments', { visible: false })
    expect(setState).toHaveBeenCalledWith('publishedAt', { visible: false })
    expect(offForm.attachments).toBeUndefined()
    expect(offForm.publishedAt).toBeUndefined()
  })
})

describe('products 远程选项 fetcher', () => {
  it('品类与品类树分别请求对应的 options 端点', async () => {
    request.mockResolvedValue([{ label: '食品饮料', value: '食品饮料' }])

    await fetchProductCategories()
    expect(request).toHaveBeenCalledWith({
      method: 'GET',
      url: '/products/options/categories',
    })

    await fetchProductCategoryTree()
    expect(request).toHaveBeenLastCalledWith({
      method: 'GET',
      url: '/products/options/category-tree',
    })
  })

  it('接口返回空 data 时回退空数组，不把 undefined 泄给搜索区', async () => {
    request.mockResolvedValue(undefined)

    await expect(fetchProductCategories()).resolves.toEqual([])
  })
})

describe('products 列派生', () => {
  it('金额右对齐、主键固定左侧，声明宽度覆盖 kind 默认', () => {
    expect(columnOf('id')).toMatchObject({ fixed: 'left', width: 64 })
    expect(columnOf('price')).toMatchObject({ align: 'right', width: 110 })
    expect(columnOf('category')).toMatchObject({ width: 110 })
    expect(columnOf('cover')).toMatchObject({ width: 80 })
    expect(columnOf('description')).toMatchObject({ width: 220, ellipsis: true })
  })

  it('CQ-05 回归：售价 / 库存 / 销量声明列排序，且透传到列定义', () => {
    const sortable = (toColumns(productsModel.fields) as Array<Record<string, unknown>>)
      .filter((column) => column.sorter)
      .map((column) => column.key)

    expect(sortable).toEqual(['price', 'stock', 'sales'])
    expect(fieldOf('price').columnProps?.sorter).toBe(true)
  })
})

describe('products 搜索派生', () => {
  it('图片、文件、JSON 与非搜索字段不进入搜索区', () => {
    const searchable = toSearchFields(productsModel.fields).map((item) => item.field)

    expect(searchable).not.toContain('id')
    expect(searchable).not.toContain('cover')
    expect(searchable).not.toContain('attachments')
    expect(searchable).not.toContain('attributes')
    expect(searchable).not.toContain('createdAt')
    expect(searchable).toContain('description')
  })

  it('品类搜索为 select，保留静态选项并合成统一源 request', () => {
    const category = searchOf('category')

    expect(category).toMatchObject({ type: 'select', span: 6 })
    expect(category?.props).toMatchObject({ showSearch: true, allowClear: true })
    expect(category?.options?.map((option) => option.value)).toEqual(CATEGORIES)
    expect(typeof category?.request).toBe('function')
  })

  it('品牌搜索为 tree-select，树形属性与统一源 request 同时生效', () => {
    const brand = searchOf('brand')

    expect(brand).toMatchObject({ type: 'tree-select', span: 8 })
    expect(brand?.props).toMatchObject({
      showSearch: true,
      treeDefaultExpandAll: true,
      treeNodeFilterProp: 'label',
      allowClear: true,
    })
    expect(typeof brand?.request).toBe('function')
  })

  it('状态单选、标签多选，数值字段统一为 numeric input', () => {
    expect(searchOf('status')).toMatchObject({ type: 'select' })
    expect(searchOf('tags')).toMatchObject({ type: 'select', props: { mode: 'multiple' } })
    expect(searchOf('price')).toMatchObject({ type: 'input', props: { inputMode: 'numeric' } })
    expect(searchOf('stock')).toMatchObject({ type: 'input', props: { inputMode: 'numeric' } })
    expect(searchOf('rating')).toMatchObject({ type: 'input', props: { inputMode: 'numeric' } })
  })

  it('上架时间派生为带时分秒的日期区间', () => {
    expect(searchOf('publishedAt')).toMatchObject({
      type: 'date-range',
      props: { showTime: true },
    })
  })
})

describe('products 查询与载荷语义', () => {
  it('名称模糊、品类精确、售价转数字、状态精确、标签多选', () => {
    const { filters } = normalizeSearch(
      { name: '果丰', category: '食品饮料', price: '19.9', status: 'on', tags: ['热销'] },
      productsModel.fields,
    )

    expect(filters).toEqual([
      { field: 'name', op: 'like', value: '果丰' },
      { field: 'category', op: 'eq', value: '食品饮料' },
      { field: 'price', op: 'eq', value: 19.9 },
      { field: 'status', op: 'eq', value: 'on' },
      { field: 'tags', op: 'in', value: ['热销'] },
    ])
  })

  it('空白条件与非法数字不产生过滤项', () => {
    const { filters } = normalizeSearch({ name: '   ', price: 'abc' }, productsModel.fields)

    expect(filters).toEqual([])
  })

  it('新增省略空值，库存 0 与标签数组按原值提交', () => {
    const payload = normalizePayload(
      { name: '果丰1号', price: '19.9', stock: 0, status: 'on', tags: ['热销'] },
      productsModel.fields,
      { mode: 'create' },
    )

    expect(payload).toEqual({
      name: '果丰1号',
      price: 19.9,
      stock: 0,
      status: 'on',
      tags: ['热销'],
    })
  })

  it('编辑显式提交空值：金额与数量为 null，文本为空串', () => {
    const payload = normalizePayload(
      { name: '', price: '', stock: '', description: '', attachments: [] },
      productsModel.fields,
      { mode: 'edit' },
    )

    expect(payload).toMatchObject({
      name: '',
      price: null,
      stock: null,
      description: '',
      attachments: null,
    })
  })
})

describe('products 选项优先级（CQ-06）', () => {
  it('CQ-06 回归：统一源加载后远程选项同时覆盖搜索与表单的静态兜底', async () => {
    const remote = [{ label: '远程品类', value: '食品饮料' }]
    const field: FieldDef = {
      ...fieldOf('category'),
      optionsRequest: { key: 'cq06-product-category', fetcher: async () => remote },
    }

    expect(loadedOptions(field)).toBeUndefined()

    await resolveFieldOptions(field)
    expect(loadedOptions(field)).toEqual(remote)

    await resolveFormOptions(field)
    expect(loadedFormOptions(field)).toEqual(remote)
  })

  it('CQ-06 回归：搜索层 request 返回远程选项，供 ProSearch 覆盖静态 options', async () => {
    const remote = [{ label: '远程品类', value: '食品饮料' }]
    const field: FieldDef = {
      ...fieldOf('category'),
      optionsRequest: { key: 'cq06-product-search', fetcher: async () => remote },
    }

    const [searchField] = toSearchFields([field])
    expect(searchField?.options?.map((option) => option.value)).toEqual(CATEGORIES)

    await expect(searchField?.request?.()).resolves.toEqual(remote)
  })
})
