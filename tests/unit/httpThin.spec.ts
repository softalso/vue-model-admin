// @vitest-environment jsdom
/**
 * api/http.ts 兼容薄封装：四个便捷函数复用同一 axios 基座。
 * 通过替换共享实例的 adapter 截获真实请求链路，不依赖网络。
 * 需要 jsdom：错误模块间接加载 locales（访问 localStorage/document）。
 */
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { messageError } = vi.hoisted(() => ({ messageError: vi.fn() }))

vi.mock('@/composables/app', () => ({
  useApp: () => ({ message: { error: messageError } }),
}))

import http, { fetchList, postCreate, putUpdate, removeMany, removeOne } from '@/api/http'

/** 保存原始 adapter，避免本文件改写的 adapter 泄漏到其它用例 */
const originalAdapter = http.defaults.adapter

afterEach(() => {
  http.defaults.adapter = originalAdapter
})

interface Reply {
  status?: number
  data?: unknown
}

/** 替换共享实例的 adapter，并记录每次实际发出的配置 */
function stubHttp(reply: (config: InternalAxiosRequestConfig) => Reply = () => ({})) {
  const seen: InternalAxiosRequestConfig[] = []
  const adapter: AxiosAdapter = async (config) => {
    seen.push(config)
    const result = reply(config)
    return {
      data: result.data,
      status: result.status ?? 200,
      statusText: 'OK',
      headers: {},
      config,
    } as AxiosResponse
  }
  http.defaults.adapter = adapter

  return seen
}

beforeEach(() => {
  messageError.mockClear()
  localStorage.clear()
})

describe('fetchList', () => {
  it('GET + 参数编码进 URL，并按 list 解包 rows/total', async () => {
    const seen = stubHttp(() => ({ data: { rows: [{ id: 1 }], total: 1 } }))

    const result = await fetchList<{ id: number }>('/users', { pageIndex: 2, pageSize: 10 })

    expect(result).toEqual({ rows: [{ id: 1 }], total: 1 })
    expect(seen[0].url).toBe('/users')
    expect((seen[0].method ?? '').toLowerCase()).toBe('get')
    expect((seen[0].params as URLSearchParams).toString()).toBe('pageIndex=2&pageSize=10')
  })

  it('空响应回退空页', async () => {
    stubHttp(() => ({ status: 204, data: undefined }))

    await expect(fetchList('/users', {})).resolves.toEqual({ rows: [], total: 0 })
  })
})

describe('postCreate / putUpdate', () => {
  it('POST 发送 JSON 体并解包 data', async () => {
    const seen = stubHttp(() => ({ data: { code: 0, data: { id: 5 } } }))

    const created = await postCreate<{ id: number }>('/users', { name: 'tom' })

    expect(created).toEqual({ id: 5 })
    expect((seen[0].method ?? '').toLowerCase()).toBe('post')
    expect(seen[0].url).toBe('/users')
    expect(JSON.parse(seen[0].data as string)).toEqual({ name: 'tom' })
  })

  it('PUT 发送 JSON 体并解包 data', async () => {
    const seen = stubHttp(() => ({ data: { code: 0, data: { id: 5, name: 'jerry' } } }))

    const updated = await putUpdate<{ id: number }>('/users/5', { name: 'jerry' })

    expect(updated).toEqual({ id: 5, name: 'jerry' })
    expect((seen[0].method ?? '').toLowerCase()).toBe('put')
    expect(seen[0].url).toBe('/users/5')
  })
})

describe('removeOne / removeMany', () => {
  it('removeOne 用 DELETE 且接受空响应', async () => {
    const seen = stubHttp(() => ({ status: 204, data: undefined }))

    await expect(removeOne('/users/5')).resolves.toBeUndefined()
    expect((seen[0].method ?? '').toLowerCase()).toBe('delete')
    expect(seen[0].url).toBe('/users/5')
  })

  it('removeMany 默认逗号拼 ids，并回传删除数', async () => {
    const seen = stubHttp(() => ({ data: { deleted: 3 } }))

    await expect(removeMany('/users', [1, 2, 3])).resolves.toBe(3)
    expect((seen[0].method ?? '').toLowerCase()).toBe('delete')
    expect((seen[0].params as URLSearchParams).get('ids')).toBe('1,2,3')
  })

  it('removeMany 无删除数时回退 0', async () => {
    stubHttp(() => ({ data: undefined, status: 204 }))

    await expect(removeMany('/users', [1])).resolves.toBe(0)
  })
})
