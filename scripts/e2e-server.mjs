#!/usr/bin/env node
/**
 * E2E 专用 dev server（被 playwright.config.ts 的 webServer 调用）。
 *
 * 职责只有两件：
 * 1. 在启动 vite 之前设好 `MOCK_DATA_DIR`（临时目录）、`MOCK_DELAY=0` 与 `MOCK_AUTH=1`，
 *    因为 mock/routes.ts 在模块加载期读取这些变量——顺序反了就失效；
 * 2. 进程退出时删除临时目录，保证不污染仓库 mock/data。
 *
 * `MOCK_AUTH=1` 让 E2E 覆盖真实 Bearer 校验与 401 刷新链路，与开发环境默认行为一致。
 *
 * 为什么不用 `cross-env KEY=value vite`：
 * - Windows 下 `KEY=value cmd` 不可用，需额外依赖；
 * - 临时目录需要跨进程传递，靠 shell 变量拼接可读性差。
 */
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createServer } from 'vite'

const HOST = '127.0.0.1'
const PORT = 4173
const PREFIX = 'vma-e2e-'

/** 清理上次异常退出残留的临时目录（启动时只有本次一个实例） */
function cleanStaleDirs() {
  for (const entry of readdirSync(tmpdir())) {
    if (!entry.startsWith(PREFIX)) continue
    const full = join(tmpdir(), entry)
    try {
      if (statSync(full).isDirectory()) rmSync(full, { recursive: true, force: true })
    } catch {
      // 被其他进程占用时跳过，不影响本次启动
    }
  }
}

cleanStaleDirs()

const dataDir = mkdtempSync(join(tmpdir(), PREFIX))
process.env.MOCK_DATA_DIR = dataDir
process.env.MOCK_DELAY = '0'
process.env.MOCK_AUTH = '1'

let server
let closing = false

async function shutdown(code = 0) {
  if (closing) return
  closing = true
  try {
    // keep-alive 连接会让 close 一直等；先强制断开，再给优雅关闭 2s 上限
    server?.httpServer?.closeAllConnections?.()
    await Promise.race([server?.close(), new Promise((resolve) => setTimeout(resolve, 2000))])
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
    process.exit(code)
  }
}

// Playwright 正常结束时发 SIGTERM；Windows 下可能直接 taskkill，exit 兜底清目录
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => void shutdown(0))
}
process.on('exit', () => rmSync(dataDir, { recursive: true, force: true }))

server = await createServer({
  configFile: 'vite.config.ts',
  server: { host: HOST, port: PORT, strictPort: true },
})
await server.listen()
server.printUrls()
