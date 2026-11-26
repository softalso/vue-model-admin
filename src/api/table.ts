/**
 * 表格 helper：把规范查询编译成目标后端方言，并统一解包列表/单对象。
 *
 * 同一份查询既可以放 URL（GET）也可以放 body（POST /search），由 placement 决定；
 * 这里不新建 axios 实例，鉴权/取消/错误归一全部复用基座。
 */
import type { HttpClient } from './core/http'
import { compileListQuery } from './core/query'
import type { ApiConfig, ListQuery, PageResult } from './core/types'

export interface TableRequestSpec {
  method: 'GET' | 'POST'
  /** 查询参数放 URL 还是 body（复杂查询改 POST /search 时用 body） */
  placement: 'query' | 'body'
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
  return {
    list(query) {
      const params = compileListQuery(query, config)
      const paramsInQuery = spec.method === 'GET' || spec.placement === 'query'
      return http.request<PageResult<Row>>({
        method: spec.method,
        url: path,
        params: paramsInQuery ? params : undefined,
        body: paramsInQuery ? undefined : params,
        expected: 'list',
        cancelKey: `list:${path}`,
      })
    },

    create(payload) {
      // 不强制要求返回体：201 + Location / 204 均视为成功
      return http.request<Row>({ method: 'POST', url: path, body: payload })
    },

    update(id, payload) {
      return http.request<Row>({ method: 'PUT', url: `${path}/${id}`, body: payload })
    },

    remove(id) {
      return http.request<void>({ method: 'DELETE', url: `${path}/${id}`, expected: 'none' })
    },

    batchRemove(ids) {
      const params = { ids: config.query.idsFormat === 'repeat' ? ids : ids.join(',') }
      return http
        .request<{ deleted?: number } | undefined>({ method: 'DELETE', url: path, params })
        .then((data) => data?.deleted ?? 0)
    },
  }
}
