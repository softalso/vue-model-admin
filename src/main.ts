import { createApp } from 'vue'

// 顺序很重要：Tailwind 必须最先引入，让它的层（theme/base/utilities）先声明、
// 优先级最低，Vuetify 的层随后声明获得更高优先级，组件样式才不会被 preflight 覆盖。
import './style.css'

import App from './App.vue'
import router from './router'
import vuetify from './plugins/vuetify'

const app = createApp(App)

app.use(vuetify)
app.use(router)
app.mount('#app')
