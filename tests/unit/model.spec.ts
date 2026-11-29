/**
 * 模型 CRUD 工厂：路径对齐、传输形态透传、单模型配置覆盖的解析与继承。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Filter, RequestOptions } from '@/api/core/types'

const { request } = vi.hoisted(() => ({
  request: vi.fn(async (options: RequestOptions) => {
    void options
    return { rows: [], total: 0 } as unknown
  }),
}))

vi.mock('@/api/http', () => ({
  httpClient: { instance: {}, request },
}))

import { apiConfig } from '@/api/config'
import { createModelApi } from '@/api/model'

beforeEach(() => {
  request.mockClear()
})

describe('createModelApi', () => {
  it('list 默认 GET，路径 /api 对齐并带取消键', async () => {
    await createModelApi<{ id: number }>('/users').list({ page: { index: 1, size: 20 } })

    expect(request).toHaveBeenCalledWith({
      method: 'GET',
      url: '/users',
      query: { page: { index: 1, size: 20 } },
      queryPlacement: 'query',
      config: apiConfig,
      expected: 'list',
      cancelKey: 'list:/users',
    })
  })

  it('未给覆盖时复用全局 apiConfig（同一引用）', async () => {
    await createModelApi<{ id: number }>('/users').list({})

    expect(request.mock.calls[0][0].config).toBe(apiConfig)
  })

  it('POST 查询形态与自定义路径原样透传', async () => {
    await createModelApi<{ id: number }>('/orders', {
      method: 'POST',
      listPath: '/orders/search',
      placement: 'body',
    }).list({})

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'POST',
        url: '/orders/search',
        queryPlacement: 'body',
      }),
    )
  })

  it('configOverride 覆盖指定段，其余段继承全局配置', async () => {
    const filters = (items: Filter[]) => ({ conditions: items })
    await createModelApi<{ id: number }>(
      '/orders',
      { method: 'POST', listPath: '/orders/search', placement: 'body' },
      { baseURL: '/custom', query: { filters } },
    ).list({})

    const config = request.mock.calls[0][0].config

    expect(config?.baseURL).toBe('/custom')
    expect(config?.query?.filters).toBe(filters)
    // 未覆盖的段继续继承
    expect(config?.query?.pagination).toBe(apiConfig.query.pagination)
    expect(config?.body).toEqual(apiConfig.body)
  })

  it('create / update / remove / batchRemove 路由', async () => {
    const api = createModelApi<{ id: number }>('/users')
    request.mockResolvedValueOnce({ id: 9 })

    await api.create({ name: 'tom' })
    expect(request).toHaveBeenLastCalledWith({
      method: 'POST',
      url: '/users',
      body: { name: 'tom' },
      config: apiConfig,
    })

    request.mockResolvedValueOnce({ id: 9, name: 'jerry' })
    await api.update(9, { name: 'jerry' })
    expect(request).toHaveBeenLastCalledWith({
      method: 'PUT',
      url: '/users/9',
      body: { name: 'jerry' },
      config: apiConfig,
    })

    await api.remove(9)
    expect(request).toHaveBeenLastCalledWith({
      method: 'DELETE',
      url: '/users/9',
      expected: 'none',
      config: apiConfig,
    })

    request.mockResolvedValueOnce({ deleted: 2 })
    await expect(api.batchRemove([9, 10])).resolves.toBe(2)
    expect(request).toHaveBeenLastCalledWith({
      method: 'DELETE',
      url: '/users',
      params: { ids: '9,10' },
      config: apiConfig,
    })
  })
})
