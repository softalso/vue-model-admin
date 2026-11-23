<template>
  <ModelCrudPage :model="ordersModel" :api="ordersApi">
    <!-- 布局树 slot 节点演示：注入到「配货信息」区（自由排版里的 orders-free-banner 占位） -->
    <template #orders-free-banner>
      <div
        class="w-full rounded-lg bg-gradient-to-r from-ant-primary-bg to-ant-fill-secondary border border-ant-primary-border px-4 py-3 dark:from-zinc-800 dark:to-zinc-700"
      >
        <div class="text-ant-primary text-sm font-semibold">{{ t('orders.promoTitle') }}</div>
        <div class="text-xs text-ant-text-secondary">{{ t('orders.promoDesc') }}</div>
      </div>
    </template>
  </ModelCrudPage>
</template>

<script setup lang="ts">
import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import { ordersApi, ordersModel } from './model'

const { t } = useI18n()
</script>
