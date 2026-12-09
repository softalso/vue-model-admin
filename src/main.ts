import { createPinia } from 'pinia'
import { createApp } from 'vue'

// Tailwind 最先引入，保证其层优先级最低、antd 等无层组件样式不被覆盖。
import './style.css'
import 'antdv-next/dist/reset.css'

import App from './App.vue'
import { setSessionExpiredHandler } from './api/authRefresh'
import { setPermissionRefreshHandler } from './api/permissionRefresh'
import { validateResources } from './config/resources'
import { i18n } from './locales'
import { messages as enUS } from './locales/en-US'
import { messages as zhCN } from './locales/zh-CN'
import router from './router'
import { installAuthGuard } from './router/guard'
import { useAuthStore } from './stores/auth'

// 资源注册表启动校验：开发期尽早暴露重复 key / 未知分组 / 文案缺失
if (import.meta.env.DEV) {
  const issues = validateResources([zhCN, enUS])
  if (issues.length > 0) {
    throw new Error(`资源注册表校验失败：\n${issues.join('\n')}`)
  }
}

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
installAuthGuard(router, pinia)
setSessionExpiredHandler(() => {
  const auth = useAuthStore(pinia)
  auth.clear()
  const current = router.currentRoute.value
  if (current.name === 'login') return
  void router.replace({ name: 'login', query: { redirect: current.fullPath } })
})
setPermissionRefreshHandler(() => useAuthStore(pinia).refreshUser())
app.use(i18n)
app.use(router)
app.mount('#app')
