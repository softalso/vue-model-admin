/**
 * 认证过期契约：access token 到期后返回 401，refresh 轮换后可继续访问。
 *
 * 通过 `startMockServer({ accessTtl: 1 })` 覆盖环境变量；
 * 前端「401 → 单飞刷新 → 重放」链路另由 tests/unit/httpAuthRefresh.spec.ts 覆盖。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { HttpClient } from '@/api/core/http'

import { createTestHttp } from '../helpers/httpClient'
import { startMockServer, type MockServer } from '../helpers/mockServer'

interface AuthPayload {
  accessToken: string
  refreshToken: string
  expiresIn: number
}

let mock: MockServer
let client: HttpClient

beforeAll(async () => {
  mock = await startMockServer({ auth: true, accessTtl: 1, refreshTtl: 60 })
  client = createTestHttp(mock.baseURL)
})

afterAll(() => mock.dispose())

function bearer(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

describe('access token 过期', () => {
  it('过期后业务接口返回 401，refresh 后新 token 可访问', async () => {
    const first = await client.request<AuthPayload>({
      method: 'POST',
      url: '/auth/login',
      body: { username: 'admin', password: 'admin123' },
      expected: 'data',
      skipAuthRefresh: true,
      silent: true,
    })
    expect(first.expiresIn).toBe(1)

    // TTL 为 1 秒，留出 200ms 余量避免边界抖动
    await sleep(1200)

    await expect(
      client.request({
        url: '/users',
        headers: bearer(first.accessToken),
        expected: 'list',
        silent: true,
      }),
    ).rejects.toMatchObject({ status: 401 })

    const next = await client.request<AuthPayload>({
      method: 'POST',
      url: '/auth/refresh',
      body: { refreshToken: first.refreshToken },
      expected: 'data',
      skipAuthRefresh: true,
      silent: true,
    })

    const page = await client.request<{ rows: unknown[]; total: number }>({
      url: '/users',
      headers: bearer(next.accessToken),
      expected: 'list',
    })
    expect(page.total).toBeGreaterThan(0)
  })
})
