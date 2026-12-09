<template>
  <a-card variant="borderless">
    <ProSearch
      class="mb-3"
      :fields="searchFields"
      :initial-values="initialSearch"
      :submitting="loading"
      @search="onSearch"
      @reset="onReset"
    />

    <ProTable
      :columns="columns"
      :data-source="roles"
      :loading="loading"
      :pagination="pagination"
      row-key="id"
      size="middle"
      :scroll="{ x: 960 }"
      bordered
      show-column-settings
      column-resizable
      @change="onTableChange"
    >
      <template #toolbar-left>
        <span class="text-ant-text-secondary text-sm">
          {{ t('system.roles.total', { count: total }) }}
        </span>
      </template>
      <template #toolbar>
        <a-button v-if="canAdd" type="primary" size="small" @click="openCreate">
          {{ t('system.roles.create') }}
        </a-button>
      </template>
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'menus'">{{ record.menus.length }}</template>
        <template v-else-if="column.key === 'permissions'">{{
          record.permissions.length
        }}</template>
        <template v-else-if="column.key === 'members'">{{ record.memberCount }}</template>
        <template v-else-if="column.key === 'type'">
          <a-tag :color="record.system ? 'blue' : 'default'">
            {{ record.system ? t('system.roles.systemTag') : t('system.roles.customTag') }}
          </a-tag>
        </template>
        <template v-else-if="column.key === 'operation'">
          <a-space wrap :size="4">
            <a-button type="link" size="small" :disabled="!canEdit" @click="openEdit(record)">
              {{ t('modelCrud.edit') }}
            </a-button>
            <a-button type="link" size="small" :disabled="!canAdd" @click="openCopy(record)">
              {{ t('system.roles.copy') }}
            </a-button>
            <a-button
              v-if="canDelete"
              type="link"
              size="small"
              danger
              :disabled="record.system"
              @click="openDelete(record)"
            >
              {{ t('modelCrud.delete') }}
            </a-button>
            <a-button type="link" size="small" @click="openMembers">
              {{ t('system.roles.members') }}
            </a-button>
          </a-space>
        </template>
      </template>
    </ProTable>

    <RoleEditorModal
      v-model:open="editorOpen"
      :mode="editorMode"
      :role="editorRole"
      :meta="meta"
      :readonly="editorMode === 'edit' && editorRole?.code === 'admin'"
      :submitting="submitting"
      @submit="onSubmit"
    />

    <a-modal
      v-model:open="deleteOpen"
      :title="t('modelCrud.deleteConfirmTitle')"
      :confirm-loading="deletingBusy"
      centered
      @ok="confirmDelete"
    >
      <p>{{ t('system.roles.deleteConfirm', { name: deleting?.name ?? '' }) }}</p>
      <template v-if="deleting && deleting.memberCount > 0">
        <p class="text-ant-text-secondary mt-2 text-sm">
          {{ t('system.roles.deleteMembersHint', { count: deleting.memberCount }) }}
        </p>
        <a-select
          v-model:value="transferTo"
          class="mt-2 w-full"
          :options="transferOptions"
          :placeholder="t('system.roles.transferTo')"
        />
      </template>
    </a-modal>

    <AccountRoleDrawer
      v-model:open="membersOpen"
      :role-options="roleOptions"
      :can-edit="canEdit"
      @changed="onAccountChanged"
    />
  </a-card>
</template>

<script setup lang="ts">
import type { TableColumnsType } from 'antdv-next'
import { useI18n } from 'vue-i18n'

import type { SearchField } from '@/c/pro-search/types'
import ProSearch from '@/c/pro-search/ProSearch.vue'
import ProTable from '@/c/pro-table/ProTable.vue'
import { useApp } from '@/composables/app'
import { usePermission } from '@/composables/usePermission'
import { broadcastPermissionChange, onRbacChanged } from '@/composables/useAuthSync'
import { useAuthStore } from '@/stores/auth'

import AccountRoleDrawer from './AccountRoleDrawer.vue'
import RoleEditorModal from './RoleEditorModal.vue'
import {
  createRole,
  deleteRole,
  fetchRoleMeta,
  fetchRoleOptions,
  fetchRoles,
  updateRole,
} from './api'
import { assessRoleChange } from './lockout'
import type { AccountRow, Role, RoleEditorMode, RoleMeta, RoleOption, RolePayload } from './types'
import { useLockoutConfirm } from './useLockoutConfirm'

defineOptions({ name: 'RolesView' })

const { t } = useI18n()
const { message } = useApp()
const auth = useAuthStore()
const { can, canMenu } = usePermission()
const { confirm: confirmLockout } = useLockoutConfirm()

const roles = ref<Role[]>([])
const total = ref(0)
const meta = ref<RoleMeta | null>(null)
const roleOptions = ref<RoleOption[]>([])
const loading = ref(false)

const pageIndex = ref(1)
const pageSize = ref(20)
const query = ref<{ keyword?: string; scope?: 'system' | 'custom' }>({})

const editorOpen = ref(false)
const editorMode = ref<RoleEditorMode>('create')
const editorRole = ref<Role | null>(null)
const submitting = ref(false)

const deleteOpen = ref(false)
const deleting = ref<Role | null>(null)
const transferTo = ref<string>()
const deletingBusy = ref(false)

const membersOpen = ref(false)

const canAdd = computed(() => can('add', 'system.roles'))
const canEdit = computed(() => can('edit', 'system.roles'))
const canDelete = computed(() => can('delete', 'system.roles'))

const initialSearch = { keyword: '', scope: '' }

const searchFields = computed<SearchField[]>(() => [
  {
    field: 'keyword',
    label: t('system.roles.searchKeyword'),
    type: 'input',
    span: 8,
    placeholder: t('system.roles.searchKeywordPlaceholder'),
  },
  {
    field: 'scope',
    label: t('system.roles.searchScope'),
    type: 'select',
    span: 8,
    options: [
      { label: t('system.roles.scopeAll'), value: '' },
      { label: t('system.roles.systemTag'), value: 'system' },
      { label: t('system.roles.customTag'), value: 'custom' },
    ],
  },
])

const pagination = computed(() => ({
  current: pageIndex.value,
  pageSize: pageSize.value,
  total: total.value,
}))

const columns = computed<TableColumnsType>(() => [
  { title: t('system.roles.code'), dataIndex: 'code', key: 'code', width: 150 },
  { title: t('system.roles.name'), dataIndex: 'name', key: 'name', width: 180 },
  { title: t('system.roles.menus'), key: 'menus', width: 100, align: 'center' },
  { title: t('system.roles.permissions'), key: 'permissions', width: 100, align: 'center' },
  { title: t('system.roles.members'), key: 'members', width: 100, align: 'center' },
  { title: t('system.roles.type'), key: 'type', width: 100 },
  { title: t('system.roles.operation'), key: 'operation', width: 300 },
])

const transferOptions = computed(() =>
  roleOptions.value
    .filter((role) => role.code !== deleting.value?.code)
    .map((role) => ({ label: `${role.name}（${role.code}）`, value: role.code })),
)

async function loadRoles(): Promise<void> {
  loading.value = true
  try {
    const result = await fetchRoles({
      page: pageIndex.value,
      pageSize: pageSize.value,
      keyword: query.value.keyword,
      scope: query.value.scope,
    })
    roles.value = result.rows
    total.value = result.total
  } finally {
    loading.value = false
  }
}

async function loadMeta(): Promise<void> {
  meta.value = await fetchRoleMeta()
}

/** 下拉选项独立于分页，供迁移目标与账号改绑使用 */
async function loadOptions(): Promise<void> {
  roleOptions.value = await fetchRoleOptions()
}

/** 搜索：服务端分页，关键字 / 范围由接口处理 */
async function onSearch(params: Record<string, unknown>): Promise<void> {
  const keyword = typeof params.keyword === 'string' ? params.keyword.trim() : ''
  const scope = params.scope === 'system' || params.scope === 'custom' ? params.scope : undefined
  query.value = { keyword: keyword || undefined, scope }
  pageIndex.value = 1
  await loadRoles()
}

async function onReset(): Promise<void> {
  query.value = {}
  pageIndex.value = 1
  await loadRoles()
}

async function onTableChange(current: number, size: number): Promise<void> {
  pageIndex.value = current
  pageSize.value = size
  await loadRoles()
}

/** 防自锁确认文案由 useLockoutConfirm 统一提供 */

/**
 * 角色变更后的统一收尾：
 * 1. 当前账号受影响时先刷新会话——菜单 / 按钮 / 页签清理与越权跳转都由 auth.user 变化驱动；
 * 2. 列表读取由菜单键决定（菜单负责页面 / 列表，view 只是详情动作）；
 *    被自己收回菜单时不再发注定 403 的请求，避免中断后续逻辑与重复提示。
 */
async function reloadAfterMutation(refreshSession: boolean): Promise<void> {
  // 角色 / 绑定变更对其他标签页同样生效，先广播再本地收尾
  broadcastPermissionChange()
  if (refreshSession) await auth.refreshUser()
  if (canMenu('system.roles')) {
    await Promise.all([loadRoles().catch(() => undefined), loadOptions().catch(() => undefined)])
  }
}

/** 其他标签页修改 RBAC 后重载列表与矩阵元数据（无权时不再发注定 403 的请求） */
let stopRbacSync: (() => void) | null = null

onMounted(() => {
  void loadRoles()
  void loadMeta()
  void loadOptions()
  stopRbacSync = onRbacChanged(() => {
    if (!canMenu('system.roles')) return
    void loadRoles().catch(() => undefined)
    void loadMeta().catch(() => undefined)
    void loadOptions().catch(() => undefined)
  })
})

onBeforeUnmount(() => {
  stopRbacSync?.()
  stopRbacSync = null
})

function openCreate(): void {
  editorMode.value = 'create'
  editorRole.value = null
  editorOpen.value = true
}

function openEdit(target: unknown): void {
  editorMode.value = 'edit'
  editorRole.value = target as Role
  editorOpen.value = true
}

function openCopy(target: unknown): void {
  editorMode.value = 'copy'
  editorRole.value = target as Role
  editorOpen.value = true
}

async function onSubmit(payload: RolePayload): Promise<void> {
  // 编辑自身角色：先判断是否会把自己锁在角色管理之外
  const current = editorRole.value
  if (editorMode.value === 'edit' && current && current.code === auth.user?.role) {
    if (!(await confirmLockout(assessRoleChange(current, payload)))) return
  }

  submitting.value = true
  try {
    let saved: Role
    if (editorMode.value === 'edit' && editorRole.value) {
      saved = await updateRole(editorRole.value.id, {
        name: payload.name,
        menus: payload.menus,
        permissions: payload.permissions,
      })
    } else {
      saved = await createRole(payload)
    }
    message.success(t('system.roles.saveSuccess'))
    editorOpen.value = false
    // 编辑的是当前账号所属角色时先刷新会话，再决定是否还能拉列表
    await reloadAfterMutation(auth.user?.role === saved.code)
  } finally {
    submitting.value = false
  }
}

function openDelete(target: unknown): void {
  const role = target as Role
  deleting.value = role
  transferTo.value = undefined
  deleteOpen.value = true
}

async function confirmDelete(): Promise<void> {
  const role = deleting.value
  if (!role) return
  if (role.memberCount > 0 && !transferTo.value) {
    message.error(t('system.roles.transferRequired'))
    return
  }
  // 删除自身角色时，迁移目标同样会决定自己是否还能管理角色
  if (role.code === auth.user?.role) {
    const target = roleOptions.value.find((option) => option.code === transferTo.value)
    const assessment = assessRoleChange(role, target ?? { menus: [], permissions: [] })
    if (!(await confirmLockout(assessment))) return
  }

  deletingBusy.value = true
  // 删除的可能正是当前账号所属角色（迁移后删除），会话需要跟着换绑
  const affectsCurrentUser = auth.user?.role === role.code
  try {
    await deleteRole(role.id, transferTo.value)
    message.success(t('system.roles.deleteSuccess'))
    deleteOpen.value = false
    await reloadAfterMutation(affectsCurrentUser)
  } finally {
    deletingBusy.value = false
  }
}

function openMembers(): void {
  membersOpen.value = true
}

async function onAccountChanged(account: AccountRow): Promise<void> {
  // 改绑的是当前账号时先刷新会话（角色可能变化），再按剩余权限决定是否拉列表
  await reloadAfterMutation(auth.user?.id === account.id)
}
</script>
