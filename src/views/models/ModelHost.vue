<template>
  <!-- 数据模型子路由占位：/models/<key> 的独立页面渲染于此 -->
  <RouterView />
</template>

<script setup lang="ts">
import { RouterView } from 'vue-router'

defineOptions({ name: 'ModelHost' })
</script>
