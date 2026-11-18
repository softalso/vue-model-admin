/**
 * 字段 kind → 两处回调的映射（仅负责「数据契约」，不含模板渲染）：
 * 1. 表格列定义（宽度/省略/默认隐藏，单元格渲染走 ModelCell.vue）
 * 2. 搜索区控件（ProSearch 的能力：input / select / select-multiple / date-range）
 *
 * 表单控件由 ModelFormModal.vue 负责（相同 kind 映射），字段可按需用
 * formOptions / #field-xxx slot 覆盖，无需改这里。
 */
import type { TableColumnsType } from 'antdv-next'

import type { SearchField } from '@/c/pro-search/types'
import { loadedOptions, resolveFieldOptions } from './options'
import type { FieldDef, FieldKind } from './types'

/** 不参与搜索的 kind（file：文件内容/url 无搜索匹配意义） */
const NON_SEARCHABLE_KINDS: readonly FieldKind[] = ['avatar', 'image', 'json', 'file']

/** 字段是否可出现在表单（avatar/image/json 等媒体/嵌套字段不进表单；默认后端补全的 id/createdAt 声明 editable:false） */
export function isEditable(field: FieldDef): boolean {
  if (NON_SEARCHABLE_KINDS.includes(field.kind)) return field.editable ?? false
  return field.editable ?? true
}

/** 字段是否可搜索 */
export function isSearchable(field: FieldDef): boolean {
  if (NON_SEARCHABLE_KINDS.includes(field.kind)) return false
  return field.searchable ?? true
}

/** 默认列宽：按 kind 推算，字段声明 width 覆盖 */
const KIND_WIDTH: Partial<Record<FieldKind, number>> = {
  longtext: 220,
  money: 110,
  percent: 90,
  date: 110,
  datetime: 170,
  boolean: 90,
  avatar: 64,
  image: 80,
  json: 220,
  tag: 170,
  number: 100,
}

export function columnWidth(field: FieldDef): number {
  return field.width ?? KIND_WIDTH[field.kind] ?? 120
}

/** 列的省略策略：长文本/嵌套/短文本默认省略 + tooltip */
function columnEllipsis(field: FieldDef): boolean {
  return field.kind === 'longtext' || field.kind === 'json' || field.kind === 'text'
}

/**
 * 生成表格列定义。
 * 注意：单元格内容不在这里 render（引擎统一接管 bodyCell 并按其 kind 渲染），
 * 列定义只负责结构（title/width/ellipsis/对齐），避免列级渲染与表格级渲染打架。
 */
export function toColumns(fields: FieldDef[]): TableColumnsType {
  return fields.map((field) => ({
    title: field.label,
    dataIndex: field.prop,
    key: field.prop,
    width: columnWidth(field),
    ellipsis: columnEllipsis(field),
    align: field.kind === 'money' || field.kind === 'number' ? 'right' : 'left',
    // columnProps 全量透传：任意 antdv 列参数（fixed/sorter/filters/render/onCell...）
    // schema 声明覆盖上面的 kind 默认，无需在此枚举每种参数。
    ...field.columnProps,
  }))
}

/**
 * 生成搜索区字段（ProSearch 契约）：
 * - number/money/percent → input（后端按精确匹配，placeholder 提示）
 * - select/status/boolean → select（boolean 用通用「是否」选项）
 * - tag → select + mode multiple（任意命中）
 * - date/datetime → date-range（valueFormat 由 ProSearch 兜底 YYYY-MM-DD）
 */
export function toSearchFields(fields: FieldDef[]): SearchField[] {
  const result: SearchField[] = []
  for (const field of fields) {
    if (!isSearchable(field)) continue
    // searchOptions 直接并入（span 走顶层、props 展开进 props、type/request 等其余字段覆盖），
    // kind 默认 props 先打底 allowClear，字段声明的 props 覆盖之。
    const { props, type: explicitType, ...searchRest } = field.searchOptions ?? {}
    const base: SearchField = {
      field: field.prop,
      label: field.label,
      type: explicitType,
      props: { allowClear: true, ...props },
      ...searchRest,
    }
    // 远程选项统一源注入：字段声明了 optionsRequest（且搜索层没给独立的 searchOptions.request），
    // 就合成一个 request，走共享解析层（一次拉取、表单/表格同读一份数据）。
    // searchOptions.request 显式存在时优先，即"搜索层专用逃生口"。
    if (!base.request && field.optionsRequest) {
      base.request = () => {
        const p = resolveFieldOptions(field)
        return p ? p.then(() => loadedOptions(field) ?? []) : Promise.resolve([])
      }
    }
    switch (field.kind) {
      // searchOptions.type 显式声明时优先（例如 text 字段也想用 tree-select/cascader 搜索；
      // 若字段本就直接声明 type，??= 不会覆盖）
      case 'select':
      case 'status':
        base.type ??= 'select'
        base.options = field.options ?? []
        break
      case 'tag':
        base.type = 'select'
        base.options = field.options ?? []
        base.props = { ...base.props, mode: 'multiple' }
        break
      case 'boolean': {
        base.type = 'select'
        base.options = [
          { label: '是', value: 'true' },
          { label: '否', value: 'false' },
        ]
        break
      }
      case 'date':
      case 'datetime':
        base.type = 'date-range'
        if (field.kind === 'datetime') {
          base.props = { ...base.props, showTime: true, valueFormat: 'YYYY-MM-DD HH:mm:ss' }
        }
        break
      case 'number':
      case 'money':
      case 'percent':
        base.type ??= 'input'
        base.props = {
          ...base.props,
          placeholder: field.label,
          inputMode: 'numeric',
        }
        break
      default:
        base.type ??= 'input'
        base.placeholder = field.label
        break
    }
    result.push(base)
  }
  return result
}

/** 状态类 tag 颜色：基于值的常见语义自动映射，未知值兜底中性色 */
export function statusColor(value: unknown): string {
  const v = String(value)
  const positive = [
    'success',
    'complete',
    '完成',
    '启用',
    'active',
    'on',
    'published',
    'paid',
    'approved',
    '真',
    'true',
  ]
  const warning = ['pending', 'wait', '部分', 'draft', 'processing', '待审核', '待支付', '待发货']
  const danger = [
    'fail',
    'cancel',
    'reject',
    'block',
    '禁用',
    '停用',
    '已取消',
    'failed',
    'off',
    '过期',
  ]
  if (positive.includes(v)) return 'green'
  if (warning.some((w) => v.includes(w))) return 'orange'
  if (danger.some((d) => v.includes(d))) return 'red'
  return 'blue'
}
