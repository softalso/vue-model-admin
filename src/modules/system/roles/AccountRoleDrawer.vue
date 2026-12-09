<template>
  <a-drawer
    :open="open"
    :title="t('system.roles.memberTitle')"
    :size="620"
    @close="emit('update:open', false)"
  >
    <p class="text-ant-text-secondary mb-3 text-sm">{{ t('system.roles.memberHint') }}</p>

    <ProSearch
      class="mb-3"
      :fields="searchFields"
      :initial-values="initialSearch"
      :submitting="loading"
      @search="onSearch"
      @reset="onReset"
    />

    <a-table
      :columns="columns"
      :data-source="accounts"
      :loading="loading"
      :pagination="pagination"
      row-key="id"
      size="small"
      @change="onTableChange"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'role'">
          <a-select
            :value="record.roleCode"
            :options="roleSelectOptions"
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
import type { TableColumnsType, TablePaginationConfig } from 'antdv-next'
import { useI18n } from 'vue-i18n'

import type { SearchField } from '@/c/pro-search/types'
import ProSearch from '@/c/pro-search/ProSearch.vue'
import { useApp } from '@/composables/app'
import { useAuthStore } from '@/stores/auth'

import { fetchAccounts, updateAccountRole } from './api'
import { assessRoleChange } from './lockout'
import type { AccountRow, RoleOption } from './types'
import { useLockoutConfirm } from './useLockoutConfirm'

defineOptions({ name: 'AccountRoleDrawer' })

const props = defineProps<{
  open: boolean
  /** 角色下拉选项（含解析后的有效权限，供防自锁判定） */
  roleOptions: RoleOption[]
  /** 是否拥有 system.roles:edit */
  canEdit: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  changed: [account: AccountRow]
}>()

const { t } = useI18n()
const { message } = useApp()
const auth = useAuthStore()
const { confirm: confirmLockout } = useLockoutConfirm()

const accounts = ref<AccountRow[]>([])
const total = ref(0)
const loading = ref(false)
const pageIndex = ref(1)
const pageSize = ref(10)
const query = ref<{ keyword?: string; roleCode?: string }>({})

const initialSearch = { keyword: '', roleCode: '' }

const columns = computed<TableColumnsType>(() => [
  { title: t('system.roles.account'), dataIndex: 'username', key: 'username', width: 120 },
  { title: t('system.roles.accountName'), dataIndex: 'name', key: 'name', width: 120 },
  { title: t('system.roles.memberRole'), key: 'role', width: 200 },
  { title: '', key: 'locked', width: 90 },
])

const roleSelectOptions = computed(() =>
  props.roleOptions.map((role) => ({ label: `${role.name}（${role.code}）`, value: role.code })),
)

const searchFields = computed<SearchField[]>(() => [
  {
    field: 'keyword',
    label: t('system.roles.searchAccount'),
    type: 'input',
    span: 12,
    placeholder: t('system.roles.searchAccountPlaceholder'),
  },
  {
    field: 'roleCode',
    label: t('system.roles.memberRole'),
    type: 'select',
    span: 12,
    options: roleSelectOptions.value,
  },
])

const pagination = computed<TablePaginationConfig>(() => ({
  current: pageIndex.value,
  pageSize: pageSize.value,
  total: total.value,
  pageSizeOptions: [10, 20, 50],
  showSizeChanger: true,
  showTotal: (count: number) => t('proTable.total', { total: count }),
}))

async function load(): Promise<void> {
  loading.value = true
  try {
    const result = await fetchAccounts({
      page: pageIndex.value,
      pageSize: pageSize.value,
      keyword: query.value.keyword,
      roleCode: query.value.roleCode,
    })
    accounts.value = result.rows
    total.value = result.total
  } finally {
    loading.value = false
  }
}

async function onSearch(params: Record<string, unknown>): Promise<void> {
  const keyword = typeof params.keyword === 'string' ? params.keyword.trim() : ''
  const roleCode = typeof params.roleCode === 'string' ? params.roleCode : ''
  query.value = { keyword: keyword || undefined, roleCode: roleCode || undefined }
  pageIndex.value = 1
  await load()
}

async function onReset(): Promise<void> {
  query.value = {}
  pageIndex.value = 1
  await load()
}

function onTableChange(pager: TablePaginationConfig): void {
  pageIndex.value = pager.current ?? 1
  pageSize.value = pager.pageSize ?? pageSize.value
  void load()
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    query.value = {}
    pageIndex.value = 1
    void load()
  },
  { immediate: true },
)

async function changeRole(target: unknown, value: unknown): Promise<void> {
  const record = target as AccountRow
  const roleCode = String(value ?? '')
  if (!roleCode || roleCode === record.roleCode) return

  // 改绑自身账号：目标角色可能让自己失去角色管理能力
  if (record.id === auth.user?.id) {
    const currentRole = props.roleOptions.find((role) => role.code === record.roleCode)
    const nextRole = props.roleOptions.find((role) => role.code === roleCode)
    if (currentRole && nextRole) {
      if (!(await confirmLockout(assessRoleChange(currentRole, nextRole)))) {
        // 取消后重置下拉显示（记录未变，列表需重新求值）
        accounts.value = [...accounts.value]
        return
      }
    }
  }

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
