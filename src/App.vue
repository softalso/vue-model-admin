<template>
  <BaseConfig>
    <RouterView />
  </BaseConfig>
</template>

<script setup lang="ts">
// 后台外壳（左栏菜单 + 右侧内容）已下沉到路由层：/ 挂 AdminLayout，
// App.vue 只保留全局配置（主题 / 语言 / antd 组件文案）并透传路由出口。
import { RouterView } from 'vue-router'

import BaseConfig from '@/c/config/base.vue'
</script>
