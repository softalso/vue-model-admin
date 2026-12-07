/**
 * 传输层核心类型（收敛版设计见 docs/api-integration-design-v2-2026-11-26.md）。
 *
 * 分层约定：
 * - 提交 / 回填：产出 ListQuery / Payload（见 src/api/normalize.ts）
 * - 请求发起：把规范模型编译成后端方言（见 src/api/table.ts、core/query.ts）
 * - 传输：只做编码、鉴权、取消、重试、错误归一（见 core/http.ts）
 *
 * 本文件只描述差异，不描述业务：table/表单/上传全部复用同一份 ApiConfig。
 */
import type { AxiosProgressEvent, AxiosRequestConfig } from 'axios'

/** 查询标量：过滤值只允许这三种可序列化类型 */
export type Scalar = string | number | boolean

/** 页码从 1 开始（与 UI 语义一致），是否减 1 由配置决定 */
export type PageInput = { index: number; size: number }

export type SortInput = { field: string; order: 'asc' | 'desc' }

/** 比较类操作符：结构化比较过滤 */
export type CompareOp = 'ne' | 'gt' | 'gte' | 'lt' | 'lte'

/** 字段级过滤：显式表达 eq/ne/比较/in/like/between，不再靠「同键重复两次」猜语义 */
export type Filter =
  | { field: string; op: 'eq'; value: Scalar }
  | { field: string; op: CompareOp; value: Scalar }
  | { field: string; op: 'in'; value: Scalar[] }
  | { field: string; op: 'like'; value: string }
  | { field: string; op: 'between'; value: [Scalar, Scalar] }

/** 过滤操作符全集（normalize 推断与字段级 searchOptions.op 声明共用） */
export type FilterOp = Filter['op']

/** 规范化查询模型：可序列化、可存 URL、可跨组件复用 */
export type ListQuery = {
  page?: PageInput
  sort?: SortInput[]
  keyword?: string
  filters?: Filter[]
}

/** 协议编译产物：扁平键值对，编码交给 encodeQuery */
export type QueryParams = Record<string, unknown>

/**
 * 查询编译的最终产物：URL 参数 + 可选请求体。
 * - 未配置 compile 时只有 params（无 body），由请求的 queryPlacement 决定整体放 URL 还是 body；
 * - 配置了 compile 时，params 始终是 URL 参数、body 始终是请求体，两者互不覆盖。
 */
export interface CompiledQuery {
  params: QueryParams
  body?: unknown
}

/** 多值序列化策略：repeat = tags=a&tags=b；comma = tags=a,b；bracket = tags[]=a&tags[]=b */
export type ArrayFormat = 'repeat' | 'comma' | 'bracket'

/** 分页词汇：pageIndex = 当前 mock；page = Spring（0 基）；offset = skip/limit */
export type PaginationMode = 'pageIndex' | 'page' | 'offset' | ((page: PageInput) => QueryParams)

/** 排序词汇：sortTag/sortDir（mock）、sort=field,desc（Spring）、ordering=-field（DRF） */
export type SortMode = 'sortTag' | 'sort' | 'ordering' | ((sort: SortInput[]) => QueryParams)

/** 区间词汇：repeat 为默认（field=a&field=b），其余走后端专属函数（如 fieldFrom/fieldTo） */
export type RangeMode = 'repeat' | ((field: string, range: [Scalar, Scalar]) => QueryParams)

/** 比较词汇：suffix = field__gte=10；函数 = 后端专属键名（如 fieldGte / field_gte） */
export type CompareMode = 'suffix' | ((field: string, op: CompareOp, value: Scalar) => QueryParams)

export type QueryConfig = {
  arrayFormat: ArrayFormat
  pagination: PaginationMode
  sort: SortMode
  range: RangeMode
  /** 比较词汇：suffix = field__gte=10；函数 = 后端专属键名 */
  compare: CompareMode
  /** 全文关键字参数名（q / keyword / search） */
  keyword: string
  boolean: 'true-false' | '1-0'
  /** 纯日期格式（YYYY-MM-DD） */
  date: string
  /** 日期时间格式（ISO-8601） */
  datetime: string
  /** 批量删除 id 列表格式；mock 用 comma，Spring 等可用 repeat */
  idsFormat: 'comma' | 'repeat'
  /**
   * 过滤条件的最终形态。
   * - 'flat'（默认）：{ [field]: value }，condition 语义交由后端按字段类型推断；
   * - 函数：自定义结构（如条件数组 [{ name, condition, valueList }]、嵌套对象等），
   *   返回值会与分页 / 排序参数平铺合并。
   * 仅想改「条件结构」时用这里；整个请求体都要自定义时用 compile。
   */
  filters: 'flat' | ((filters: Filter[], config: ApiConfig) => QueryParams)
  /**
   * 总逃生口：彻底接管 ListQuery → 最终请求。
   *
   * ⚠️ 一旦提供此函数，filters / pagination / sort / keyword 细粒度编译全部失效，
   * 你必须自己处理这四样，漏一个就废一个功能：
   *   - keyword → 全文搜索框（漏了搜索无反应）
   *   - page    → 分页（漏了永远第 1 页 / 固定条数）
   *   - sort    → 列排序（漏了点列头无效）
   *   - filters → 筛选条件（漏了筛选全失效）
   * 若只是想改「条件结构」，优先用上面的 filters 钩子，别用这个。
   */
  compile?: (query: ListQuery, config: ApiConfig) => CompiledQuery
}

export type BodyType = 'json' | 'form' | 'multipart'

/** 空值策略：omit = 不发；null = null；empty-string = '' */
export type EmptyPolicy = 'omit' | 'null' | 'empty-string'

export type BodyConfig = {
  type: BodyType
  empty: EmptyPolicy
}

/** 响应解包规则：不同后端只在配置里描述差异 */
export type ResponseConfig = {
  /** 单对象解包（默认 body.data ?? body） */
  unwrap?: (raw: unknown) => unknown
  /** 列表解包（仅列表请求调用，默认 rows/total） */
  paginate?: (raw: unknown) => { rows: unknown[]; total: number }
  /** 业务错误探测（HTTP 200 + 业务码的后端在此返回非空） */
  businessError?: (raw: unknown) => { code: unknown; message: string } | null
}

export type AuthConfig = {
  type: 'bearer' | 'cookie' | 'none'
  tokenKey?: string
}

export type ApiConfig = {
  baseURL: string
  timeout: number
  query: QueryConfig
  body: BodyConfig
  response: ResponseConfig
  auth: AuthConfig
  headers?: Record<string, string>
}

/** 配置覆盖：全局默认 → 环境 preset → 单请求覆盖，逐 section 浅合并 */
export type ApiConfigOverride = {
  baseURL?: string
  timeout?: number
  query?: Partial<QueryConfig>
  body?: Partial<BodyConfig>
  response?: ResponseConfig
  auth?: Partial<AuthConfig>
  headers?: Record<string, string>
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS'

/** 单请求逃生口：任何特殊接口都通过这里覆盖，不被迫改 core */
export interface RequestOptions {
  method?: HttpMethod
  url: string
  /** 规范化查询（自动编译分页/排序/过滤） */
  query?: ListQuery
  /**
   * 查询编译结果的放置位置（仅在提供 query 时生效）：
   * - 'query'（默认）：编译出的 params 编码进 URL；
   * - 'body'：未配置 query.compile 时整份扁平结果作为请求体；
   *   配置了 query.compile 时 params 仍进 URL、body 进请求体。
   * GET/HEAD 与 body 同时出现会被视为配置错误（请求前抛 ApiError）。
   */
  queryPlacement?: 'query' | 'body'
  /** 已编译的扁平参数（与 query 合并，query 优先） */
  params?: QueryParams
  body?: unknown
  bodyType?: BodyType
  /** 单请求配置覆盖（数组格式/编码方式/解包规则等） */
  config?: ApiConfigOverride
  headers?: Record<string, string>
  timeout?: number
  signal?: AbortSignal
  /** 取消键：同键新请求会 abort 旧请求（列表 latest-wins） */
  cancelKey?: string
  /** 不弹错误提示（取消类请求默认静默） */
  silent?: boolean
  /** 跳过 401 自动续期（登录/刷新等认证入口使用，避免递归刷新） */
  skipAuthRefresh?: boolean
  /** 跳过 403 后的权限同步（/auth/me 等同步入口使用，避免递归） */
  skipPermissionRefresh?: boolean
  /** 重试次数：true = 默认 2 次，false = 不重试，数字 = 指定次数 */
  retry?: boolean | number
  /** 返回完整 AxiosResponse（逃生口） */
  raw?: boolean
  /** 期望的回包形态：list 走 paginate，data 空响应视为契约错误 */
  expected?: 'data' | 'list' | 'none'
  responseType?: AxiosRequestConfig['responseType']
  onUploadProgress?: (event: AxiosProgressEvent) => void
  /** 幂等键：写请求重试时带上，避免重复创建 */
  idempotencyKey?: string
}

/** 列表统一出参：行数组 + 过滤后总数（服务端分页） */
export interface PageResult<T> {
  rows: T[]
  total: number
}

export type ApiErrorKind =
  'network' | 'timeout' | 'canceled' | 'http' | 'business' | 'validation' | 'contract' | 'unknown'
