/**
 * 模型 schema 公共字段工厂：把高频字段声明收敛到一处，各模型引用复用。
 * label 直填中文（引擎统一经 t() 透传，i18n 缺 key 时原样返回；后续要做完整英文时
 * 把这里的中文换成 i18n key 即可，一行改动全局生效）。
 */
import type { FieldDef } from './types'

/** 主键：不可编辑、不进搜索。options 可叠加列配置（如固定列 fixed） */
export const idField = (label = 'ID', options?: Partial<FieldDef>): FieldDef => ({
  prop: 'id',
  label,
  kind: 'number',
  editable: false,
  searchable: false,
  width: 64,
  ...options,
})

/** 创建时间：后端默认值，不可编辑、不进搜索 */
export const createdAtField = (label = '创建时间'): FieldDef => ({
  prop: 'createdAt',
  label,
  kind: 'datetime',
  editable: false,
  searchable: false,
  hidden: true,
})

/** 启用状态（active/inactive） */
export const statusField = (label = '状态'): FieldDef => ({
  prop: 'status',
  label,
  kind: 'status',
  options: [
    { label: '启用', value: 'active', color: 'green' },
    { label: '停用', value: 'inactive' },
  ],
})

/** 性别单选 */
export const genderField = (label = '性别'): FieldDef => ({
  prop: 'gender',
  label,
  kind: 'select',
  options: [
    { label: '男', value: 'male' },
    { label: '女', value: 'female' },
    { label: '未知', value: 'unknown' },
  ],
})

/** 头像：只读展示（URL 由种子给定） */
export const avatarField = (label = '头像', hidden = false): FieldDef => ({
  prop: 'avatar',
  label,
  kind: 'avatar',
  width: 72,
  hidden,
})

/** 布尔开关字段 */
export const boolField = (prop: string, label: string): FieldDef => ({
  prop,
  label,
  kind: 'boolean',
})

/** 标签多选字段 */
export const tagField = (prop: string, label: string, options: FieldDef['options']): FieldDef => ({
  prop,
  label,
  kind: 'tag',
  options,
})

/** 长文本备注字段 */
export const remarkField = (label = '备注'): FieldDef => ({
  prop: 'remark',
  label,
  kind: 'longtext',
  hidden: true,
})

/** 短文本字段 */
export const textField = (prop: string, label: string, options?: Partial<FieldDef>): FieldDef => ({
  prop,
  label,
  kind: 'text',
  ...options,
})
