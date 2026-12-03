/**
 * 契约测试用 mockServer（T09）。
 *
 * 复用真实 `mock/routes.ts`（不重写后端），每个测试文件一套：
 * - 独立临时数据目录（`MOCK_DATA_DIR`），不污染仓库 `mock/data`；
 * - `MOCK_DELAY=0` 跳过模拟延迟；
 * - `listen(0)` 由系统分配端口，多个 spec 并发不冲突；
 * - `dispose()` 关闭服务并删除临时目录。
 *
 * 使用（beforeAll/afterAll 各一行）：
 *
 * ```ts
 * const mock = await startMockServer()   // 在 beforeAll 中
 * // 用例内：createTestHttp(mock.baseURL)
 * await mock.dispose()                   // 在 afterAll 中
 * ```
 *
 * 注意：环境变量必须在动态 `import('../../mock/routes.ts')` 之前设置，本助手已保证；
 * 同一测试文件只应启动一个实例（模块缓存会复用首次加载的数据目录）。
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

export interface MockServer {
  /** 指向测试服务的地址（含 `/api` 前缀，可直接作为 ApiConfig.baseURL） */
  baseURL: string
  /** 本实例使用的临时数据目录（dispose 后删除） */
  dataDir: string
  /** 关闭服务并清理临时目录；可重复调用 */
  dispose(): Promise<void>
}

export interface MockServerOptions {
  /** 是否开启业务接口 Bearer 校验（默认关闭，认证契约用例显式开启） */
  auth?: boolean
  /** access token 有效期（秒），仅认证过期用例需要覆盖 */
  accessTtl?: number
  /** refresh token 有效期（秒），仅认证过期用例需要覆盖 */
  refreshTtl?: number
}

/** 启动真实 mock 路由；返回地址与清理函数 */
export async function startMockServer(options: MockServerOptions = {}): Promise<MockServer> {
  const dataDir = mkdtempSync(join(tmpdir(), 'vma-mock-'))
  const previous = {
    dataDir: process.env.MOCK_DATA_DIR,
    delay: process.env.MOCK_DELAY,
    auth: process.env.MOCK_AUTH,
    accessTtl: process.env.MOCK_ACCESS_TTL,
    refreshTtl: process.env.MOCK_REFRESH_TTL,
  }
  process.env.MOCK_DATA_DIR = dataDir
  process.env.MOCK_DELAY = '0'
  process.env.MOCK_AUTH = options.auth ? '1' : '0'
  setOptionalEnv('MOCK_ACCESS_TTL', options.accessTtl)
  setOptionalEnv('MOCK_REFRESH_TTL', options.refreshTtl)

  let handleRequest: typeof import('../../mock/routes.ts').handleRequest
  let actualDataDir: string
  try {
    const routes = await import('../../mock/routes.ts')
    handleRequest = routes.handleRequest
    actualDataDir = routes.DATA_DIR
  } catch (error) {
    cleanup()
    throw error
  }

  if (resolve(actualDataDir) !== resolve(dataDir)) {
    cleanup()
    throw new Error(
      `MOCK_DATA_DIR 未生效：期望 ${dataDir}，实际 ${actualDataDir}。` +
        '同一测试文件只应启动一个 mockServer，模块缓存会复用首次加载的数据目录。',
    )
  }

  const server = createServer((req, res) => {
    handleRequest(req, res)
      .then((handled) => {
        if (handled || res.writableEnded) return
        res.statusCode = 404
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify({ code: 404, message: '非 mock 路由' }))
      })
      .catch(() => {
        if (res.writableEnded) return
        res.statusCode = 500
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify({ code: 500, message: 'mock server 内部错误' }))
      })
  })

  await listen(server)
  const address = server.address()
  if (!address || typeof address === 'string') {
    await close(server)
    cleanup()
    throw new Error('mockServer 未取得监听端口')
  }

  let disposed = false
  return {
    baseURL: `http://127.0.0.1:${address.port}/api`,
    dataDir,
    async dispose() {
      if (disposed) return
      disposed = true
      await close(server)
      cleanup()
    },
  }

  /** 删除临时目录并还原环境变量（失败路径与 dispose 共用） */
  function cleanup(): void {
    rmSync(dataDir, { recursive: true, force: true })
    restoreEnv('MOCK_DATA_DIR', previous.dataDir)
    restoreEnv('MOCK_DELAY', previous.delay)
    restoreEnv('MOCK_AUTH', previous.auth)
    restoreEnv('MOCK_ACCESS_TTL', previous.accessTtl)
    restoreEnv('MOCK_REFRESH_TTL', previous.refreshTtl)
  }
}

/** 监听 0 端口（系统分配），错误沿 promise 抛出 */
function listen(server: Server): Promise<void> {
  return new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', rejectListen)
      resolveListen()
    })
  })
}

/** 关闭服务：同时断开 keep-alive 空闲连接，避免 afterAll 悬挂 */
function close(server: Server): Promise<void> {
  return new Promise((resolveClose) => {
    server.close(() => resolveClose())
    server.closeAllConnections()
  })
}

/** 可选数值环境变量：未传时删除，避免继承外部值影响用例 */
function setOptionalEnv(
  key: 'MOCK_ACCESS_TTL' | 'MOCK_REFRESH_TTL',
  value: number | undefined,
): void {
  if (value === undefined) delete process.env[key]
  else process.env[key] = String(value)
}

function restoreEnv(
  key: 'MOCK_DATA_DIR' | 'MOCK_DELAY' | 'MOCK_AUTH' | 'MOCK_ACCESS_TTL' | 'MOCK_REFRESH_TTL',
  value: string | undefined,
): void {
  if (value === undefined) delete process.env[key]
  else process.env[key] = value
}
