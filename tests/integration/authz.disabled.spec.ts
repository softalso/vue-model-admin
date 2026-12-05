/**
 * `MOCK_AUTH=0` 回滚契约：认证与授权同时关闭，既有集成测试行为不变。
 *
 * 单独成文件：mock 模块在文件内首次 import 时读取环境变量，
 * 每个测试文件拥有独立模块上下文。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { HttpClient } from '@/api/core/http'

import { createTestHttp } from '../helpers/httpClient'
import { startMockServer, type MockServer } from '../helpers/mockServer'

let mock: MockServer
let client: HttpClient

beforeAll(async () => {
  // 不传 auth → MOCK_AUTH=0
  mock = await startMockServer()
  client = createTestHttp(mock.baseURL)
})

afterAll(() => mock.dispose())

describe('MOCK_AUTH=0', () => {
  it('无 token 也能读取与写入业务接口', async () => {
    const list = await client.request<{ rows: unknown[]; total: number }>({
      url: '/users',
      expected: 'list',
    })
    expect(list.total).toBeGreaterThan(0)

    const created = await client.request<{ id: number }>({
      method: 'POST',
      url: '/users',
      body: { name: `无鉴权-${Date.now()}` },
      expected: 'data',
    })
    expect(created.id).toBeGreaterThan(0)

    await client.request({
      method: 'DELETE',
      url: `/users/${created.id}`,
      expected: 'none',
    })
  })
})
