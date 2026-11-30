import type { ComputedRef, Ref } from 'vue'
import { computed, ref } from 'vue'

import { ApiError } from '@/api/core/errors'
import type { ListQuery, SortInput } from '@/api/core/types'
import { normalizeSearch } from '@/api/normalize'
import type { FieldDef } from '@/models/types'

/** 行唯一键：antd 表格 rowKey 的可选类型（number 常用于序号型主键） */
export type RowKey = string | number

/** 后端统一响应：data 为行数据数组，limit 为过滤后的总数（服务端分页） */
export interface ListResult<T> {
  data: T[]
  limit: number
}

/** 后端分页参数约定：pageIndex 从 1 开始 */
export interface PageQuery {
  pageIndex: number
  pageSize: number
}

/** 默认请求入参：查询条件 + 内嵌 page 分页对象（knorr_portal 约定） */
export interface DefaultCrudParams extends Record<string, unknown> {
  page: PageQuery
}

/**
 * 出参构建器（可选适配）：整体接管「查询条件 + 分页参数」的拼接。
 * 换后端时在此定义平铺/嵌套/页码基数等差异，模板内部零改动。
 * 返回类型 TParams 须与 request 入参类型一致（见 useCrudTable 第二泛型）。
 */
export type BuildParams<TParams = DefaultCrudParams> = (
  query: Record<string, unknown>,
  pageIndex: number,
  pageSize: number,
  /** 当前排序（规范模型）；旧三参实现仍兼容，忽略即不带排序 */
  sort: SortInput[],
) => TParams

/**
 * 请求函数签名：查询条件(含分页) → 任意回包（Promise<unknown>）。
 * 返回形状不再被模板硬编码：默认白名单探测 data/rows/list + limit/total/count，
 * 更特殊形状由 parseResponse 收口解析为 ListResult。页面可声明精确入参/返回类型，
 * 作为 unknown 的窄化均可赋值。
 */
export type CrudRequest<TParams = DefaultCrudParams> = (params: TParams) => Promise<unknown>

export interface UseCrudTableOptions<Row, TParams = DefaultCrudParams> {
  /** 请求函数（必填）：获取列表数据（入参形状由 buildParams 决定） */
  request: CrudRequest<TParams>
  /**
   * 出参构建器（可选）。默认 = 现状形状：{ ...查询条件, page: { pageIndex, pageSize } }。
   * 不传时保持既有契约；换后端时用第二泛型声明入参形状：
   * useCrudTable<Row, MyParams>({ buildParams: (q, i, s): MyParams => ..., request: (p: MyParams) => ... })
   */
  buildParams?: BuildParams<TParams>
  /**
   * 回包解析器（可选）。默认白名单智能探测：
   * 行组 = res 本身（数组）/ data / rows / list，数量 = limit / total / count；
   * 严格按顺序取第一个「类型正确」的候选，无命中仅行数为空、不猜字段。
   * 外包壳或更特殊字段名，写这个函数自定义即可。
   */
  parseResponse?: (res: unknown) => ListResult<Row>
  /** 行唯一键，用于勾选与 rowKey 绑定 */
  rowKey?: string | ((record: Row) => RowKey)
  /** 默认分页大小 */
  pageSize?: number
  /** 每页条数选项 */
  pageSizeOptions?: number[]
}

/** 查询条件类型：与搜索表单字段一一对应 */
type SearchParams = Record<string, unknown>

/** 白名单行数据字段候选（按声明顺序取第一个「数组」，宁缺毋滥） */
const ROW_FIELDS = ['data', 'rows', 'list'] as const

/** 白名单总数候选（按声明顺序取第一个「数字」，取不到回退行组长度） */
const COUNT_FIELDS = ['limit', 'total', 'count'] as const

/**
 * 默认回包解析：白名单智能探测。
 * - res 本身就是数组 → { data: res, limit: res.length }
 * - 对象 → 依次取 data/rows/list 中第一个「数组」字段为行组；总数依次取
 *   limit/total/count 中第一个「数字」字段，无则取行组长度
 * - 均无命中 → undefined（由调用方回退空，绝不猜字段）
 */
function detectListResult(res: unknown): ListResult<unknown> | undefined {
  if (Array.isArray(res)) {
    return { data: res, limit: res.length }
  }
  if (res === null || typeof res !== 'object') return undefined
  const record = res as Record<string, unknown>
  for (const field of ROW_FIELDS) {
    const rows = record[field]
    if (Array.isArray(rows)) {
      const count = COUNT_FIELDS.map((f) => record[f]).find(
        (v): v is number => typeof v === 'number',
      )
      return { data: rows, limit: count ?? rows.length }
    }
  }
  return undefined
}

/**
 * 默认回包解析器（可复用）：白名单探测 + 失败回退空。
 * 页面自定义 parse-response 时若只想补「额外字段」，可先调用本函数处理常规形态。
 */
export function parseListResponse(res: unknown): ListResult<unknown> {
  return detectListResult(res) ?? { data: [], limit: 0 }
}

export interface UseCrudTableReturn<Row> {
  /** 表格行数据 */
  dataSource: Ref<Row[]>
  /** 加载中状态 */
  loading: Ref<boolean>
  /** 总数 */
  total: Ref<number>
  /** 当前页码（从 1 开始） */
  pageIndex: Ref<number>
  /** 每页条数 */
  pageSize: Ref<number>
  /** 每页条数选项 */
  pageSizeOptions: Ref<number[]>
  /** 勾选的 key 集合（受控于组件外部） */
  selectedRowKeys: Ref<RowKey[]>
  /** 是否勾选了任意行 */
  hasSelection: ComputedRef<boolean>
  /** 勾选数量 */
  selectionCount: ComputedRef<number>
  /** 最后一次实际执行的查询条件快照 */
  lastQuery: Readonly<Ref<SearchParams>>
  /** 触发表格初始加载（页面进入后调用一次） */
  load: () => Promise<void>
  /** 查询：接收搜索表单值，清空勾选、重置页码为 1 后拉取 */
  search: (params?: SearchParams) => Promise<void>
  /** 重置：清空查询条件与勾选，页码回 1 并重查 */
  reset: () => Promise<void>
  /** 翻页：页码变化（current 从 1 开始） */
  onPageChange: (current: number) => Promise<void>
  /** 每页条数变化 */
  onPageSizeChange: (size: number) => Promise<void>
  /** 手动触发当前页刷新（如删除后） */
  refresh: () => Promise<void>
  /** 当前排序（规范模型，经 buildParams 第 4 参带入请求） */
  sort: Readonly<Ref<SortInput[]>>
  /** 列排序变化：更新排序、页码回 1 并重查（空数组 = 取消排序） */
  onSortChange: (sort: SortInput[]) => Promise<void>
  /** 清空勾选 */
  clearSelection: () => void
  /** 构建当前查询参数（经出参适配器；供 request 拼接或页面自定义调用） */
  buildParams: () => unknown
}

/**
 * 表格 CRUD 数据流组合式函数。
 *
 * 职责：
 * 1. 分页状态管理（pageIndex/pageSize/total）与请求拼接 page 参数；
 * 2. 查询/重置/翻页/刷新四类触发入口，全部收敛为一次 request 调用；
 * 3. 勾选状态（selectedRowKeys）供表格 rowSelection 受控使用，跨页保留 key。
 *
 * 与后端契约（默认）：request 收到 { ...查询条件, page: { pageIndex, pageSize } }，
 * 返回 { data, limit }；分页由服务端完成，前端只展示。
 * 换后端时通过 buildParams / parseResponse 适配出参形状与回包解析，内部零改动。
 */
export function useCrudTable<Row, TParams = DefaultCrudParams>(
  options: UseCrudTableOptions<Row, TParams>,
): UseCrudTableReturn<Row> {
  const { request, buildParams: buildParamsOption, parseResponse } = options

  const dataSource = ref<Row[]>([]) as Ref<Row[]>
  const loading = ref(false)
  const total = ref(0)
  const pageIndex = ref(1)
  const pageSize = ref(options.pageSize ?? 20)
  const pageSizeOptions = ref<number[]>(options.pageSizeOptions ?? [10, 20, 50, 100])
  const selectedRowKeys = ref<RowKey[]>([])
  const lastQuery = ref<SearchParams>({})

  /** 当前实际生效的查询条件基（不含 page） */
  const queryBase = ref<SearchParams>({})

  /** 当前排序：与分页同级，翻页/搜索/刷新都保留（reset 也不清，与 pageSize 行为一致） */
  const sort = ref<SortInput[]>([])

  const hasSelection = computed(() => selectedRowKeys.value.length > 0)
  const selectionCount = computed(() => selectedRowKeys.value.length)

  /** 默认出参构建器：knorr_portal 约定 { ...查询条件, page: { pageIndex, pageSize } } */
  const defaultBuildParams: BuildParams<TParams> = (query, pi, ps) =>
    ({ ...query, page: { pageIndex: pi, pageSize: ps } }) as TParams
  const buildParamsImpl = buildParamsOption ?? defaultBuildParams

  /** 默认回包解析器：白名单探测 + 回退空；unknown[] → Row[] 由断言收窄（真实结构即行数组） */
  const defaultParseResponse = (res: unknown): ListResult<Row> =>
    parseListResponse(res) as ListResult<Row>
  const parseResponseImpl = parseResponse ?? defaultParseResponse

  /** 拼接请求参数：查询条件 + 分页 + 排序（经出参适配器） */
  function buildParams(): TParams {
    return buildParamsImpl(queryBase.value, pageIndex.value, pageSize.value, sort.value)
  }

  /** 请求序号：快速翻页/连续搜索时只认最后一次结果（latest-wins） */
  let runSeq = 0

  /** 唯一的数据入口：按当前状态发请求并回填 */
  async function run(): Promise<void> {
    const seq = ++runSeq
    loading.value = true
    try {
      const res = await request(buildParams())
      if (seq !== runSeq) return
      const list = parseResponseImpl(res)
      dataSource.value = list.data
      total.value = list.limit
    } catch (error) {
      // 过期请求的失败静默丢弃；最新请求的业务/网络失败已由传输层统一提示，
      // 这里不再上抛，避免 void load() 等火并遗忘调用产生未处理 rejection（设计 §8.3）。
      // 非 ApiError 属程序错误，继续抛出以便暴露。
      if (seq === runSeq && !(error instanceof ApiError)) throw error
    } finally {
      if (seq === runSeq) loading.value = false
    }
  }

  /** 触发表格初始加载（页面挂载后调用一次） */
  async function load(): Promise<void> {
    await run()
  }

  /** 查询：记录条件、清空勾选、页码回 1、重新拉取 */
  async function search(params?: SearchParams): Promise<void> {
    queryBase.value = params ?? lastQuery.value
    lastQuery.value = queryBase.value
    // 换视图后上一批勾选已不属于当前结果，必须清空（CQ-08）
    selectedRowKeys.value = []
    pageIndex.value = 1
    await run()
  }

  /** 重置：清空条件与勾选、页码回 1 后重查 */
  async function reset(): Promise<void> {
    queryBase.value = {}
    lastQuery.value = {}
    selectedRowKeys.value = []
    pageIndex.value = 1
    await run()
  }

  /** 翻页 */
  async function onPageChange(current: number): Promise<void> {
    pageIndex.value = current
    await run()
  }

  /** 每页条数变化：回到第一页重新拉 */
  async function onPageSizeChange(size: number): Promise<void> {
    pageSize.value = size
    pageIndex.value = 1
    await run()
  }

  /** 列排序变化：记录排序、页码回 1、重新拉取 */
  async function onSortChange(next: SortInput[]): Promise<void> {
    sort.value = next
    pageIndex.value = 1
    await run()
  }

  /** 当前页刷新（数据变更后） */
  async function refresh(): Promise<void> {
    await run()
  }

  /** 清空勾选 */
  function clearSelection(): void {
    selectedRowKeys.value = []
  }

  return {
    dataSource,
    loading,
    total,
    pageIndex,
    pageSize,
    pageSizeOptions,
    selectedRowKeys,
    hasSelection,
    selectionCount,
    lastQuery,
    load,
    search,
    reset,
    onPageChange,
    onPageSizeChange,
    refresh,
    sort,
    onSortChange,
    clearSelection,
    buildParams,
  }
}

/**
 * 规范查询出参构建器：模型字段元数据 → ListQuery（filters + page + sort）。
 * 供走 createTableApi 的页面显式接入；旧默认嵌套 page 形状保留至迁移完成（设计附录 A / §9.1）。
 */
export function createListQueryParams(fields: FieldDef[]): BuildParams<ListQuery> {
  return (query, pageIndex, pageSize, sort) => ({
    ...normalizeSearch(query, fields),
    page: { index: pageIndex, size: pageSize },
    ...(sort.length ? { sort } : {}),
  })
}
