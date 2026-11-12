<template>
  <BaseConfig>
    <a-layout class="min-h-screen bg-ant-container">
      <a-layout-header class="flex items-center justify-between px-6">
        <span class="text-ant-text text-base font-bold">vue3-ts-starter</span>
        <div class="flex items-center gap-4">
          <a-menu mode="horizontal" :selected-keys="[route.path]" class="w-auto !bg-transparent">
            <a-menu-item v-for="item in menuItems" :key="item.key" @click="router.push(item.key)">
              {{ item.label }}
            </a-menu-item>
          </a-menu>
          <a-segmented
            v-model:value="darkMode"
            :options="themeModeOptions"
            size="small"
            :aria-label="t('common.themeLabel')"
          />
          <a-select
            :value="locale"
            :options="localeOptions"
            size="small"
            class="w-24"
            :aria-label="t('common.langLabel')"
            @change="onLocaleChange"
          />
        </div>
      </a-layout-header>
      <a-layout-content class="p-6">
        <RouterView />
      </a-layout-content>
    </a-layout>
  </BaseConfig>
</template>

<script setup lang="ts">
import { RouterView, useRoute, useRouter } from 'vue-router'

import BaseConfig from '@/components/config/base.vue'
import { useDarkMode } from '@/composables/theme'
import { useAppStore, type AppLocale } from '@/stores/app'

import { useI18n } from 'vue-i18n'

import { computed } from 'vue'

const appStore = useAppStore()
const { locale } = storeToRefs(appStore)

// useI18n/t、useRoute/useRouter、computed、storeToRefs 均由 unplugin-auto-import 自动导入
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { darkMode } = useDarkMode()

const menuItems = computed(() => [
  { key: '/', label: t('nav.home') },
  { key: '/about', label: t('nav.about') },
  { key: '/demo/crud', label: t('nav.crudDemo') },
])

const localeOptions = [
  { label: '中文', value: 'zh-CN' },
  { label: 'English', value: 'en-US' },
]

const themeModeOptions = computed(() => [
  { label: t('common.light'), value: 'light' },
  { label: t('common.dark'), value: 'dark' },
  { label: t('common.auto'), value: 'auto' },
])

// 走 store 的 setLocale，而非直接写 store.locale：
// 切换语言要同步 i18n、localStorage 与 <html lang>
function onLocaleChange(value: string | number) {
  appStore.setLocale(value as AppLocale)
}
</script>
