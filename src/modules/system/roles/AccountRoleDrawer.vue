<template>
  <a-drawer
    :open="open"
    :title="t('system.roles.memberTitle')"
    :size="560"
    @close="emit('update:open', false)"
  >
    <p class="text-ant-text-secondary mb-3 text-sm">{{ t('system.roles.memberHint') }}</p>
    <a-table
      :columns="columns"
      :data-source="accounts"
      :loading="loading"
      :pagination="false"
      row-key="id"
      size="small"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'role'">
          <a-select
            :value="record.roleCode"
            :options="roleOptions"
            :disabled="record.locked || !canEdit"
            class="w-44"
            @change="(value: unknown) => changeRole(record, value)"
          />
        </template>
        <template v-else-if="column.key === 'locked'">
          <a-tag v-if="record.locked">{{ t('system.roles.lockedAccount') }}</a-tag>
        </template>
      </template>
    </a-table>
  </a-drawer>
</template>

<script setup lang="ts">
import type { TableColumnsType } from 'antdv-next'
import { useI18n } from 'vue-i18n'

import { useApp } from '@/composables/app'

import { fetchAccounts, updateAccountRole } from './api'
import type { AccountRow, Role } from './types'

defineOptions({ name: 'AccountRoleDrawer' })

const props = defineProps<{
  open: boolean
  roles: Role[]
  /** 是否拥有 system.roles:edit */
  canEdit: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  changed: [account: AccountRow]
}>()

const { t } = useI18n()
const { message } = useApp()

const accounts = ref<AccountRow[]>([])
const loading = ref(false)

const columns = computed<TableColumnsType>(() => [
  { title: t('system.roles.account'), dataIndex: 'username', key: 'username', width: 120 },
  { title: t('system.roles.accountName'), dataIndex: 'name', key: 'name', width: 140 },
  { title: t('system.roles.memberRole'), key: 'role', width: 200 },
  { title: '', key: 'locked', width: 100 },
])

const roleOptions = computed(() =>
  props.roles.map((role) => ({ label: `${role.name}（${role.code}）`, value: role.code })),
)

async function load(): Promise<void> {
  loading.value = true
  try {
    accounts.value = await fetchAccounts()
  } finally {
    loading.value = false
  }
}

watch(
  () => props.open,
  (open) => {
    if (open) void load()
  },
  { immediate: true },
)

async function changeRole(target: unknown, value: unknown): Promise<void> {
  const record = target as AccountRow
  const roleCode = String(value ?? '')
  if (!roleCode || roleCode === record.roleCode) return
  try {
    const updated = await updateAccountRole(record.id, roleCode)
    Object.assign(record, updated)
    message.success(t('system.roles.memberUpdated'))
    emit('changed', updated)
  } finally {
    // 失败时重置下拉显示（记录未变，列表需重新求值）
    accounts.value = [...accounts.value]
  }
}
</script>
