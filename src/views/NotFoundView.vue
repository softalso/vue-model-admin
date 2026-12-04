<template>
  <div class="py-16 text-center">
    <div class="text-5xl font-bold text-ant-primary">404</div>
    <h2 class="mt-3 text-xl font-semibold">{{ t('notFound.title') }}</h2>
    <p class="mt-2 text-ant-text-secondary">{{ t('notFound.desc') }}</p>
    <a-button class="mt-5" type="primary" @click="router.push('/')">
      {{ t('notFound.backHome') }}
    </a-button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

const { t } = useI18n()
const router = useRouter()
</script>
