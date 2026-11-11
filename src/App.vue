<script setup lang="ts">
import { ConfigProvider } from 'antdv-next'
import zhCN from 'antdv-next/locale/zh_CN'
import { RouterView, useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()

const menuItems = [
  { key: '/', label: '首页' },
  { key: '/about', label: '关于' },
]
</script>

<template>
  <ConfigProvider :locale="zhCN" :theme="{ token: { colorPrimary: '#2563eb' } }">
    <a-app>
      <a-layout class="min-h-screen bg-ant-container">
        <a-layout-header class="flex items-center justify-between px-6">
          <span class="text-ant-text-light-solid text-base font-bold">vue3-ts-starter</span>
          <a-menu mode="horizontal" :selected-keys="[route.path]" class="w-auto !bg-transparent">
            <a-menu-item v-for="item in menuItems" :key="item.key" @click="router.push(item.key)">
              {{ item.label }}
            </a-menu-item>
          </a-menu>
        </a-layout-header>
        <a-layout-content class="p-6">
          <RouterView />
        </a-layout-content>
      </a-layout>
    </a-app>
  </ConfigProvider>
</template>
