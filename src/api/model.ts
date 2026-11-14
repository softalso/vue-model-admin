/**
 * 模型统一 CRUD api：一张表（模型）一套增删改查，路径 `/api/<modelKey>` 对齐。
 * 行类型由模型 schema 派生（见 @/models/types.ts RowFromFields），models/*.ts 导出实例。
 */
import { fetchList, postCreate, putUpdate, removeMany, removeOne } from '@/api/http'
import type { PageResult } from '@/api/http'
import type { PageParams } from '@/api/types'

/** 模型列表查询入参：分页 + 过滤/排序字段均可选（后端白名单过滤） */
export interface ModelQuery extends PageParams, Record<string, unknown> {
  sortTag?: string
  sortDir?: 'asc' | 'desc'
}

/** 模型 CRUD 操作集 */
export interface ModelApi<Row extends { id: number }> {
  /** 列表：分页 + 白名单过滤 + 服务端排序（入参形状由引擎平铺出参决定） */
  list: (params: Record<string, unknown>) => Promise<PageResult<Row>>
  /** 新增：服务端分配 id 并补默认值 */
  create: (payload: Record<string, unknown>) => Promise<Row>
  /** 更新：patch 合并，返回合并后的完整行 */
  update: (id: number, patch: Record<string, unknown>) => Promise<Row>
  /** 单删 */
  remove: (id: number) => Promise<void>
  /** 批删：返回实际删除数量 */
  batchRemove: (ids: number[]) => Promise<number>
}

/** 生成一个模型的 CRUD api（path 即后端表路径，如 '/users'） */
export function createModelApi<Row extends { id: number }>(path: string): ModelApi<Row> {
  return {
    list: (params) => fetchList<Row>(path, params),
    create: (payload) => postCreate<Row>(path, payload),
    update: (id, patch) => putUpdate<Row>(`${path}/${id}`, patch),
    remove: (id) => removeOne(`${path}/${id}`),
    batchRemove: (ids) => removeMany(path, ids),
  }
}
