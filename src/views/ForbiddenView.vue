<template>
  <div class="py-16 text-center">
    <div class="text-5xl font-bold text-ant-error">403</div>
    <h2 class="mt-3 text-xl font-semibold">{{ t('forbidden.title') }}</h2>
    <p class="mt-2 text-ant-text-secondary">{{ t('forbidden.desc') }}</p>
    <p v-if="from" class="mt-1 text-sm text-ant-text-tertiary">
      {{ t('forbidden.from', { path: from }) }}
    </p>
    <a-button class="mt-5" type="primary" @click="router.push('/')">
      {{ t('forbidden.backHome') }}
    </a-button>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'ForbiddenView' })

const { t } = useI18n()
const router = useRouter()
const route = useRoute()

/** 来源路径仅用于展示，不参与回跳（避免权限修复前反复撞 403） */
const from = computed(() => (typeof route.query.from === 'string' ? route.query.from : ''))
</script>
