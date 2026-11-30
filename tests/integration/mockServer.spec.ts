/**
 * 基座联通示例（T09）：真实 mock 路由 + 前端 http 客户端。
 *
 * 证明 `startMockServer` + `createTestHttp` 两行即可拿到可用 baseURL，
 * 且读写落在临时目录、`dispose` 后目录被删除。
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createTestHttp } from '../helpers/httpClient'
import { startMockServer, type MockServer } from '../helpers/mockServer'

let mock: MockServer

beforeAll(async () => {
  mock = await startMockServer()
})

afterAll(async () => {
  await mock.dispose()
  expect(existsSync(mock.dataDir)).toBe(false)
})

describe('mockServer + httpClient 基座', () => {
  it('真实路由按 rows/total 回包，客户端解包第 1 页', async () => {
    const http = createTestHttp(mock.baseURL)
    const result = await http.request<{ rows: Array<{ id: number }>; total: number }>({
      method: 'GET',
      url: '/users',
      params: { pageIndex: 1, pageSize: 2 },
      expected: 'list',
      retry: false,
      silent: true,
    })

    expect(result.total).toBeGreaterThan(2)
    expect(result.rows).toHaveLength(2)
  })

  it('表数据只落在临时目录', async () => {
    const http = createTestHttp(mock.baseURL)
    await http.request({
      method: 'GET',
      url: '/users',
      params: { pageIndex: 1, pageSize: 1 },
      expected: 'list',
      retry: false,
      silent: true,
    })

    expect(existsSync(join(mock.dataDir, 'users.json'))).toBe(true)
  })
})
