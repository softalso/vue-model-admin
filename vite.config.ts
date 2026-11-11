import { AntdvNextResolver } from '@antdv-next/auto-import-resolver'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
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
    vue(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@c': fileURLToPath(new URL('./src/components', import.meta.url)),
    },
  },
  server: {
    port: 5173,
  },
})
