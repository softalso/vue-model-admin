<template>
  <a-dropdown :trigger="['click']">
    <button
      type="button"
      class="flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-md pl-1 pr-2 transition-colors hover:bg-ant-fill-tertiary"
      :aria-label="t('common.userMenuLabel')"
      :title="displayName"
    >
      <a-avatar :size="26" class="bg-ant-primary text-ant-primary-text text-xs">
        {{ displayName.slice(0, 1) }}
      </a-avatar>
      <span class="hidden text-sm text-ant-text-secondary sm:inline">{{ displayName }}</span>
    </button>
    <template #popupRender>
      <a-menu @click="onMenuClick">
        <a-menu-item key="profile">
          {{ t('common.userMenu.profile') }}
        </a-menu-item>
        <a-menu-item key="settings">
          {{ t('common.userMenu.settings') }}
        </a-menu-item>
        <a-menu-divider />
        <a-menu-item key="logout" danger>
          {{ t('common.userMenu.logout') }}
        </a-menu-item>
      </a-menu>
    </template>
  </a-dropdown>
</template>

<script setup lang="ts">
// t 由 unplugin-auto-import 自动导入
import { useMessage } from 'antdv-next'

import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { useAuthStore } from '@/stores/auth'

defineOptions({
  name: 'AppUserMenu',
})

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
// 基于 BaseConfig 的 <a-app> 上下文取 message 实例（组件环境推荐用法）
const [message] = useMessage()

const displayName = computed(
  () => auth.user?.name || auth.user?.username || t('common.userMenu.guest'),
)

async function onMenuClick({ key }: { key: string | number }): Promise<void> {
  if (key !== 'logout') return
  await auth.logout()
  message.success(t('auth.logoutSuccess'))
  await router.replace({ name: 'login' })
}
</script>
