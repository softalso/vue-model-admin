import { createPinia } from 'pinia'
import { createApp } from 'vue'

// Tailwind 最先引入，保证其层优先级最低、antd 等无层组件样式不被覆盖。
import './style.css'
import 'antdv-next/dist/reset.css'

import App from './App.vue'
import { i18n } from './locales'
import router from './router'

const app = createApp(App)

app.use(createPinia())
app.use(i18n)
app.use(router)
app.mount('#app')
