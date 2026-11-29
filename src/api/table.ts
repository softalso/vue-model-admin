/**
 * 表格 helper：把规范查询编译成目标后端方言，并统一解包列表/单对象。
 *
 * 同一份查询既可以放 URL（GET）也可以放 body（POST /search），由 queryPlacement 决定；
 * 这里不新建 axios 实例，鉴权/取消/错误归一全部复用基座。
 */
import type { HttpClient } from './core/http'
import type { ApiConfig, ListQuery, PageResult } from './core/types'

/**
 * 列表请求形态。
 * - GET（默认）：走原 path，查询参数放 URL；
 * - POST：查询与新增分开 URL，必须显式给出 listPath（如 '/orders/search'），
 *   placement 决定编译结果进 body 还是 URL。
 */
export type TableRequestSpec =
  | {
      /** 列表请求方法，默认 GET */
      method?: 'GET'
      /** GET 查询固定放 URL */
      placement?: 'query'
      /** 列表专用路径，默认与 path 相同 */
      listPath?: string
    }
  | {
      method: 'POST'
      /** 查询放 body（整体进请求体）或 query（放 URL） */
      placement: 'query' | 'body'
      /** POST 查询专用路径，必须显式提供并与新增的 path 区分 */
      listPath: string
    }

export interface TableApi<Row, Id extends string | number = number> {
  list: (query: ListQuery) => Promise<PageResult<Row>>
  create: (payload: Record<string, unknown>) => Promise<Row>
  update: (id: Id, payload: Record<string, unknown>) => Promise<Row>
  remove: (id: Id) => Promise<void>
  /** 批删：返回后端确认的实际删除数量 */
  batchRemove: (ids: Id[]) => Promise<number>
}

/** 生成一个资源的 CRUD helper（path 即后端表路径，如 '/users'） */
export function createTableApi<Row, Id extends string | number = number>(
  http: HttpClient,
  path: string,
  config: ApiConfig,
  spec: TableRequestSpec = { method: 'GET', placement: 'query' },
): TableApi<Row, Id> {
  // 类型层已约束 POST 必须带 listPath/placement；这里兜住 JS 调用与类型断言
  if (spec.method === 'POST' && (!spec.listPath || !spec.placement)) {
    throw new Error(
      '[api] POST 列表查询必须显式提供 listPath 与 placement，例如 { method: "POST", listPath: "/orders/search", placement: "body" }',
    )
  }
  const listPath = spec.listPath ?? path

  return {
    list(query) {
      return http.request<PageResult<Row>>({
        method: spec.method ?? 'GET',
        url: listPath,
        query,
        queryPlacement: spec.placement,
        // 把模型级配置显式带给传输层，否则 http 会用全局 apiConfig 编译，模型覆盖（如自定义 filters）失效
        config,
        expected: 'list',
        cancelKey: `list:${listPath}`,
      })
    },

    create(payload) {
      // 不强制要求返回体：201 + Location / 204 均视为成功
      return http.request<Row>({ method: 'POST', url: path, body: payload, config })
    },

    update(id, payload) {
      return http.request<Row>({ method: 'PUT', url: `${path}/${id}`, body: payload, config })
    },

    remove(id) {
      return http.request<void>({
        method: 'DELETE',
        url: `${path}/${id}`,
        expected: 'none',
        config,
      })
    },

    batchRemove(ids) {
      const params = { ids: config.query.idsFormat === 'repeat' ? ids : ids.join(',') }
      return http
        .request<{ deleted?: number } | undefined>({ method: 'DELETE', url: path, params, config })
        .then((data) => data?.deleted ?? 0)
    },
  }
}
