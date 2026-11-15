<template>
  <a-breadcrumb
    :items="breadcrumbItems"
    class="hidden min-w-0 shrink items-center sm:flex"
    @click-item="onItemClick"
  />
</template>

<script setup lang="ts">
// t、computed、useRoute/useRouter 由 unplugin-auto-import 自动导入
import { useRoute, useRouter } from 'vue-router'

import { useAppMenu } from './useMenu'

defineOptions({
  name: 'AppBreadcrumb',
})

const route = useRoute()
const router = useRouter()
const { activeChain } = useAppMenu()

/**
 * 面包屑 = 当前路由在菜单树里的完整祖先链（首页 / 数据表 / 交易域 / 用户）。
 * 多级菜单下父级只是层级指示（无独立页面，点了会被 redirect），所以只有首页可点，
 * 其余一律不可点。
 */
const breadcrumbItems = computed(() =>
  activeChain.value.map((node, index) => ({
    title: node.label,
    path: index === 0 ? '/' : undefined,
  })),
)

function onItemClick(item: { path?: string }) {
  if (!item.path || item.path === route.path) return
  router.push(item.path)
}
</script>
