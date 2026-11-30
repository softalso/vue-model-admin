/**
 * 交互测试用 MSW 基座（T09）。
 *
 * 只服务 UI 交互断言（loading / 错误提示 / 空态 / 竞态），不得用于契约断言
 * （见 docs/testing-standards.md §2.4）；契约必须走 `mockServer.ts` 的真实路由。
 *
 * 使用（在 spec 顶层调用一次，自动注册 beforeAll/afterEach/afterAll）：
 *
 * ```ts
 * const server = setupMswServer()
 * // 单条用例覆盖：server.use(http.get(...))，afterEach 自动恢复默认 handlers
 * ```
 *
 * 默认数据全部来自 `mock/seed.ts` 的纯种子函数，不读写磁盘。
 */
import { http, HttpResponse, type RequestHandler } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll } from 'vitest'

import { seedUsers } from '../../mock/seed.ts'

/** MSW 拦截用域名（与真实网络无关，避免依赖 dev server 端口） */
export const MSW_BASE_URL = 'http://api.test'

/** 按 pageIndex/pageSize 切分（默认 1/20，与 mock 契约一致） */
function paginate<T>(rows: T[], request: Request): { rows: T[]; total: number } {
  const url = new URL(request.url)
  const pageIndex = Math.max(1, Number(url.searchParams.get('pageIndex')) || 1)
  const pageSize = Math.max(1, Number(url.searchParams.get('pageSize')) || 20)
  const start = (pageIndex - 1) * pageSize
  return { rows: rows.slice(start, start + pageSize), total: rows.length }
}

/** 默认 handlers：覆盖最常用的 users 列表，数据来自种子函数 */
export const defaultHandlers: RequestHandler[] = [
  http.get(`${MSW_BASE_URL}/users`, ({ request }) => {
    const { rows, total } = paginate(seedUsers(), request)
    return HttpResponse.json({ code: 0, rows, total })
  }),
]

/**
 * 启动 MSW 并注册生命周期；自定义 handlers 与默认 handler 同层（后加的可覆盖）。
 * 单条用例内用 `server.use(...)` 临时覆盖，`afterEach` 的 resetHandlers 自动恢复。
 */
export function setupMswServer(handlers: RequestHandler[] = []) {
  const server = setupServer(...defaultHandlers, ...handlers)
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  afterEach(() => server.resetHandlers())
  afterAll(() => server.close())
  return server
}
