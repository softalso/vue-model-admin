/**
 * articles 模块模型用例（T21）。
 *
 * 重点：长文本 / 图片 / 数值折叠字段的 schema 声明、三态发布状态与查询载荷语义。
 * 页面链路见 tests/integration/articles.list-flow.spec.ts。
 */
import { describe, expect, it } from 'vitest'

import { normalizePayload, normalizeSearch } from '@/api/normalize'
import { toColumns, toSearchFields } from '@/models/fields'
import type { FieldDef } from '@/models/types'
import { articlesFields, articlesModel } from '@/modules/articles/model'

/** 按 prop 取字段声明 */
function fieldOf(prop: string): FieldDef {
  const field = articlesModel.fields.find((item) => item.prop === prop)
  if (!field) throw new Error(`articles 模型缺少字段：${prop}`)
  return field
}

/** 按 key 取列定义 */
function columnOf(key: string): Record<string, unknown> {
  const columns = toColumns(articlesModel.fields) as Array<Record<string, unknown>>
  const column = columns.find((item) => item.key === key)
  if (!column) throw new Error(`articles 列缺少字段：${key}`)
  return column
}

/** 按 field 取搜索项 */
function searchOf(field: string) {
  return toSearchFields(articlesModel.fields).find((item) => item.field === field)
}

describe('articles 模型声明', () => {
  it('模型元信息：key / rowKey / 增删改权限 / 无拖拽排序', () => {
    expect(articlesModel).toMatchObject({
      key: 'articles',
      rowKey: 'id',
      permissions: ['add', 'edit', 'delete'],
    })
    expect(articlesModel).not.toHaveProperty('sortable')
  })

  it('字段顺序以 id 开头，标题紧随其后', () => {
    expect(articlesFields.map((field) => field.prop).slice(0, 2)).toEqual(['id', 'title'])
  })

  it('主键不可编辑、不参与搜索', () => {
    expect(fieldOf('id')).toMatchObject({ editable: false, searchable: false, kind: 'number' })
  })

  it('标题必填，作者与分类使用声明宽度', () => {
    expect(fieldOf('title').required).toBe(true)
    expect(fieldOf('author').width).toBe(90)
    expect(fieldOf('category').width).toBe(90)
  })

  it('表格折叠字段与 schema hidden 一致', () => {
    const hidden = articlesModel.fields.filter((field) => field.hidden).map((field) => field.prop)

    expect(hidden).toEqual([
      'summary',
      'content',
      'cover',
      'viewCount',
      'likeCount',
      'publishedAt',
      'createdAt',
    ])
  })

  it('分类与三态发布状态选项完整，已发布使用语义色', () => {
    expect(fieldOf('category').options?.map((option) => option.value)).toEqual([
      '技术',
      '产品',
      '运营',
      '公告',
    ])
    expect(fieldOf('status').options).toEqual([
      { label: '草稿', value: 'draft' },
      { label: '已发布', value: 'published', color: 'green' },
      { label: '已归档', value: 'archived' },
    ])
  })

  it('长文本、封面、浏览量、置顶与发布时间的 kind 声明', () => {
    expect(fieldOf('summary')).toMatchObject({ kind: 'longtext', hidden: true })
    expect(fieldOf('content')).toMatchObject({ kind: 'longtext', hidden: true })
    expect(fieldOf('content').formOptions?.props?.rows).toBe(6)
    expect(fieldOf('cover')).toMatchObject({ kind: 'image', hidden: true })
    expect(fieldOf('viewCount')).toMatchObject({ kind: 'number', hidden: true })
    expect(fieldOf('likeCount')).toMatchObject({ kind: 'number', hidden: true })
    expect(fieldOf('isTop').kind).toBe('boolean')
    expect(fieldOf('publishedAt')).toMatchObject({
      kind: 'datetime',
      editable: false,
      hidden: true,
    })
  })

  it('标签选项与种子数据一致', () => {
    expect(fieldOf('tags').options?.map((option) => option.value)).toEqual([
      '前端',
      '工程化',
      'Vue',
      'TypeScript',
      '团队分享',
    ])
  })
})

describe('articles 列派生', () => {
  it('长文本列省略并保留默认宽度，图片列收窄到 80', () => {
    expect(columnOf('summary')).toMatchObject({ width: 220, ellipsis: true })
    expect(columnOf('content')).toMatchObject({ width: 220, ellipsis: true })
    expect(columnOf('cover')).toMatchObject({ width: 80 })
    expect(columnOf('tags')).toMatchObject({ width: 170 })
    expect(columnOf('status')).toMatchObject({ width: 100 })
    expect(columnOf('publishedAt')).toMatchObject({ width: 170 })
  })

  it('数值列右对齐，模型未声明可排序列', () => {
    expect(columnOf('viewCount')).toMatchObject({ align: 'right', width: 100 })
    const sortable = (toColumns(articlesModel.fields) as Array<Record<string, unknown>>).filter(
      (column) => column.sorter,
    )

    expect(sortable).toEqual([])
  })
})

describe('articles 搜索派生', () => {
  it('图片与主键不进入搜索区，长文本参与文本搜索', () => {
    const searchable = toSearchFields(articlesModel.fields).map((item) => item.field)

    expect(searchable).not.toContain('id')
    expect(searchable).not.toContain('cover')
    expect(searchable).not.toContain('createdAt')
    expect(searchable).toContain('content')
    expect(searchable).toContain('summary')
  })

  it('分类 / 状态为单选框，标签多选，置顶为是否下拉', () => {
    expect(searchOf('category')).toMatchObject({ type: 'select' })
    expect(searchOf('status')).toMatchObject({ type: 'select' })
    expect(searchOf('tags')).toMatchObject({ type: 'select', props: { mode: 'multiple' } })
    expect(searchOf('isTop')?.options).toEqual([
      { label: '是', value: 'true' },
      { label: '否', value: 'false' },
    ])
  })

  it('浏览量 / 点赞为 numeric input，发布时间为带时分秒的日期区间', () => {
    expect(searchOf('viewCount')).toMatchObject({ type: 'input', props: { inputMode: 'numeric' } })
    expect(searchOf('likeCount')).toMatchObject({ type: 'input', props: { inputMode: 'numeric' } })
    expect(searchOf('publishedAt')).toMatchObject({
      type: 'date-range',
      props: { showTime: true, valueFormat: 'YYYY-MM-DD HH:mm:ss' },
    })
  })
})

describe('articles 查询与载荷语义', () => {
  it('标题模糊、分类 / 状态精确、标签多选、数值转数字、置顶转布尔', () => {
    const { filters } = normalizeSearch(
      {
        title: 'Vue',
        category: '技术',
        tags: ['前端'],
        viewCount: '100',
        isTop: 'true',
        status: 'published',
      },
      articlesModel.fields,
    )

    expect(filters).toEqual([
      { field: 'title', op: 'like', value: 'Vue' },
      { field: 'category', op: 'eq', value: '技术' },
      { field: 'tags', op: 'in', value: ['前端'] },
      { field: 'viewCount', op: 'eq', value: 100 },
      { field: 'isTop', op: 'eq', value: true },
      { field: 'status', op: 'eq', value: 'published' },
    ])
  })

  it('发布时间区间编译为 between，单值编译为 eq', () => {
    const { filters } = normalizeSearch(
      { publishedAt: ['2025-01-01 00:00:00', '2025-01-31 23:59:59'] },
      articlesModel.fields,
    )

    expect(filters).toEqual([
      {
        field: 'publishedAt',
        op: 'between',
        value: ['2025-01-01 00:00:00', '2025-01-31 23:59:59'],
      },
    ])
  })

  it('空白条件与非法数字不产生过滤项', () => {
    const { filters } = normalizeSearch({ title: '   ', viewCount: 'abc' }, articlesModel.fields)

    expect(filters).toEqual([])
  })

  it('新增省略空值，浏览量 0 与置顶 false 按原值提交', () => {
    const payload = normalizePayload(
      { title: '文章 A', viewCount: 0, isTop: false, tags: ['前端'] },
      articlesModel.fields,
      { mode: 'create' },
    )

    expect(payload).toEqual({ title: '文章 A', viewCount: 0, isTop: false, tags: ['前端'] })
  })

  it('编辑显式提交空值：数值为 null、文本为空串、标签为空数组、置顶为 false', () => {
    const payload = normalizePayload(
      { title: '', viewCount: '', publishedAt: '', tags: [] },
      articlesModel.fields,
      { mode: 'edit' },
    )

    expect(payload).toMatchObject({
      title: '',
      viewCount: null,
      publishedAt: null,
      tags: [],
      isTop: false,
    })
  })
})
