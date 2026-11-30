/**
 * 查询协议编译与编码。
 *
 * 职责边界：
 * - compileRequest：规范查询 → { params, body? }，是 table / http 的统一入口
 * - compileListQuery：把规范化 ListQuery 编译成目标后端方言（分页词汇/排序词汇/字段名）
 * - encodeQuery：把扁平键值对编码成 URLSearchParams（数组格式、布尔格式、日期保持字符串）
 *
 * 这里只认 ListQuery / QueryParams，不认识表格、表单、业务字段。
 */
import type {
  ApiConfig,
  CompareOp,
  CompiledQuery,
  Filter,
  ListQuery,
  PageInput,
  QueryParams,
  Scalar,
  SortInput,
} from './types'

/** 空值判断：与「假值」分离，0 / false / 非空数组都是有效值；字符串按 trim 结果判空 */
export function isBlank(value: unknown): boolean {
  if (value === undefined || value === null) return true
  if (typeof value === 'string') return value.trim() === ''
  if (Array.isArray(value)) return value.length === 0 || value.every((item) => isBlank(item))
  return false
}

/** 布尔按后端习惯输出 true/false 或 1/0 */
function encodeBoolean(value: boolean, config: ApiConfig): string {
  if (config.query.boolean === '1-0') return value ? '1' : '0'
  return value ? 'true' : 'false'
}

/** 标量转字符串（布尔按配置，其余 String） */
export function encodeScalar(value: Scalar, config: ApiConfig): string {
  return typeof value === 'boolean' ? encodeBoolean(value, config) : String(value)
}

/** 分页编译：pageIndex（1 基）/ page（0 基）/ offset+limit / 自定义 */
export function compilePagination(
  mode: ApiConfig['query']['pagination'],
  page: PageInput,
): QueryParams {
  switch (mode) {
    case 'pageIndex':
      return { pageIndex: page.index, pageSize: page.size }
    case 'page':
      return { page: page.index - 1, size: page.size }
    case 'offset':
      return { offset: (page.index - 1) * page.size, limit: page.size }
    default:
      return mode(page)
  }
}

/** 排序编译：sortTag/sortDir（取首个）/ sort=field,desc / ordering=-field */
export function compileSort(mode: ApiConfig['query']['sort'], sort: SortInput[]): QueryParams {
  if (!sort.length) return {}
  switch (mode) {
    case 'sortTag':
      return { sortTag: sort[0].field, sortDir: sort[0].order }
    case 'sort':
      return { sort: sort.map((item) => `${item.field},${item.order}`) }
    case 'ordering':
      return {
        ordering: sort.map((item) => (item.order === 'desc' ? `-${item.field}` : item.field)),
      }
    default:
      return mode(sort)
  }
}

/** 字段过滤编译：eq/like 走同名参数；in 保留数组交给编码层；between 走区间策略 */
export function compileFilters(filters: Filter[], config: ApiConfig): QueryParams {
  const strategy = config.query.filters
  // 自定义条件形态（如条件数组）：完全交给策略函数，返回值参与平铺合并
  if (typeof strategy === 'function') return strategy(filters, config)

  const params: QueryParams = {}
  for (const filter of filters) {
    switch (filter.op) {
      case 'eq':
        params[filter.field] = filter.value
        break
      case 'like':
        params[filter.field] = filter.value
        break
      case 'in':
        params[filter.field] = filter.value
        break
      case 'between':
        if (config.query.range === 'repeat') {
          params[filter.field] = filter.value
        } else {
          Object.assign(params, config.query.range(filter.field, filter.value))
        }
        break
      case 'ne':
      case 'gt':
      case 'gte':
      case 'lt':
      case 'lte':
        Object.assign(params, compileCompare(filter, config))
        break
    }
  }
  return params
}

/** 比较过滤编译：suffix → field__gte；函数 → 后端专属键名 */
function compileCompare(
  filter: { field: string; op: CompareOp; value: Scalar },
  config: ApiConfig,
): QueryParams {
  if (config.query.compare === 'suffix') {
    return { [`${filter.field}__${filter.op}`]: filter.value }
  }
  return config.query.compare(filter.field, filter.op, filter.value)
}

/** 规范查询 → 扁平参数：关键字 + 过滤 + 分页 + 排序 */
export function compileListQuery(query: ListQuery, config: ApiConfig): QueryParams {
  const params: QueryParams = {}
  if (query.keyword) params[config.query.keyword] = query.keyword
  Object.assign(params, compileFilters(query.filters ?? [], config))
  if (query.page) Object.assign(params, compilePagination(config.query.pagination, query.page))
  if (query.sort?.length) Object.assign(params, compileSort(config.query.sort, query.sort))
  return params
}

/**
 * 规范查询 → 最终请求：{ params, body? }。
 * - 配置了 query.compile：完全交给它（filters / 分页 / 排序 / keyword 都不再执行）；
 * - 否则：走默认 compileListQuery 得到扁平 params，无独立 body。
 * 参数放 URL 还是 body 由 RequestOptions.queryPlacement 决定；
 * compile 返回的 params 恒走 URL、body 恒走请求体。
 */
export function compileRequest(query: ListQuery, config: ApiConfig): CompiledQuery {
  if (config.query.compile) {
    const compiled = config.query.compile(query, config)
    return { params: compiled.params ?? {}, body: compiled.body }
  }
  return { params: compileListQuery(query, config) }
}

/** 数组按配置展开：repeat 重复键 / comma 逗号拼接 / bracket 方括号键 */
function appendArray(search: URLSearchParams, key: string, values: unknown[], config: ApiConfig) {
  const format = config.query.arrayFormat
  if (format === 'comma') {
    search.append(key, values.map((item) => encodeScalar(item as Scalar, config)).join(','))
    return
  }
  const paramKey = format === 'bracket' ? `${key}[]` : key
  for (const item of values) {
    if (isBlank(item)) continue
    search.append(paramKey, encodeScalar(item as Scalar, config))
  }
}

/** 扁平参数 → URLSearchParams（空值默认不发，数组按 arrayFormat 展开） */
export function encodeQuery(params: QueryParams, config: ApiConfig): URLSearchParams {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (isBlank(value)) continue
    if (Array.isArray(value)) {
      appendArray(search, key, value, config)
      continue
    }
    if (typeof value === 'boolean') {
      search.append(key, encodeBoolean(value, config))
      continue
    }
    if (typeof value === 'object') {
      // 嵌套对象不属于规范查询；保留 JSON 兜底，避免静默丢参
      search.append(key, JSON.stringify(value))
      continue
    }
    search.append(key, String(value))
  }
  return search
}
