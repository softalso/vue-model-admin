import type { ConfigProviderProps } from 'antdv-next'

import { theme as themeConfig } from 'antdv-next'
import { shallowRef, watch } from 'vue'

import { useDarkMode } from '@/composables/theme'

/** 品牌主色：浅色/深色模式统一使用 */
const BRAND_TOKEN: NonNullable<ConfigProviderProps['theme']>['token'] = {
  colorPrimary: '#2563eb',
}

/** 顶栏背景：跟随主题（与 bg-ant-container 同值，避免硬编码 #001529 恒深蓝） */
const HEADER_BG = {
  light: '#ffffff', // colorBgContainer（默认主题）
  dark: '#141414', // colorBgContainer（暗色算法）
} as const

/**
 * 响应式 antdv-next ConfigProvider 主题：
 * 跟随 useDarkMode 在明暗算法间切换，并注入品牌主色。
 *
 * 注意：不用 zeroRuntime —— 那是给「引入整包 antdv-next/dist/antd.css 静态样式」的场景
 * （如 docs-base）用的；本工程走运行时 cssinjs 按需生成组件样式，zeroRuntime 会使
 * genComponentStyleHook 短路，所有组件失去样式。
 */
export function useTheme() {
  const { isDark } = useDarkMode()

  const theme = shallowRef<NonNullable<ConfigProviderProps['theme']>>({
    token: BRAND_TOKEN,
  })

  watch(
    isDark,
    () => {
      if (isDark.value) {
        theme.value = {
          token: BRAND_TOKEN,
          algorithm: [themeConfig.darkAlgorithm],
          components: {
            Layout: { headerBg: HEADER_BG.dark },
          },
        }
      } else {
        theme.value = {
          token: BRAND_TOKEN,
          components: {
            Layout: { headerBg: HEADER_BG.light },
          },
        }
      }
    },
    {
      immediate: true,
    },
  )

  return {
    theme,
  }
}
