/**
 * 客户联系模型：覆盖 头像/枚举等级/布尔/日期时间/多文本/长文本。
 */
import { createModelApi } from '@/api/model'
import {
  avatarField,
  boolField,
  createdAtField,
  genderField,
  idField,
  statusField,
  textField,
} from '@/models/common'
import type { ModelDef, RowFromFields } from '@/models/types'

export const contactsFields = [
  idField(),
  textField('name', '姓名', { required: true }),
  avatarField('头像', true),
  genderField(),
  textField('company', '公司', { required: true }),
  textField('title', '职位', { width: 100 }),
  textField('phone', '电话', { required: true }),
  textField('email', '邮箱'),
  textField('wechat', '微信'),
  textField('region', '区域', {
    kind: 'select',
    width: 90,
    options: ['华东', '华南', '华北', '西南', '西北'].map((r) => ({ label: r, value: r })),
  }),
  textField('level', '客户等级', {
    kind: 'select',
    width: 100,
    options: [
      { label: '普通', value: 'common' },
      { label: '重点', value: 'important', color: 'orange' },
      { label: '核心', value: 'core', color: 'red' },
    ],
  }),
  statusField('状态'),
  boolField('hasCooperation', '已合作'),
  textField('visitCount', '拜访次数', { kind: 'number', hidden: true }),
  textField('lastContactAt', '最近跟进', { kind: 'datetime', hidden: true }),
  textField('note', '跟进备注', {
    kind: 'longtext',
    hidden: true,
    formOptions: { props: { rows: 4 } },
  }),
  createdAtField(),
] as const

export type ContactRow = RowFromFields<typeof contactsFields>

export const contactsModel = {
  key: 'contacts',
  rowKey: 'id',
  fields: [...contactsFields],
  permissions: ['add', 'edit', 'delete', 'batchDelete'],
  sortable: { mode: 'handle' },
} satisfies ModelDef

export const contactsApi = createModelApi<ContactRow>('/contacts')
