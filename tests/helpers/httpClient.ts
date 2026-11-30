/**
 * 契约测试用 http 客户端（T09）。
 *
 * 与前端走同一条 `createHttp(resolveConfig(...))` 调用链，只把 `baseURL` 指到测试服务，
 * 避免为测试另写一套请求逻辑。
 *
 * 鉴权固定关闭：node 环境无 localStorage，关闭后也不受其他用例残留 token 影响。
 */
import { defaultConfig, resolveConfig } from '@/api/config'
import { createHttp, type HttpClient } from '@/api/core/http'

/** 创建指向指定 mock 服务的客户端 */
export function createTestHttp(baseURL: string): HttpClient {
  return createHttp(resolveConfig(defaultConfig, { baseURL, auth: { type: 'none' } }))
}
