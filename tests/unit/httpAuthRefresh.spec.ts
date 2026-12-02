// @vitest-environment jsdom
/**
 * 401 续期与重放（R5）。
 *
 * - core/http：首次 401 → refresh → 用新 token 重放一次；刷新失败通知会话过期；
 * - authRefresh：并发刷新单飞、刷新失败清理 token。
 */
import axios, {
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

import { refreshAccessToken } from '@/api/authRefresh'
import { defaultConfig, resolveConfig } from '@/api/config'
import { createHttp, type HttpClientHooks } from '@/api/core/http'

function unauthorized(): never {
  const config = { headers: {} } as InternalAxiosRequestConfig
  throw new AxiosError('unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
    data: { code: 401, message: '登录已过期' },
    status: 401,
    statusText: 'Unauthorized',
    headers: {},
    config,
  } as AxiosResponse)
}

/** 创建带 hooks 的客户端；reply 按调用序号决定返回或抛错 */
function makeClient(hooks: HttpClientHooks, reply: (call: number) => { data?: unknown } | never) {
  const client = createHttp(resolveConfig(defaultConfig), hooks)
  const seen: InternalAxiosRequestConfig[] = []
  let call = 0

  const adapter: AxiosAdapter = async (requestConfig) => {
    seen.push(requestConfig)
    call += 1
    const result = reply(call)
    return {
      data: result.data,
      status: 200,
      statusText: 'OK',
      headers: {},
      config: requestConfig,
    } as AxiosResponse
  }
  client.instance.defaults.adapter = adapter

  return { client, seen }
}

beforeEach(() => {
  messageError.mockClear()
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('core 401 续期', () => {
  it('首次 401 静默刷新，成功后用新 token 重放一次', async () => {
    localStorage.setItem('token', 'old-token')
    const refresh = vi.fn(async () => {
      localStorage.setItem('token', 'new-token')
      return true
    })
    const { client, seen } = makeClient({ refresh }, (call) =>
      call === 1 ? unauthorized() : { data: { code: 0, data: { ok: true } } },
    )

    const result = await client.request<{ ok: boolean }>({ url: '/secure' })

    expect(result).toEqual({ ok: true })
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(seen).toHaveLength(2)
    expect(seen[1].headers.get('Authorization')).toBe('Bearer new-token')
    expect(messageError).not.toHaveBeenCalled()
  })

  it('刷新失败时通知会话过期并保留一次错误提示', async () => {
    const refresh = vi.fn(async () => false)
    const onSessionExpired = vi.fn()
    const { client, seen } = makeClient({ refresh, onSessionExpired }, () => unauthorized())

    await expect(client.request({ url: '/secure' })).rejects.toMatchObject({
      status: 401,
      kind: 'http',
    })

    expect(refresh).toHaveBeenCalledTimes(1)
    expect(onSessionExpired).toHaveBeenCalledTimes(1)
    expect(seen).toHaveLength(1)
    expect(messageError).toHaveBeenCalledTimes(1)
  })

  it('skipAuthRefresh 的请求不触发刷新', async () => {
    const refresh = vi.fn(async () => true)
    const { client } = makeClient({ refresh }, () => unauthorized())

    await expect(
      client.request({ method: 'POST', url: '/auth/login', body: {}, skipAuthRefresh: true }),
    ).rejects.toMatchObject({ status: 401 })

    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('refreshAccessToken 单飞', () => {
  it('并发调用只发一次刷新请求并写入新 token', async () => {
    localStorage.setItem('refresh-token', 'r1')
    const post = vi.spyOn(axios, 'post').mockResolvedValue({
      data: { code: 0, data: { accessToken: 'a2', refreshToken: 'r2' } },
    })

    const [first, second] = await Promise.all([refreshAccessToken(), refreshAccessToken()])

    expect(first).toBe(true)
    expect(second).toBe(true)
    expect(post).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('token')).toBe('a2')
    expect(localStorage.getItem('refresh-token')).toBe('r2')
  })

  it('刷新失败时清空 token 并返回 false', async () => {
    localStorage.setItem('token', 'a1')
    localStorage.setItem('refresh-token', 'r1')
    vi.spyOn(axios, 'post').mockRejectedValue(new Error('401'))

    await expect(refreshAccessToken()).resolves.toBe(false)
    expect(localStorage.getItem('token')).toBeNull()
    expect(localStorage.getItem('refresh-token')).toBeNull()
  })
})
