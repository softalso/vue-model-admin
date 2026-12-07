/**
 * HTTP 兼容薄封装：内部走 src/api/core 的基座，对外保持既有函数签名。
 *
 * 真实实现见：
 * - core/http.ts   createHttp / request（鉴权、编码、取消、重试、错误归一）
 * - config.ts      默认配置 + preset
 * - table.ts       createTableApi（新代码优先用这个）
 *
 * 页面不需要直接调用这里的函数；模型层已改走 createTableApi。
 */
import { apiConfig } from './config'
import { refreshAccessToken, notifySessionExpired } from './authRefresh'
import { createHttp } from './core/http'
import { refreshPermissions } from './permissionRefresh'
import type { PageResult } from './core/types'

export type { PageResult } from './core/types'

const client = createHttp(apiConfig, {
  refresh: refreshAccessToken,
  onSessionExpired: notifySessionExpired,
  onForbidden: async () => {
    await refreshPermissions({ force: true })
  },
})

/** 共享基座（createTableApi 等 helper 复用，避免为每个模块新建实例） */
export const httpClient = client

/** 基座 axios 实例（第三方直接用 axios 能力时使用；常规请求请用 request） */
export const http = client.instance
/** 统一请求入口（逃生口：特殊接口用单请求 config 覆盖） */
export const request = client.request
export default http

/** 列表查询：请求后按配置解包 rows/total */
export async function fetchList<T>(
  url: string,
  params: Record<string, unknown>,
): Promise<PageResult<T>> {
  return client.request<PageResult<T>>({
    method: 'GET',
    url,
    params,
    expected: 'list',
    cancelKey: `list:${url}`,
  })
}

/** 新增：返回服务端分配 id 后的完整行（空响应容错） */
export async function postCreate<T>(url: string, payload: Record<string, unknown>): Promise<T> {
  return client.request<T>({ method: 'POST', url, body: payload })
}

/** 更新：返回合并后的完整行（空响应容错） */
export async function putUpdate<T>(url: string, payload: Record<string, unknown>): Promise<T> {
  return client.request<T>({ method: 'PUT', url, body: payload })
}

/** 单删 */
export async function removeOne(url: string): Promise<void> {
  await client.request<void>({ method: 'DELETE', url, expected: 'none' })
}

/** 批删：返回实际删除数量 */
export async function removeMany(url: string, ids: Array<string | number>): Promise<number> {
  const params = { ids: apiConfig.query.idsFormat === 'repeat' ? ids : ids.join(',') }
  const data = await client.request<{ deleted?: number } | undefined>({
    method: 'DELETE',
    url,
    params,
  })
  return data?.deleted ?? 0
}
