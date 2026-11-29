/**
 * API 配置：一份默认配置 + 一个 preset 示例 + 函数逃生口。
 *
 * 默认配置对齐当前 mock（页面零改动即可跑通）；
 * 换真实后端时用环境变量选择 preset，或对单个接口传 config 覆盖，不改页面。
 *
 * 三级覆盖：全局默认（本文件 defaultConfig） → 环境 preset（VITE_API_PRESET）
 *          → 单请求覆盖（RequestOptions.config）。
 */
import type { ApiConfig, ApiConfigOverride } from './core/types'

function asRecord(raw: unknown): Record<string, unknown> | undefined {
  return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : undefined
}

/** 默认配置：与 mock 契约一致（code/rows/total + pageIndex/pageSize + JSON body） */
export const defaultConfig: ApiConfig = {
  baseURL: '/api',
  timeout: 15_000,

  query: {
    arrayFormat: 'repeat',
    pagination: 'pageIndex',
    sort: 'sortTag',
    range: 'repeat',
    compare: 'suffix',
    /** 默认扁平过滤：与 mock / 多数 REST 后端一致 */
    filters: 'flat',
    keyword: 'keyword',
    boolean: 'true-false',
    date: 'YYYY-MM-DD',
    datetime: 'YYYY-MM-DDTHH:mm:ssZ',
    idsFormat: 'comma',
  },

  body: { type: 'json', empty: 'omit' },

  response: {
    businessError: (raw) => {
      const body = asRecord(raw)
      if (!body || body.code == null || body.code === 0) return null
      return { code: body.code, message: typeof body.message === 'string' ? body.message : '' }
    },
    unwrap: (raw) => {
      const body = asRecord(raw)
      return body && 'data' in body ? body.data : raw
    },
    paginate: (raw) => {
      const body = asRecord(raw)
      const rows = body && Array.isArray(body.rows) ? body.rows : []
      const total = body && typeof body.total === 'number' ? body.total : 0
      return { rows, total }
    },
  },

  auth: { type: 'bearer', tokenKey: 'token' },
}

/** preset 示例：Spring Boot（page 0 基 / content+totalElements / sort=field,desc） */
export const springConfig: ApiConfigOverride = {
  query: {
    arrayFormat: 'repeat',
    pagination: 'page',
    sort: 'sort',
    range: (field, [from, to]) => ({ [`${field}From`]: from, [`${field}To`]: to }),
    boolean: 'true-false',
    idsFormat: 'repeat',
  },
  body: { type: 'json', empty: 'omit' },
  response: {
    unwrap: (raw) => raw,
    paginate: (raw) => {
      const body = asRecord(raw)
      const rows = body && Array.isArray(body.content) ? body.content : []
      const total = body && typeof body.totalElements === 'number' ? body.totalElements : 0
      return { rows, total }
    },
  },
}

/** 可用 preset：需要更多后端时在这里加一份覆盖，而不是新建一套适配器 */
export const presets: Record<string, ApiConfigOverride> = {
  mock: {},
  spring: springConfig,
}

/** 按 section 浅合并（函数只取后出现的整份，不做深合并） */
export function resolveConfig(
  base: ApiConfig,
  ...overrides: Array<ApiConfigOverride | undefined>
): ApiConfig {
  return overrides.reduce<ApiConfig>((acc, override) => {
    if (!override) return acc
    return {
      ...acc,
      ...override,
      headers: override.headers ?? acc.headers,
      query: { ...acc.query, ...override.query },
      body: { ...acc.body, ...override.body },
      response: { ...acc.response, ...override.response },
      auth: { ...acc.auth, ...override.auth },
    }
  }, base)
}

const presetName = import.meta.env.VITE_API_PRESET as string | undefined

/** 运行期生效配置：默认配置 + 环境 preset（未知 preset 忽略，保持默认） */
export const apiConfig: ApiConfig = resolveConfig(
  defaultConfig,
  presetName ? presets[presetName] : undefined,
)
