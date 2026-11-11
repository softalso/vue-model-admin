<script setup lang="ts">
import type { TableColumnsType } from 'antdv-next'

// useI18n / t、computed 由 unplugin-auto-import 自动导入
const { t } = useI18n()

interface Command {
  cmd: string
  desc: string
}

const commands: Command[] = [
  { cmd: 'npm run dev', desc: 'start dev server' },
  { cmd: 'npm run build', desc: 'type-check + production build' },
  { cmd: 'npm run lint / lint:fix', desc: 'eslint check / fix' },
  { cmd: 'npm run format / format:check', desc: 'prettier format / verify' },
  { cmd: 'npm run type-check', desc: 'vue-tsc type-check only' },
]

const columns = computed<TableColumnsType<Command>>(() => [
  { title: t('about.colCmd'), dataIndex: 'cmd', key: 'cmd' },
  { title: t('about.colDesc'), dataIndex: 'desc', key: 'desc' },
])
</script>

<template>
  <section class="max-w-3xl">
    <h2 class="mb-2 text-2xl font-bold text-ant-primary">{{ t('about.title') }}</h2>
    <p class="mb-6 text-ant-text-secondary">{{ t('about.desc') }}</p>

    <a-alert type="info" show-icon class="mb-6">
      <template #message>{{ t('about.tip') }}</template>
    </a-alert>

    <h3 class="mb-3 text-lg font-semibold">{{ t('about.commands') }}</h3>
    <a-table
      :columns="columns"
      :data-source="commands"
      :pagination="false"
      size="middle"
      class="mb-8 rounded-lg"
    />

    <h3 class="mb-3 text-lg font-semibold">{{ t('about.commit') }}</h3>
    <a-alert type="success" show-icon class="mb-2">
      <template #message>{{ t('about.commitTip') }}</template>
    </a-alert>
  </section>
</template>
