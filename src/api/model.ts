/**
 * 模型统一 CRUD api：一张表（模型）一套增删改查，路径 `/api/<modelKey>` 对齐。
 * 行类型由模型 schema 派生（见 @/models/types.ts RowFromFields），models/*.ts 导出实例。
 *
 * 入参已升级为规范查询 ListQuery（submit 时由 normalizeSearch 产出），
 * 分页/排序/过滤的后端方言由 apiConfig 统一编译，模型页与页面零改动。
 */
import { apiConfig, resolveConfig } from './config'
import type { ApiConfigOverride, ListQuery, PageResult } from './core/types'
import { httpClient } from './http'
import { createTableApi, type TableRequestSpec } from './table'

/** 模型 CRUD 操作集（签名与旧版保持一致，仅 list 入参改为规范查询） */
export interface ModelApi<Row extends { id: number }> {
  /** 列表：规范查询（分页 + 过滤 + 排序） */
  list: (query: ListQuery) => Promise<PageResult<Row>>
  /** 新增：服务端分配 id 并补默认值 */
  create: (payload: Record<string, unknown>) => Promise<Row>
  /** 更新：patch 合并，返回合并后的完整行 */
  update: (id: number, patch: Record<string, unknown>) => Promise<Row>
  /** 单删 */
  remove: (id: number) => Promise<void>
  /** 批删：返回实际删除数量 */
  batchRemove: (ids: number[]) => Promise<number>
}

/**
 * 生成一个模型的 CRUD api（path 即后端表路径，如 '/users'）。
 *
 * @param spec           传输形态：默认 GET + query；POST 查询需显式给出
 *                       { method: 'POST', listPath: '/orders/search', placement: 'body' }
 * @param configOverride 单模型配置覆盖（如自定义 query.filters / compile），不影响其他模块
 */
export function createModelApi<Row extends { id: number }>(
  path: string,
  spec?: TableRequestSpec,
  configOverride?: ApiConfigOverride,
): ModelApi<Row> {
  const config = configOverride ? resolveConfig(apiConfig, configOverride) : apiConfig
  return createTableApi<Row>(httpClient, path, config, spec)
}
