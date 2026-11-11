import { AntdvNextResolver } from '@antdv-next/auto-import-resolver'
import tailwindcss from '@tailwindcss/vite'
import Components from 'unplugin-vue-components/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    // antdv-next 按需引入：官方 resolver（内置组件名映射，处理 QRCode/BackTop 等边界）
    // 模板里 <a-button> → import { Button } from 'antdv-next'；样式由组件 cssinjs 自带，可摇树。
    Components({
      dts: 'src/components.d.ts',
      resolvers: [AntdvNextResolver()],
    }),
    tailwindcss(),
  ],
})
