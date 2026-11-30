import { createI18n } from 'vue-i18n'
import { watch } from 'vue'

import enUS from './en-US'
import zhCN from './zh-CN'

const STORAGE_KEY = 'app-locale'

/** 是否有 DOM：node 环境（单元测试 / SSR）下跳过浏览器专属逻辑 */
const canUseDom = typeof document !== 'undefined'

/** 取本地语言偏好，缺省中文 */
function initialLocale(): string {
  if (typeof localStorage === 'undefined') return 'zh-CN'
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved === 'zh-CN' || saved === 'en-US') return saved
  const nav = typeof navigator === 'undefined' ? '' : (navigator.language?.toLowerCase() ?? '')
  return nav.startsWith('en') ? 'en-US' : 'zh-CN'
}

const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: initialLocale(),
  fallbackLocale: 'zh-CN',
  messages: {
    'zh-CN': zhCN,
    'en-US': enUS,
  },
})

// <html lang> 的**唯一同步点**：初始（immediate）与每次切换（setLocale 改 i18n）都由这里接管，
// main.ts 与 store 里不再直接写 document.documentElement.setAttribute('lang', ...)
if (canUseDom) {
  watch(
    () => i18n.global.locale.value,
    (locale) => document.documentElement.setAttribute('lang', locale),
    { immediate: true },
  )
}

export { STORAGE_KEY, i18n }
