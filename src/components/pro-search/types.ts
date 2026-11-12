import type { Rule } from 'antdv-next'

/** 查询区字段类型 */
export type SearchFieldType = 'input' | 'select' | 'date-range'

/** 下拉选项 */
export interface SelectOption {
  label: string
  value: string | number
}

/**
 * 查询区字段定义：规则驱动，ProSearch 根据 type 渲染对应 a-form-item + 控件。
 *
 * 注意：label / placeholder 等文案由页面传入 t() 后的值（组件本身不主动做 i18n）。
 */
export interface SearchField {
  /** 字段名，同时作为 form 的 model key 与查询参数 key */
  field: string
  /** 标签文案（页面自行 t() 后传入） */
  label: string
  /** 控件类型 */
  type?: SearchFieldType
  /** 栅格占位，默认 8（一行 3 个） */
  span?: number
  /** 静态下拉选项（type=select 时） */
  options?: SelectOption[]
  /**
   * 异步加载下拉选项（type=select 时）。
   * 传入后优先于此请求结果，忽略 options；组件挂载时调用一次。
   */
  request?: () => Promise<SelectOption[]>
  /** 占位文案（页面自行 t() 后传入） */
  placeholder?: string
  /** 透传给具体控件的 props，例如 { allowClear, showSearch } */
  props?: Record<string, unknown>
  /** 校验规则透传给 a-form-item */
  rules?: Rule[]
  /** 隐藏该字段（保留值，用于联动） */
  hidden?: boolean
}

/** ProSearch 暴露的方法（通过模板 ref 调用） */
export interface ProSearchExpose {
  /** 校验并取回当前查询值（含空值） */
  validate: () => Promise<Record<string, unknown>>
  /** 取回当前查询值（不校验） */
  getValues: () => Record<string, unknown>
  /** 重置表单到初始值 */
  resetFields: () => void
  /** 批量设置表单值（回填） */
  setFieldsValue: (values: Record<string, unknown>) => void
}
