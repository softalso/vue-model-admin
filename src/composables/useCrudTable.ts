import type { ComputedRef, Ref } from 'vue'
import { computed, ref } from 'vue'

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

/** 请求函数签名：查询条件(含分页) → 列表结果 */
export type CrudRequest<Row> = (
  params: Record<string, unknown> & { page: PageQuery },
) => Promise<ListResult<Row>>

export interface UseCrudTableOptions<Row> {
  /** 请求函数（必填）：对接后端 data+limit 约定 */
  request: CrudRequest<Row>
  /** 行唯一键，用于勾选与 rowKey 绑定 */
  rowKey?: string | ((record: Row) => RowKey)
  /** 默认分页大小 */
  pageSize?: number
  /** 每页条数选项 */
  pageSizeOptions?: number[]
}

/** 查询条件类型：与搜索表单字段一一对应 */
type SearchParams = Record<string, unknown>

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
  /** 查询：接收搜索表单值，重置页码为 1 后拉取 */
  search: (params?: SearchParams) => Promise<void>
  /** 重置：清空查询条件与勾选，页码回 1 并重查 */
  reset: () => Promise<void>
  /** 翻页：页码变化（current 从 1 开始） */
  onPageChange: (current: number) => Promise<void>
  /** 每页条数变化 */
  onPageSizeChange: (size: number) => Promise<void>
  /** 手动触发当前页刷新（如删除后） */
  refresh: () => Promise<void>
  /** 清空勾选 */
  clearSelection: () => void
  /** 构建当前查询参数（供 request 拼接或页面自定义调用） */
  buildParams: () => Record<string, unknown> & { page: PageQuery }
}

/**
 * 表格 CRUD 数据流组合式函数。
 *
 * 职责：
 * 1. 分页状态管理（pageIndex/pageSize/total）与请求拼接 page 参数；
 * 2. 查询/重置/翻页/刷新四类触发入口，全部收敛为一次 request 调用；
 * 3. 勾选状态（selectedRowKeys）供表格 rowSelection 受控使用，跨页保留 key。
 *
 * 与后端契约：request 收到 { ...查询条件, page: { pageIndex, pageSize } }，
 * 返回 { data, limit }；分页由服务端完成，前端只展示。
 */
export function useCrudTable<Row>(options: UseCrudTableOptions<Row>): UseCrudTableReturn<Row> {
  const { request } = options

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

  const hasSelection = computed(() => selectedRowKeys.value.length > 0)
  const selectionCount = computed(() => selectedRowKeys.value.length)

  /** 拼接请求参数：查询条件 + page 分页 */
  function buildParams(): Record<string, unknown> & { page: PageQuery } {
    return {
      ...queryBase.value,
      page: { pageIndex: pageIndex.value, pageSize: pageSize.value },
    }
  }

  /** 唯一的数据入口：按当前状态发请求并回填 */
  async function run(): Promise<void> {
    loading.value = true
    try {
      const res = await request(buildParams())
      dataSource.value = res.data
      total.value = res.limit
    } finally {
      loading.value = false
    }
  }

  /** 触发表格初始加载（页面挂载后调用一次） */
  async function load(): Promise<void> {
    await run()
  }

  /** 查询：记录条件、页码回 1、重新拉取 */
  async function search(params?: SearchParams): Promise<void> {
    queryBase.value = params ?? lastQuery.value
    lastQuery.value = queryBase.value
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
    clearSelection,
    buildParams,
  }
}
