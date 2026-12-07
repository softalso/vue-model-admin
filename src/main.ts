import { createPinia } from 'pinia'
import { createApp } from 'vue'

// Tailwind 最先引入，保证其层优先级最低、antd 等无层组件样式不被覆盖。
import './style.css'
import 'antdv-next/dist/reset.css'

import App from './App.vue'
import { setSessionExpiredHandler } from './api/authRefresh'
import { setPermissionRefreshHandler } from './api/permissionRefresh'
import { i18n } from './locales'
import router from './router'
import { installAuthGuard } from './router/guard'
import { useAuthStore } from './stores/auth'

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
