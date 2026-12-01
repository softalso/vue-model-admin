/**
 * users 模块模型用例（T19）。
 *
 * 边界：只验证模型声明与字段派生（列 / 搜索 / 提交载荷），不渲染页面；
 * 页面链路见 tests/integration/users.edit-flow.spec.ts 与 tests/components/UsersView.spec.ts。
 */
import { describe, expect, it } from 'vitest'

import { normalizePayload, normalizeSearch } from '@/api/normalize'
import { toColumns, toSearchFields } from '@/models/fields'
import type { FieldDef } from '@/models/types'
import { usersFields, usersModel } from '@/modules/users/model'

/** 按 prop 取字段声明 */
function fieldOf(prop: string): FieldDef {
  const field = usersModel.fields.find((item) => item.prop === prop)
  if (!field) throw new Error(`users 模型缺少字段：${prop}`)
  return field
}

describe('users 模型声明', () => {
  it('模型元信息：key / rowKey / 权限 / 拖拽排序', () => {
    expect(usersModel).toMatchObject({
      key: 'users',
      rowKey: 'id',
      permissions: ['add', 'edit', 'delete', 'view', 'batchDelete'],
      sortable: { mode: 'handle' },
    })
  })

  it('字段顺序以 id 开头，登录名与姓名紧随其后', () => {
    expect(usersFields.map((field) => field.prop).slice(0, 3)).toEqual(['id', 'username', 'name'])
  })

  it('主键不可编辑且不参与搜索', () => {
    expect(fieldOf('id')).toMatchObject({ editable: false, searchable: false, kind: 'number' })
  })

  it('姓名与余额为必填字段', () => {
    expect(fieldOf('name').required).toBe(true)
    expect(fieldOf('balance').required).toBe(true)
  })

  it('表格折叠字段与 schema hidden 一致', () => {
    const hidden = usersModel.fields.filter((field) => field.hidden).map((field) => field.prop)

    expect(hidden).toEqual(['avatar', 'score', 'lastLoginAt', 'remark', 'createdAt'])
  })

  it('枚举字段带完整选项，保证搜索与表单共用同一字典', () => {
    expect(fieldOf('dept').options?.map((option) => option.value)).toEqual([
      '研发部',
      '产品部',
      '市场部',
      '财务部',
      '行政部',
    ])
    expect(fieldOf('role').options?.map((option) => option.value)).toEqual([
      'admin',
      'editor',
      'viewer',
    ])
    expect(fieldOf('gender').options?.map((option) => option.value)).toEqual([
      'male',
      'female',
      'unknown',
    ])
    expect(fieldOf('tags').options).toHaveLength(4)
  })
})

describe('users 列与搜索派生', () => {
  it('金额与数字列右对齐，文本列省略，标签与头像使用 kind 默认宽度', () => {
    const columns = toColumns(usersModel.fields) as Array<Record<string, unknown>>
    const columnOf = (key: string) => columns.find((column) => column.key === key)

    expect(columnOf('balance')).toMatchObject({ align: 'right', width: 110 })
    expect(columnOf('score')).toMatchObject({ align: 'right', width: 100 })
    expect(columnOf('name')).toMatchObject({ align: 'left', ellipsis: true })
    expect(columnOf('tags')).toMatchObject({ width: 170 })
    expect(columnOf('avatar')).toMatchObject({ width: 72, ellipsis: false })
  })

  it('搜索项：头像不参与搜索，枚举走 select，标签多选，生日走区间', () => {
    const searchFields = toSearchFields(usersModel.fields)
    const searchOf = (field: string) => searchFields.find((item) => item.field === field)

    expect(searchOf('avatar')).toBeUndefined()
    expect(searchOf('username')).toMatchObject({ type: 'input' })
    expect(searchOf('dept')).toMatchObject({ type: 'select' })
    expect(searchOf('tags')).toMatchObject({ type: 'select', props: { mode: 'multiple' } })
    expect(searchOf('birthDate')).toMatchObject({ type: 'date-range' })
    expect(searchOf('balance')).toMatchObject({ type: 'input', props: { inputMode: 'numeric' } })
  })

  it('多选标签编译为 in 条件，生日区间编译为 between 条件', () => {
    const { filters } = normalizeSearch(
      { tags: ['核心', '讲师'], birthDate: ['1995-02-01', '1995-04-30'] },
      usersModel.fields,
    )

    expect(filters).toEqual([
      { field: 'tags', op: 'in', value: ['核心', '讲师'] },
      { field: 'birthDate', op: 'between', value: ['1995-02-01', '1995-04-30'] },
    ])
  })

  it('布尔与数字搜索值按线格式转换，空值不产出条件', () => {
    const { filters } = normalizeSearch({ isVip: 'true', score: '88' }, usersModel.fields)
    const empty = normalizeSearch({ username: '   ', score: '   ' }, usersModel.fields)

    expect(filters).toEqual([
      { field: 'score', op: 'eq', value: 88 },
      { field: 'isVip', op: 'eq', value: true },
    ])
    expect(empty.filters).toEqual([])
  })
})

describe('users 提交载荷语义', () => {
  it('新增省略空值，0 / false 保留为有效值', () => {
    const payload = normalizePayload(
      { username: 'u1', name: '张三', score: '0', isVip: false, tags: [] },
      usersModel.fields,
      { mode: 'create' },
    )

    expect(payload).toEqual({ username: 'u1', name: '张三', score: 0, isVip: false })
    expect(payload).not.toHaveProperty('tags')
    expect(payload).not.toHaveProperty('id')
  })

  it('编辑显式提交空值，按 kind 给出后端可识别的空', () => {
    const payload = normalizePayload(
      { name: '   ', remark: '   ', score: '   ', isVip: null, tags: [] },
      usersModel.fields,
      { mode: 'edit' },
    )

    expect(payload).toMatchObject({ name: '', remark: '', score: null, isVip: false, tags: [] })
  })

  it('非法数字返回 null，未知字段不进入载荷', () => {
    const payload = normalizePayload(
      { name: '李四', balance: 'abc', unknown: 'x' },
      usersModel.fields,
      { mode: 'edit' },
    )

    expect(payload.balance).toBeNull()
    expect(payload).not.toHaveProperty('unknown')
  })
})
