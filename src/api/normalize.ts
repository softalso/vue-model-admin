/**
 * 提交 / 回填时的语义整理（不属于传输层）。
 *
 * - normalizeSearch：表单值 + 字段元数据 → 规范查询（Filter[] + keyword）
 * - normalizePayload：表单值 + 字段元数据 → 规范载荷（create 省略空值 / edit 显式空值 + toWire）
 *
 * 注意：page / sort 是表格状态，不在这里产生；由请求层合并。
 */
import dayjs from 'dayjs'

import type { FieldDef, FieldKind } from '@/models/types'
import { apiConfig } from './config'
import { isBlank } from './core/query'
import type { EmptyPolicy, Filter, ListQuery, Scalar } from './core/types'

/**
 * 提交时语义整理：把搜索表单值转成显式过滤条件。
 * - 多选 / tag → in；长度 2 的非 tag 数组（区间选择器）→ between
 * - text / longtext → like；其余 → eq
 */
export function normalizeSearch(
  values: Record<string, unknown>,
  fields: FieldDef[],
): Pick<ListQuery, 'filters' | 'keyword'> {
  const filters: Filter[] = []
  let keyword: string | undefined

  for (const field of fields) {
    const value = values[field.prop]
    if (isBlank(value)) continue

    if (field.prop === 'keyword') {
      keyword = String(value)
      continue
    }

    if (Array.isArray(value)) {
      const items = value.filter((item) => !isBlank(item))
      if (items.length === 0) continue
      if (field.kind !== 'tag' && items.length === 2) {
        filters.push({
          field: field.prop,
          op: 'between',
          value: [items[0] as Scalar, items[1] as Scalar],
        })
      } else {
        filters.push({ field: field.prop, op: 'in', value: items as Scalar[] })
      }
      continue
    }

    if (field.kind === 'text' || field.kind === 'longtext') {
      filters.push({ field: field.prop, op: 'like', value: String(value) })
    } else {
      filters.push({ field: field.prop, op: 'eq', value: value as Scalar })
    }
  }

  return { filters, keyword }
}

/** 时间值 → 配置格式：Date / dayjs 对象格式化，字符串原样透传（控件已按 valueFormat 产出） */
function formatTemporal(value: unknown, pattern: string): unknown {
  if (value instanceof Date) return dayjs(value).format(pattern)
  if (
    value &&
    typeof value === 'object' &&
    typeof (value as { format?: unknown }).format === 'function'
  ) {
    return (value as { format: (p?: string) => string }).format(pattern)
  }
  return value
}

/**
 * 字段值 → 线格式（显式扩展点）：
 * - 日期 / 日期时间：格式化到配置格式
 * - 数字系：字符串数字转 number
 * - 其余原样（不做隐式 camelCase ↔ snake_case 转换）
 */
export function toWire(field: FieldDef, value: unknown): unknown {
  switch (field.kind) {
    case 'date':
      return formatTemporal(value, apiConfig.query.date)
    case 'datetime':
      return formatTemporal(value, apiConfig.query.datetime)
    case 'number':
    case 'money':
    case 'percent':
      return typeof value === 'string' && value.trim() !== '' ? Number(value) : value
    default:
      return value
  }
}

/** 编辑态清空字段的显式空值：按 kind 给出后端可识别的空 */
function emptyFor(kind: FieldKind, policy: EmptyPolicy): unknown {
  if (policy === 'null') return null
  if (policy === 'empty-string') return ''
  if (kind === 'text' || kind === 'longtext') return ''
  if (kind === 'tag') return []
  if (kind === 'boolean') return false
  return null
}

export interface PayloadOptions {
  mode: 'create' | 'edit'
  /** 空值策略，缺省取全局配置（mock 默认 omit） */
  empty?: EmptyPolicy
}

/**
 * 请求时载荷整理：
 * - create：空值省略，交给后端默认值
 * - edit：空值显式提交（''/[]/false/null），避免 merge 型更新留下旧值
 * - 0 / false / 非空数组是有效值，与「空值」严格区分
 */
export function normalizePayload(
  values: Record<string, unknown>,
  fields: FieldDef[],
  options: PayloadOptions,
): Record<string, unknown> {
  const policy = options.empty ?? apiConfig.body.empty
  const payload: Record<string, unknown> = {}

  for (const field of fields) {
    const value = values[field.prop]
    if (isBlank(value)) {
      if (options.mode === 'create' && policy === 'omit') continue
      payload[field.prop] = emptyFor(field.kind, policy)
      continue
    }
    payload[field.prop] = toWire(field, value)
  }

  return payload
}
