<template>
  <a
    href="/"
    class="flex h-16 shrink-0 cursor-pointer items-center justify-center gap-2 overflow-hidden border-b border-ant-border px-2"
    :title="t('app.name')"
    @click.prevent="router.push('/')"
  >
    <!-- 液态盘 Logo：主色圆环 + 中间高光，currentColor 跟随主题 token，深浅色与折叠态都稳定 -->
    <svg viewBox="0 0 32 32" class="h-8 w-8 shrink-0 text-ant-primary">
      <rect
        width="32"
        height="32"
        rx="7"
        :fill="isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.045)'"
      />
      <circle cx="16" cy="16" r="9" fill="currentColor" />
      <path
        d="M10.6 16.6 Q16 8.6 21.6 15.6 Q17.2 15.2 16.1 16.6 Q15.3 14.4 10.6 16.6Z"
        fill="rgba(255,255,255,0.85)"
      />
    </svg>
    <div v-show="!collapsed" class="min-w-0 leading-tight">
      <div class="truncate text-base font-bold text-ant-text">{{ t('app.name') }}</div>
      <div class="truncate text-xs text-ant-text-secondary">{{ t('app.tagline') }}</div>
    </div>
  </a>
</template>

<script setup lang="ts">
// t、computed 由 unplugin-auto-import 自动导入
import { useRouter } from 'vue-router'

import { useDarkMode } from '@/composables/theme'

import { useI18n } from 'vue-i18n'

defineProps<{
  /** 左栏是否折叠：折叠时只显示 Logo 图标，隐藏项目名 */
  collapsed?: boolean
}>()

defineOptions({
  name: 'AppLogo',
})

const { t } = useI18n()
const router = useRouter()
const { isDark } = useDarkMode()
</script>
