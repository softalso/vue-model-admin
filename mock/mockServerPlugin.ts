/**
 * Vite mock server 插件：在 dev/preview server 上挂一个 /api 中间件，
 * 把 HTTP 请求落盘到 mock/data/*.json（读写逻辑见 JsonDb / 路由）。
 *
 * 用法：vite.config.ts 接入 plugins: [mockServerPlugin()]。
 * 数据默认「一次性种子」：表文件不存在时由骨架数据生成，之后手改 json 即改库，无独立进程。
 */
import type { IncomingMessage, ServerResponse } from 'node:http'

import type { Plugin } from 'vite'

import { handleRequest } from './routes.ts'

export function mockServerPlugin(): Plugin {
  return {
    name: 'mock-server-plugin',
    configureServer(server) {
      // 注意：这里故意不 use('/api', ...) 挂载前缀——connect 带挂载路径的中间件会重写
      // req.url（剥掉匹配段），导致路由解析错乱；改为自行判断前缀，req.url 保持原样。
      server.middlewares.use((req, res, next) => {
        if (!(req.url ?? '').startsWith('/api')) return next()
        const incoming = req as IncomingMessage
        const response = res as ServerResponse
        void (async () => {
          try {
            if (await handleRequest(incoming, response)) return
            next()
          } catch {
            // 兜底 500：正常错误已在路由层转为对应 status，走到这里是意外异常
            if (!response.writableEnded) {
              response.statusCode = 500
              response.setHeader('Content-Type', 'application/json; charset=utf-8')
              response.end(JSON.stringify({ code: 500, message: 'mock server 内部错误' }))
            }
          }
        })()
      })
    },
  }
}
