/**
 * 用户模型：覆盖 字符串/数字/金额/枚举/状态/标签/布尔/日期/日期时间/头像/长文本。
 */
import { createModelApi } from '@/api/model'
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
import type { ModelDef, RowFromFields } from '@/models/types'

const DEPTS = ['研发部', '产品部', '市场部', '财务部', '行政部'].map((d) => ({
  label: d,
  value: d,
}))

export const usersFields = [
  idField(),
  textField('username', '登录名', { width: 110 }),
  textField('name', '姓名', { required: true }),
  avatarField('头像', true),
  genderField(),
  textField('email', '邮箱'),
  textField('phone', '手机号'),
  textField('dept', '部门', { kind: 'select', width: 110, options: DEPTS }),
  textField('role', '角色', {
    kind: 'select',
    width: 90,
    options: [
      { label: '管理员', value: 'admin' },
      { label: '编辑', value: 'editor' },
      { label: '访客', value: 'viewer' },
    ],
  }),
  tagField('tags', '标签', [
    { label: '核心', value: '核心', color: 'geekblue' },
    { label: '讲师', value: '讲师', color: 'purple' },
    { label: '作者', value: '作者', color: 'cyan' },
    { label: '新人', value: '新人' },
  ]),
  textField('balance', '余额', { kind: 'money', required: true }),
  textField('score', '积分', { kind: 'number', hidden: true }),
  statusField('状态'),
  boolField('isVip', 'VIP'),
  textField('birthDate', '生日', { kind: 'date' }),
  textField('lastLoginAt', '最近登录', { kind: 'datetime', hidden: true }),
  remarkField('备注'),
  createdAtField(),
] as const

export type UserRow = RowFromFields<typeof usersFields>

export const usersModel = {
  key: 'users',
  rowKey: 'id',
  fields: [...usersFields],
  permissions: ['add', 'edit', 'delete', 'view', 'batchDelete'],
  sortable: { mode: 'handle' },
} satisfies ModelDef

export const usersApi = createModelApi<UserRow>('/users')
