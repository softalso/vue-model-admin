<template>
  <BaseConfig>
    <a-layout class="min-h-screen bg-ant-container">
      <a-layout-header class="flex items-center justify-between px-6">
        <span class="text-ant-text text-base font-bold">vue3-ts-starter</span>
        <div class="flex items-center gap-4">
          <a-menu mode="horizontal" :selected-keys="[route.path]" class="w-auto !bg-transparent">
            <template v-for="item in menuItems" :key="item.key">
              <a-submenu v-if="item.children" :key="item.key">
                <template #title>{{ item.label }}</template>
                <a-menu-item
                  v-for="child in item.children"
                  :key="child.key"
                  @click="router.push(child.key)"
                >
                  {{ child.label }}
                </a-menu-item>
              </a-submenu>
              <a-menu-item v-else :key="item.key" @click="router.push(item.key)">
                {{ item.label }}
              </a-menu-item>
            </template>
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
import { MODEL_BUNDLES, MODEL_KEYS } from '@/models'

import { useI18n } from 'vue-i18n'

const appStore = useAppStore()
const { locale } = storeToRefs(appStore)

// useI18n/t、useRoute/useRouter、computed、storeToRefs 均由 unplugin-auto-import 自动导入
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { darkMode } = useDarkMode()

/** 菜单节点：有 children 渲染为横向子菜单 */
interface MenuNode {
  key: string
  label: string
  children?: { key: string; label: string }[]
}

/** 数据表导航：依次列出模型注册表中的 8 张表 */
const modelNavItems = computed(() =>
  MODEL_KEYS.map((key) => ({
    key: `/models/${key}`,
    label: MODEL_BUNDLES[key].model.title,
  })),
)

const menuItems = computed<MenuNode[]>(() => [
  { key: '/', label: t('nav.home') },
  { key: '/about', label: t('nav.about') },
  { key: '/models', label: t('nav.models'), children: modelNavItems.value },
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
