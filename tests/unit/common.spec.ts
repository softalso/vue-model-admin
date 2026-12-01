/**
 * 公共字段工厂：默认值、参数覆盖、返回对象互不共享。
 *
 * 这些工厂被各模型 schema 引用，任一默认值漂移都会直接改变表格/表单/搜索的渲染结果。
 */
import { describe, expect, it } from 'vitest'

import {
  avatarField,
  boolField,
  createdAtField,
  genderField,
  idField,
  remarkField,
  statusField,
  tagField,
  textField,
} from '@/models/common'

describe('固定 prop 的工厂', () => {
  it('idField：不可编辑、不进搜索、宽 64', () => {
    expect(idField()).toEqual({
      prop: 'id',
      label: 'ID',
      kind: 'number',
      editable: false,
      searchable: false,
      width: 64,
    })
  })

  it('idField：options 可叠加列配置并覆盖默认值', () => {
    expect(idField('编号', { width: 100, columnProps: { fixed: 'left' } })).toMatchObject({
      label: '编号',
      width: 100,
      columnProps: { fixed: 'left' },
    })
  })

  it('createdAtField：日期时间、默认隐藏、不可编辑', () => {
    expect(createdAtField()).toMatchObject({
      prop: 'createdAt',
      kind: 'datetime',
      editable: false,
      searchable: false,
      hidden: true,
    })
  })

  it('remarkField：长文本、默认隐藏', () => {
    expect(remarkField()).toMatchObject({
      prop: 'remark',
      kind: 'longtext',
      hidden: true,
    })
  })

  it('avatarField：宽 72，hidden 由第二个参数控制', () => {
    expect(avatarField()).toMatchObject({
      prop: 'avatar',
      kind: 'avatar',
      width: 72,
      hidden: false,
    })
    expect(avatarField('头像', true)).toMatchObject({ hidden: true })
  })
})

describe('带固定选项的枚举工厂', () => {
  it('statusField：active/inactive 两项，启用带绿色', () => {
    expect(statusField()).toMatchObject({
      prop: 'status',
      kind: 'status',
      options: [
        { label: '启用', value: 'active', color: 'green' },
        { label: '停用', value: 'inactive' },
      ],
    })
  })

  it('genderField：男/女/未知三项', () => {
    expect(genderField().options?.map((option) => option.value)).toEqual([
      'male',
      'female',
      'unknown',
    ])
  })

  it('每次调用返回新的 options 数组，避免跨模型共享引用', () => {
    expect(statusField().options).not.toBe(statusField().options)
    expect(genderField().options).not.toBe(genderField().options)
  })
})

describe('透传 prop 的工厂', () => {
  it('boolField：布尔类型', () => {
    expect(boolField('isVip', 'VIP')).toEqual({ prop: 'isVip', label: 'VIP', kind: 'boolean' })
  })

  it('tagField：标签类型并保留选项', () => {
    const options = [{ label: '核心', value: '核心' }]

    expect(tagField('tags', '标签', options)).toEqual({
      prop: 'tags',
      label: '标签',
      kind: 'tag',
      options,
    })
  })

  it('textField：默认短文本，options 可改写 kind 与其它字段', () => {
    expect(textField('name', '姓名')).toEqual({ prop: 'name', label: '姓名', kind: 'text' })
    expect(textField('dept', '部门', { kind: 'select', width: 110 })).toMatchObject({
      kind: 'select',
      width: 110,
    })
  })
})
