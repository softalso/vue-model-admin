/**
 * 列表链路示例（T07 骨架，正式用例随 T13 用 MSW 重写）。
 *
 * 目的：证明「真实 http 基座 + MSW 网络桩」可以在集成层跑通，且不依赖任何网络与真实数据目录。
 * 链路：fetchList → core/http 编译 query → axios 发出 → MSW 拦截 → 按 config 解包 rows/total。
 */
import { http as mswHttp, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { defaultConfig, resolveConfig } from '@/api/config'
import { createHttp } from '@/api/core/http'
import type { PageResult } from '@/api/core/types'

const ORDERS = [
  { id: 1, no: 'A-001' },
  { id: 2, no: 'A-002' },
  { id: 3, no: 'A-003' },
]

const server = setupServer(
  mswHttp.get('http://api.test/orders', ({ request }) => {
    const url = new URL(request.url)
    const pageIndex = Number(url.searchParams.get('pageIndex') ?? 1)
    const pageSize = Number(url.searchParams.get('pageSize') ?? 20)
    const start = (pageIndex - 1) * pageSize
    return HttpResponse.json({ rows: ORDERS.slice(start, start + pageSize), total: ORDERS.length })
  }),
)

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

/** 指向 MSW 域名，鉴权关闭，避免读取 localStorage */
const client = createHttp(
  resolveConfig(defaultConfig, { baseURL: 'http://api.test', auth: { type: 'none' } }),
)

describe('orders 列表链路', () => {
  it('分页参数进入 URL，回包按 rows/total 解包', async () => {
    const result = await client.request<PageResult<{ id: number; no: string }>>({
      method: 'GET',
      url: '/orders',
      params: { pageIndex: 2, pageSize: 2 },
      expected: 'list',
    })

    expect(result.total).toBe(3)
    expect(result.rows.map((row) => row.id)).toEqual([3])
  })

  it('服务端 500 时归一出 ApiError 并停止链路', async () => {
    server.use(mswHttp.get('http://api.test/orders', () => new HttpResponse(null, { status: 500 })))

    await expect(
      client.request({
        method: 'GET',
        url: '/orders',
        expected: 'list',
        silent: true,
        retry: false,
      }),
    ).rejects.toMatchObject({ kind: 'http', status: 500 })
  })
})
