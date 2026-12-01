/**
 * 提交 / 回填时的语义整理（不属于传输层）。
 *
 * - normalizeSearch：表单值 + 字段元数据 → 规范查询（Filter[]）
 * - normalizePayload：表单值 + 字段元数据 → 规范载荷（create 省略空值 / edit 显式空值 + toWire）
 * - toWire / fromWire：提交与回填的字段值双向转换
 *
 * 时间格式约定：字符串默认「控件产出即可下发」（不猜粒度）；仅当字段声明 wireFormat
 * 时才解析/重格式化。Date/dayjs 走 apiConfig.query.date/datetime 兜底。
 *
 * 注意：page / sort 是表格状态，不在这里产生；由请求层合并。
 */
import dayjs from 'dayjs'
import customParseFormat from 'dayjs/plugin/customParseFormat'

import type { FieldDef, FieldKind } from '@/models/types'
import { DATE_VALUE_FORMAT, DATETIME_VALUE_FORMAT } from '@/models/types'
import { apiConfig } from './config'
import { isBlank } from './core/query'
import type { EmptyPolicy, Filter, FilterOp, ListQuery, Scalar } from './core/types'

dayjs.extend(customParseFormat)

/** dayjs 对象的最小结构（避免把 dayjs 类型侵入 core） */
function isDayjsLike(value: unknown): value is { format: (pattern: string) => string } {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof (value as { format?: unknown }).format === 'function'
  )
}

/** 控件默认值格式：字段可经 formOptions.props.valueFormat 覆盖 */
function controlFormatOf(field: FieldDef): string {
  const override = field.formOptions?.props?.valueFormat
  if (typeof override === 'string' && override) return override
  return field.kind === 'date' ? DATE_VALUE_FORMAT : DATETIME_VALUE_FORMAT
}

/** Date / dayjs → 目标格式；字符串原样透传（默认「控件产出即可下发」） */
function formatTemporal(value: unknown, pattern: string): unknown {
  if (value instanceof Date) return dayjs(value).format(pattern)
  if (isDayjsLike(value)) return value.format(pattern)
  return value
}

/** 字符串按源格式解析后转目标格式；解析失败原样返回，避免静默改成错误时间 */
function convertTemporal(value: unknown, source: string | undefined, target: string): unknown {
  if (value instanceof Date) return dayjs(value).format(target)
  if (isDayjsLike(value)) return value.format(target)
  if (typeof value !== 'string') return value
  const strict = source ? dayjs(value, source, true) : dayjs(value)
  const parsed = strict.isValid() ? strict : dayjs(value)
  return parsed.isValid() ? parsed.format(target) : value
}

/**
 * 搜索值 → 过滤条件。
 * - 操作符：字段可用 searchOptions.op 显式声明；缺省按 kind 推断
 *   （date/datetime 的二元区间 → between；数组 → in；text/longtext → like；其余 → eq）
 * - 值先过 toWire：数字字符串转 number 等，与提交侧类型保持一致
 */
export function normalizeSearch(
  values: Record<string, unknown>,
  fields: FieldDef[],
): Pick<ListQuery, 'filters'> {
  const filters: Filter[] = []

  for (const field of fields) {
    const value = values[field.prop]
    // ProSearch 已在提交前清洗空值；这里再做一次是「防直连调用」的契约防御
    if (isBlank(value)) continue
    const filter = buildFilter(field, value, resolveOp(field, value))
    if (filter) filters.push(filter)
  }

  return { filters }
}

/** 过滤操作符解析：显式声明 > kind 推断（不再用「数组长度 2」笼统猜 between） */
function resolveOp(field: FieldDef, value: unknown): FilterOp {
  if (field.searchOptions?.op) return field.searchOptions.op
  if (field.kind === 'date' || field.kind === 'datetime') {
    return Array.isArray(value) && value.length === 2 ? 'between' : 'eq'
  }
  if (Array.isArray(value)) return 'in'
  if (field.kind === 'text' || field.kind === 'longtext') return 'like'
  return 'eq'
}

/** 取首个非空值（标量操作符收到数组时使用，避免把数组塞进 eq/ne/比较） */
function firstValue(value: unknown): unknown {
  return Array.isArray(value) ? value.find((item) => !isBlank(item)) : value
}

/** 把单个字段值编译成 Filter；值形状与 op 不匹配时退回等价语义，避免静默丢条件 */
function buildFilter(field: FieldDef, value: unknown, op: FilterOp): Filter | null {
  const wire = (item: unknown) => toWire(field, item) as Scalar

  switch (op) {
    case 'in': {
      const items = (Array.isArray(value) ? value : [value])
        .filter((item) => !isBlank(item))
        .map(wire)
        // toWire 对非法数字返回 null：丢弃这些项，避免产出 value: [null]
        .filter((item) => !isBlank(item))
      return items.length ? { field: field.prop, op: 'in', value: items } : null
    }
    case 'between': {
      const items = Array.isArray(value) ? value.filter((item) => !isBlank(item)) : []
      if (items.length !== 2) {
        return buildFilter(field, value, Array.isArray(value) ? 'in' : 'eq')
      }
      const wired = items.map(wire)
      // 任一端不是合法值（如非法数字）时整条区间条件丢弃
      if (wired.some((item) => isBlank(item))) return null
      return { field: field.prop, op: 'between', value: [wired[0], wired[1]] }
    }
    case 'like':
      return { field: field.prop, op: 'like', value: String(firstValue(value)) }
    default: {
      const wired = wire(firstValue(value))
      // 值非法（如非法数字）时不产出空条件
      return isBlank(wired) ? null : ({ field: field.prop, op, value: wired } as Filter)
    }
  }
}

/**
 * 字段值 → 线格式（显式扩展点）：
 * - 日期 / 日期时间：声明 wireFormat 时按控件格式解析后转线格式；否则字符串原样、Date/dayjs 走配置兜底
 * - 数字系：字符串数字转 number
 * - 布尔：'true'/'false' 字符串转 boolean（搜索下拉与提交载荷类型保持一致）
 * - 其余原样（不做隐式 camelCase ↔ snake_case 转换）
 */
export function toWire(field: FieldDef, value: unknown): unknown {
  switch (field.kind) {
    case 'date': {
      const target = field.wireFormat ?? apiConfig.query.date
      return field.wireFormat
        ? convertTemporal(value, controlFormatOf(field), target)
        : formatTemporal(value, target)
    }
    case 'datetime': {
      const target = field.wireFormat ?? apiConfig.query.datetime
      return field.wireFormat
        ? convertTemporal(value, controlFormatOf(field), target)
        : formatTemporal(value, target)
    }
    case 'number':
    case 'money':
    case 'percent': {
      if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value)
        return Number.isFinite(parsed) ? parsed : null
      }
      if (typeof value === 'number') return Number.isFinite(value) ? value : null
      return value
    }
    case 'boolean':
      if (value === 'true') return true
      if (value === 'false') return false
      return value
    default:
      return value
  }
}

/**
 * 线值 → 表单值（回填方向，与 toWire 对称）：
 * - 未声明 wireFormat：字符串原样（后端返回即可直接回填），Date/dayjs 格式化到控件格式
 * - 声明 wireFormat：按 wireFormat 解析，再格式化到控件格式；解析失败原样
 * - 其余 kind 原样（file/image 的 valueMode 由 FormUpload 自行解析）
 */
export function fromWire(field: FieldDef, value: unknown): unknown {
  if (field.kind !== 'date' && field.kind !== 'datetime') return value
  const target = controlFormatOf(field)
  if (field.wireFormat) return convertTemporal(value, field.wireFormat, target)
  return formatTemporal(value, target)
}

/** 批量回填：保留未知字段（effect 可能读非表单字段），只转换已知字段 */
export function fromWireRecord(
  record: Record<string, unknown>,
  fields: FieldDef[],
): Record<string, unknown> {
  const next = { ...record }
  for (const field of fields) {
    if (field.prop in next) next[field.prop] = fromWire(field, next[field.prop])
  }
  return next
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
