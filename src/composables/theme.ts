import type { Ref } from 'vue'

import { useColorMode, createGlobalState } from '@vueuse/core'
import { computed } from 'vue'

export type DarkMode = 'light' | 'dark' | 'auto'

/** 主题持久化 key，与语言 key（app-locale）命名风格保持一致 */
const STORAGE_KEY = 'app-color-scheme'

/**
 * 全局明暗主题（light / dark / auto 跟随系统）。
 * 状态由 @vueuse/core 的 useColorMode 管理，并把结果类（light/dark）写到 <html> 上；
 * createGlobalState 保证多组件共享同一份状态。
 */
export const useDarkMode = createGlobalState(() => {
  const { system, store } = useColorMode({
    storageKey: STORAGE_KEY,
    initialValue: 'light' as DarkMode,
  })

  const isDark = computed(() =>
    store.value === 'auto' ? system.value === 'dark' : store.value === 'dark',
  )

  function toggleDark(value?: boolean) {
    store.value = (value ?? !isDark.value) ? 'dark' : 'light'
  }

  return {
    darkMode: store as Ref<DarkMode>,
    isDark,
    toggleDark,
  }
})
