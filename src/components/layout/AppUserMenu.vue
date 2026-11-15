<template>
  <a-dropdown :trigger="['click']">
    <button
      type="button"
      class="flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-md pl-1 pr-2 transition-colors hover:bg-ant-fill-tertiary"
      :aria-label="t('common.userMenuLabel')"
    >
      <a-avatar :size="26" class="bg-ant-primary text-ant-primary-text text-xs">
        {{ t('app.name').slice(0, 1) }}
      </a-avatar>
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

import { useI18n } from 'vue-i18n'

defineOptions({
  name: 'AppUserMenu',
})

const { t } = useI18n()
// 基于 BaseConfig 的 <a-app> 上下文取 message 实例（组件环境推荐用法）
const [message] = useMessage()

/** 暂无登录/用户体系，菜单项为占位演示动作 */
function onMenuClick({ key }: { key: string | number }) {
  // 个人中心/偏好设置/退出登录：后续接入真实登录后接线
  if (key === 'logout') {
    message.info(t('common.userMenu.logoutPlaceholder'))
  }
}
</script>
