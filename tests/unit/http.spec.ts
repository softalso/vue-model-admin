// @vitest-environment jsdom
/**
 * 传输层基座：请求头注入、query/body 放置、解包、空响应、契约错误、错误归一。
 * 用自定义 adapter 截获真实 axios 链路（含请求拦截器），不依赖网络。
 * 需要 jsdom：鉴权用例直接读写 localStorage 的 token。
 */
import {
  AxiosError,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { messageError } = vi.hoisted(() => ({ messageError: vi.fn() }))

vi.mock('@/composables/app', () => ({
  useApp: () => ({ message: { error: messageError } }),
}))

import { defaultConfig, resolveConfig } from '@/api/config'
import { ApiError } from '@/api/core/errors'
import { createHttp } from '@/api/core/http'
import type { ApiConfigOverride } from '@/api/core/types'

interface Reply {
  status?: number
  data?: unknown
  headers?: Record<string, string>
}

/** 建客户端并把 adapter 换成可编程实现，记录每次实际发出的配置 */
function makeClient(
  overrides: ApiConfigOverride = {},
  reply: (config: InternalAxiosRequestConfig) => Reply = () => ({}),
) {
  const client = createHttp(resolveConfig(defaultConfig, overrides))
  const seen: InternalAxiosRequestConfig[] = []
  const adapter: AxiosAdapter = async (requestConfig) => {
    seen.push(requestConfig)
    const result = reply(requestConfig)
    return {
      data: result.data,
      status: result.status ?? 200,
      statusText: 'OK',
      headers: result.headers ?? {},
      config: requestConfig,
    } as AxiosResponse
  }
  client.instance.defaults.adapter = adapter

  return { client, seen }
}

beforeEach(() => {
  messageError.mockClear()
  localStorage.clear()
})

describe('请求头注入', () => {
  it('注入 Accept 与 X-Request-Id，并合并全局头', async () => {
    const { client, seen } = makeClient({ headers: { 'X-Api-Key': 'k' } })

    await client.request({ url: '/x' })

    expect(seen[0].headers.get('Accept')).toBe('application/json, text/plain, */*')
    expect(seen[0].headers.get('X-Request-Id')).toEqual(expect.any(String))
    expect(seen[0].headers.get('X-Api-Key')).toBe('k')
  })

  it('bearer 模式下从 localStorage 读取 token', async () => {
    localStorage.setItem('token', 'abc')
    const { client, seen } = makeClient()

    await client.request({ url: '/me' })

    expect(seen[0].headers.get('Authorization')).toBe('Bearer abc')
  })

  it('无 token 时不带 Authorization', async () => {
    const { client, seen } = makeClient()

    await client.request({ url: '/me' })

    expect(seen[0].headers.get('Authorization')).toBeUndefined()
  })
})

describe('query 与 body 放置', () => {
  it('GET：编译结果编码进 URL 参数', async () => {
    const { client, seen } = makeClient({}, () => ({ data: { rows: [], total: 0 } }))

    await client.request({
      url: '/users',
      query: { keyword: 'tom', page: { index: 2, size: 10 } },
      expected: 'list',
    })

    expect((seen[0].params as URLSearchParams).toString()).toBe(
      'keyword=tom&pageIndex=2&pageSize=10',
    )
  })

  it('options.params 与编译结果合并进 URL', async () => {
    const { client, seen } = makeClient()

    await client.request({ url: '/x', params: { a: 1 } })

    expect((seen[0].params as URLSearchParams).get('a')).toBe('1')
  })

  it('POST + queryPlacement=body：扁平结果整体进请求体', async () => {
    const { client, seen } = makeClient({}, () => ({ data: { rows: [], total: 0 } }))

    await client.request({
      method: 'POST',
      url: '/orders/search',
      query: { page: { index: 1, size: 20 } },
      queryPlacement: 'body',
      expected: 'list',
    })

    expect(seen[0].params).toBeUndefined()
    expect(seen[0].headers.get('Content-Type')).toContain('application/json')
    expect(JSON.parse(seen[0].data as string)).toEqual({ pageIndex: 1, pageSize: 20 })
  })

  it('自定义 compile：params 始终走 URL、body 始终进请求体', async () => {
    const { client, seen } = makeClient({
      query: { compile: () => ({ params: { page: 2 }, body: { filter: 'x' } }) },
    })

    await client.request({
      method: 'POST',
      url: '/search',
      query: {},
      queryPlacement: 'body',
      expected: 'list',
    })

    expect((seen[0].params as URLSearchParams).get('page')).toBe('2')
    expect(JSON.parse(seen[0].data as string)).toEqual({ filter: 'x' })
  })

  it('幂等键写入 Idempotency-Key 头', async () => {
    const { client, seen } = makeClient()

    await client.request({ method: 'POST', url: '/x', body: {}, idempotencyKey: 'k-1' })

    expect(seen[0].headers.get('Idempotency-Key')).toBe('k-1')
  })
})

describe('解包与空响应', () => {
  const payload = { code: 0, data: { id: 1 }, rows: [{ id: 2 }], total: 5 }

  it('expected=list 走 paginate，expected=data 与缺省都走 unwrap', async () => {
    const { client } = makeClient({}, () => ({ data: payload }))

    await expect(client.request({ url: '/x', expected: 'list' })).resolves.toEqual({
      rows: [{ id: 2 }],
      total: 5,
    })
    await expect(client.request({ url: '/x', expected: 'data' })).resolves.toEqual({ id: 1 })
    await expect(client.request({ url: '/x' })).resolves.toEqual({ id: 1 })
  })

  it('回包没有 data 字段时返回原始回包', async () => {
    const raw = { foo: 'bar' }
    const { client } = makeClient({}, () => ({ data: raw }))

    await expect(client.request({ url: '/x' })).resolves.toEqual(raw)
  })

  it('204 / 空 body：list 回空页、none 回 undefined、data 视为契约错误', async () => {
    const { client } = makeClient({}, () => ({ status: 204, data: undefined }))

    await expect(
      client.request({ method: 'DELETE', url: '/x', expected: 'none' }),
    ).resolves.toBeUndefined()
    await expect(client.request({ url: '/x', expected: 'list' })).resolves.toEqual({
      rows: [],
      total: 0,
    })
    await expect(client.request({ url: '/x', expected: 'data' })).rejects.toMatchObject({
      kind: 'contract',
    })
  })

  it('raw 返回完整 AxiosResponse', async () => {
    const { client } = makeClient({}, () => ({ data: { a: 1 } }))

    const response = await client.request<AxiosResponse>({ url: '/x', raw: true })

    expect(response.status).toBe(200)
    expect(response.data).toEqual({ a: 1 })
  })

  it('业务错误归一为 business，silent 时不提示', async () => {
    const { client } = makeClient({}, () => ({ data: { code: 1001, message: '库存不足' } }))

    await expect(client.request({ url: '/x', silent: true })).rejects.toMatchObject({
      kind: 'business',
      code: 1001,
      message: '库存不足',
    })
    expect(messageError).not.toHaveBeenCalled()
  })
})

describe('契约错误（请求前拦截）', () => {
  it('compile 返回 body 且方法为 GET 时拒绝', async () => {
    const { client, seen } = makeClient({
      query: { compile: () => ({ params: {}, body: { a: 1 } }) },
    })

    await expect(client.request({ url: '/x', query: {} })).rejects.toMatchObject({
      kind: 'contract',
    })
    expect(seen).toHaveLength(0)
  })

  it('GET 使用 queryPlacement=body 时拒绝', async () => {
    const { client, seen } = makeClient()

    await expect(
      client.request({
        method: 'GET',
        url: '/x',
        query: { page: { index: 1, size: 10 } },
        queryPlacement: 'body',
      }),
    ).rejects.toMatchObject({ kind: 'contract' })
    expect(seen).toHaveLength(0)
  })

  it('queryPlacement=body 与显式 body 同时出现时拒绝', async () => {
    const { client, seen } = makeClient()

    await expect(
      client.request({
        method: 'POST',
        url: '/x',
        query: {},
        queryPlacement: 'body',
        body: { a: 1 },
      }),
    ).rejects.toMatchObject({ kind: 'contract' })
    expect(seen).toHaveLength(0)
  })

  it('compile 内部抛错也收敛为 contract', async () => {
    const { client } = makeClient({
      query: {
        compile: () => {
          throw new Error('boom')
        },
      },
    })

    await expect(client.request({ url: '/x', query: {} })).rejects.toMatchObject({
      kind: 'contract',
      message: expect.stringContaining('查询编译失败'),
    })
  })
})

describe('responseType / multipart', () => {
  it('responseType 透传到 axios 配置', async () => {
    const { client, seen } = makeClient({}, () => ({ data: new Blob(['x']) }))

    await client.request({ url: '/x', responseType: 'blob' })

    expect(seen[0].responseType).toBe('blob')
  })

  it('multipart 不覆盖调用方显式 Content-Type', async () => {
    const { client, seen } = makeClient()

    await client.request({
      method: 'POST',
      url: '/x',
      body: new FormData(),
      bodyType: 'multipart',
      headers: { 'Content-Type': 'multipart/custom' },
    })

    expect(seen[0].headers.get('Content-Type')).toBe('multipart/custom')
  })
})

describe('传输错误归一', () => {
  it('HTTP 错误转 ApiError（validation 不重试）', async () => {
    const { client } = makeClient({}, () => {
      const config = { headers: {} } as InternalAxiosRequestConfig
      throw new AxiosError('bad', 'ERR_BAD_REQUEST', config, undefined, {
        data: { message: '字段错误' },
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config,
      } as AxiosResponse)
    })

    await expect(client.request({ url: '/x' })).rejects.toMatchObject({
      kind: 'validation',
      status: 400,
      message: '字段错误',
    })
  })

  it('adapter 抛出的瞬时故障最终仍以 ApiError 结束', async () => {
    const { client } = makeClient({}, () => {
      throw new AxiosError('timeout', 'ECONNABORTED')
    })

    await expect(client.request({ url: '/x', retry: false })).rejects.toBeInstanceOf(ApiError)
  })
})

describe('重试约束与 traceId（R2 / R10）', () => {
  it('无 Idempotency-Key 的写请求即使 retry:true 也不重试', async () => {
    const { client, seen } = makeClient({}, () => {
      throw new AxiosError('timeout', 'ECONNABORTED')
    })

    await expect(
      client.request({ method: 'POST', url: '/x', body: {}, retry: true }),
    ).rejects.toMatchObject({ kind: 'timeout' })
    expect(seen).toHaveLength(1)
  })

  it('带 Idempotency-Key 的写请求按 retry 次数重试', async () => {
    let calls = 0
    const { client, seen } = makeClient({}, () => {
      calls += 1
      if (calls === 1) throw new AxiosError('timeout', 'ECONNABORTED')
      return { data: { code: 0, data: { id: 1 } } }
    })

    await expect(
      client.request({
        method: 'POST',
        url: '/x',
        body: {},
        idempotencyKey: 'k-1',
        retry: 1,
        expected: 'data',
      }),
    ).resolves.toEqual({ id: 1 })
    expect(seen).toHaveLength(2)
  })

  it('GET 默认自动重试瞬时故障并最终成功', async () => {
    let calls = 0
    const { client, seen } = makeClient({}, () => {
      calls += 1
      if (calls === 1) throw new AxiosError('timeout', 'ECONNABORTED')
      return { data: { code: 0, rows: [{ id: 1 }], total: 1 } }
    })

    await expect(client.request({ url: '/x', expected: 'list' })).resolves.toEqual({
      rows: [{ id: 1 }],
      total: 1,
    })
    expect(seen).toHaveLength(2)
  })

  it('业务错误 traceId 优先取响应头', async () => {
    const { client } = makeClient({}, () => ({
      data: { code: 1001, message: '库存不足' },
      headers: { 'x-request-id': 'srv-trace' },
    }))

    await expect(client.request({ url: '/x', silent: true })).rejects.toMatchObject({
      kind: 'business',
      traceId: 'srv-trace',
    })
  })

  it('业务错误无响应头 traceId 时回退请求侧生成值', async () => {
    const { client } = makeClient({}, () => ({ data: { code: 1001, message: '库存不足' } }))

    await expect(client.request({ url: '/x', silent: true })).rejects.toMatchObject({
      kind: 'business',
      traceId: expect.any(String),
    })
  })
})
