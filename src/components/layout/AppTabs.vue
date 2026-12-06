<template>
  <div
    class="sticky top-16 z-10 flex shrink-0 items-center gap-1 overflow-x-auto border-b border-ant-border bg-ant-container px-2 py-1.5"
  >
    <button
      v-for="tab in tabs"
      :key="tab.key"
      type="button"
      class="flex shrink-0 select-none items-center gap-1 rounded-md px-2 py-0.5 text-sm transition-colors"
      :class="tab.key === activeKey ? activeCls : idleCls"
      @click="router.push(tab.key)"
    >
      <span class="whitespace-nowrap">{{ t(tab.titleKey) }}</span>
      <span
        v-if="isClosable(tab)"
        class="flex h-3.5 w-3.5 items-center justify-center rounded text-xs leading-none"
        :aria-label="t('common.closeTab')"
        @click.stop="closeTab(tab.key)"
      >
        ✕
      </span>
    </button>
  </div>
</template>

<script setup lang="ts">
// t、computed、useRouter 由 unplugin-auto-import 自动导入
import { useRouter } from 'vue-router'

import { useI18n } from 'vue-i18n'

import { useAuthStore } from '@/stores/auth'
import type { MenuKey } from '@/types/menu'

import { useAppTabs } from './useTabs'

defineOptions({
  name: 'AppTabs',
})

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const { tabs, activeKey, closeTab, isClosable, closeWhere } = useAppTabs()

// 权限收窄后清理已失去菜单权限的页签（当前路由失效由 AdminLayout 统一跳 403）
watch(
  () => auth.menuSet,
  (menuSet) => {
    closeWhere((key) => {
      const menuKey = router.resolve(key).meta.menuKey as MenuKey | undefined
      return menuKey !== undefined && !menuSet.has(menuKey)
    })
  },
)

const activeCls = computed(
  () => 'bg-ant-primary-bg font-medium text-ant-primary hover:bg-ant-primary-bg',
)
const idleCls = computed(
  () => 'text-ant-text-secondary hover:bg-ant-fill-tertiary hover:text-ant-text',
)
</script>
