import { AntdvNextResolver } from '@antdv-next/auto-import-resolver'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'

import { mockServerPlugin } from './mock/mockServerPlugin.ts'

/**
 * 仅对 Edge 浏览器剥离 dev server 返回 JS 内联 sourcemap 尾注释。
 *
 * 背景：Edge devtools 解析「sourceMappingURL=data:…」的内联 sourcemap 开销极大，
 * 巨型 vite 框架代码触发 devtools 卡顿；同一映射放到外部 .map 文件时则正常。
 *
 * 机制：configureServer 中间件命中 Edg/ UA 才生效，其余浏览器完全绕开；
 * 劫持 res.end，仅对 content-type 为 JS 的真实字符串响应删掉行尾
 * `//# sourceMappingURL=data:…` 注释（data: 前缀用于放行常规外链 map）。
 * 代价是 Edge 下 vite dev 模块失去行级映射，属实验性取舍；
 * 构建产物走外部 .map，本插件不参与，不受影响。
 */
function stripSourcemapForEdge(): Plugin {
  const isEdgeUA = (ua: unknown) => typeof ua === 'string' && /Edg\/\d/.test(ua)
  return {
    name: 'strip-sourcemap-for-edge',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!isEdgeUA(req.headers['user-agent'])) return next()
        const originalEnd = res.end.bind(res)
        res.end = (chunk?: unknown, ...rest: unknown[]) => {
          let body = chunk
          const contentType = res.getHeader('content-type')
          const isJs =
            typeof contentType === 'string' &&
            (contentType.includes('javascript') || contentType.includes('ecmascript'))
          if (isJs && typeof body === 'string') {
            body = body.replace(/\n?\/\/# sourceMappingURL=data:[^\n]*(?:\n|$)/, '\n')
          }
          const callback = rest.find((arg): arg is () => void => typeof arg === 'function')
          return originalEnd(body, callback)
        }
        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // mock 默认开启（保持既有开发体验）；VITE_USE_MOCK=false 时关闭并走真实后端代理
  const useMock = env.VITE_USE_MOCK !== 'false'
  const target = env.VITE_API_TARGET || 'http://localhost:8080'

  return {
    plugins: [
      // API 自动导入：ref/computed/watch、useRoute/useRouter、useI18n/t、defineStore/storeToRefs
      // 生成的声明在 types/auto-imports.d.ts，供 vue-tsc 类型检查
      AutoImport({
        imports: ['vue', 'vue-router', '@vueuse/core', 'vue-i18n', 'pinia'],
        dts: 'types/auto-imports.d.ts',
      }),
      // antdv-next 组件按需引入：官方 resolver（内置组件名映射，处理 QRCode/BackTop 等边界）
      // 模板里 <a-button> → import { Button } from 'antdv-next'；样式由组件 cssinjs 自带，可摇树。
      Components({
        dts: 'types/components.d.ts',
        resolvers: [AntdvNextResolver()],
      }),
      stripSourcemapForEdge(),
      // mock 只在未显式关闭时挂载，避免真实联调时被 mock 抢先拦截
      ...(useMock ? [mockServerPlugin()] : []),
      vue(),
      tailwindcss(),
    ],
    resolve: {
      alias: {
        // 注意顺序：更长的 '@/c' 必须排在 '@' 之前，否则 '@/c/xxx' 会先被 '@' 当成 src/c/xxx
        '@/c': fileURLToPath(new URL('./src/components', import.meta.url)),
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: 5173,
      // 关闭 mock 后把 /api 代理到真实后端（VITE_API_TARGET 指定地址）
      // 注意：rewrite 会剥掉 /api 前缀；若后端本身以 /api 为前缀，删掉 rewrite 一行即可
      proxy: useMock
        ? undefined
        : {
            '/api': {
              target,
              changeOrigin: true,
              rewrite: (path) => path.replace(/^\/api/, ''),
            },
          },
    },
  }
})
