import type { GlobalToken } from 'antdv-next'

import { createGlobalState } from '@vueuse/core'
import { shallowRef } from 'vue'

/** 全局 antdv-next design token：由 ConfigRegister 从 ConfigProvider 同步，可脱离组件读取 */
export const useGlobalToken = createGlobalState(() => {
  const token = shallowRef<GlobalToken>()
  return {
    token,
  }
})
