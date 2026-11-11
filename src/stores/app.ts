import { defineStore } from 'pinia'

import { i18n, STORAGE_KEY } from '../locales'

export type AppLocale = 'zh-CN' | 'en-US'

interface AppState {
  locale: AppLocale
}

/**
 * 全局应用状态：当前语言（vue-i18n 由 createI18n 持有，store 负责切换与持久化）。
 */
export const useAppStore = defineStore('app', {
  state: (): AppState => ({
    locale: i18n.global.locale as unknown as string as AppLocale,
  }),
  actions: {
    setLocale(locale: AppLocale) {
      if (!i18n.global.availableLocales.includes(locale)) return
      this.locale = locale
      i18n.global.locale.value = locale
      localStorage.setItem(STORAGE_KEY, locale)
      // <html lang> 由 locales/index.ts 的 watcher 统一同步，不再在此处写
    },
  },
})
