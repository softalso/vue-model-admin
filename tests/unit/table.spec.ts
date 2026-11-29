/**
 * 表格 helper：请求形态（GET/POST、查询放 URL/body）与 CRUD 路由。
 */
import { describe, expect, it, vi } from 'vitest'

import { defaultConfig, resolveConfig } from '@/api/config'
import type { HttpClient } from '@/api/core/http'
import { createTableApi } from '@/api/table'

/** 记录请求入参的假 http 客户端 */
function stubHttp(response?: unknown) {
  const request = vi.fn(async () => response)

  return {
    http: { instance: {}, request } as unknown as HttpClient,
    request,
  }
}

describe('createTableApi', () => {
  it('GET 列表：查询放 URL，带 list 期望与取消键', async () => {
    const { http, request } = stubHttp({ rows: [], total: 0 })
    const api = createTableApi(http, '/users', defaultConfig)
    const query = { page: { index: 1, size: 20 } }

    await api.list(query)

    expect(request).toHaveBeenCalledWith({
      method: 'GET',
      url: '/users',
      query,
      queryPlacement: 'query',
      config: defaultConfig,
      expected: 'list',
      cancelKey: 'list:/users',
    })
  })

  it('POST 列表：使用显式 listPath 与 placement', async () => {
    const { http, request } = stubHttp({ rows: [], total: 0 })
    const api = createTableApi(http, '/orders', defaultConfig, {
      method: 'POST',
      listPath: '/orders/search',
      placement: 'body',
    })

    await api.list({ page: { index: 1, size: 20 } })

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'POST',
        url: '/orders/search',
        queryPlacement: 'body',
      }),
    )
  })

  it('POST 形态缺少 listPath 时立即报错（JS 调用兜底）', () => {
    const { http } = stubHttp()

    expect(() =>
      createTableApi(http, '/orders', defaultConfig, {
        method: 'POST',
        placement: 'body',
      } as never),
    ).toThrow(/listPath/)
  })

  it('create / update / remove 路由与期望', async () => {
    const { http, request } = stubHttp({ id: 7 })

    await createTableApi(http, '/users', defaultConfig).create({ name: 'tom' })
    await createTableApi(http, '/users', defaultConfig).update(7, { name: 'jerry' })
    await createTableApi(http, '/users', defaultConfig).remove(7)

    expect(request).toHaveBeenNthCalledWith(1, {
      method: 'POST',
      url: '/users',
      body: { name: 'tom' },
      config: defaultConfig,
    })
    expect(request).toHaveBeenNthCalledWith(2, {
      method: 'PUT',
      url: '/users/7',
      body: { name: 'jerry' },
      config: defaultConfig,
    })
    expect(request).toHaveBeenNthCalledWith(3, {
      method: 'DELETE',
      url: '/users/7',
      expected: 'none',
      config: defaultConfig,
    })
  })

  it('batchRemove 默认用逗号拼 ids，并回传后端确认的删除数', async () => {
    const { http, request } = stubHttp({ deleted: 2 })

    await expect(createTableApi(http, '/users', defaultConfig).batchRemove([1, 2])).resolves.toBe(2)
    expect(request).toHaveBeenCalledWith({
      method: 'DELETE',
      url: '/users',
      params: { ids: '1,2' },
      config: defaultConfig,
    })
  })

  it('idsFormat=repeat 时 ids 以数组提交', async () => {
    const config = resolveConfig(defaultConfig, { query: { idsFormat: 'repeat' } })
    const { http, request } = stubHttp(undefined)

    await expect(createTableApi(http, '/users', config).batchRemove([1, 2])).resolves.toBe(0)
    expect(request).toHaveBeenCalledWith(expect.objectContaining({ params: { ids: [1, 2] } }))
  })
})
