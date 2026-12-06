<template>
  <a-modal
    :open="open"
    :title="modalTitle"
    :width="900"
    :confirm-loading="submitting"
    centered
    @ok="onOk"
    @cancel="close"
  >
    <a-form layout="vertical" class="mt-2">
      <a-row :gutter="16">
        <a-col :span="12">
          <a-form-item :label="t('system.roles.code')" required>
            <a-input
              v-model:value="code"
              :disabled="readonly || mode === 'edit'"
              @input="markCodeTouched"
            />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item :label="t('system.roles.name')" required>
            <a-input v-model:value="name" :disabled="readonly" />
          </a-form-item>
        </a-col>
      </a-row>
    </a-form>

    <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
      <span class="font-medium">{{ t('system.roles.matrix') }}</span>
      <span class="text-ant-text-secondary text-xs">{{ t('system.roles.emptyMatrixHint') }}</span>
    </div>

    <a-table
      :columns="matrixColumns"
      :data-source="matrixRows"
      :pagination="false"
      size="small"
      bordered
      row-key="key"
      :scroll="{ x: 760 }"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'menu'">
          <a-checkbox
            :checked="selectedMenus.includes(record.key)"
            :disabled="readonly"
            @change="onMenuChange(record.key, checkedOf($event))"
          >
            {{ menuLabel(record.key) }}
          </a-checkbox>
        </template>
        <template v-else>
          <a-checkbox
            :checked="hasPermissionCode(permissions, record.key, actionOf(column.key))"
            :disabled="
              readonly ||
              !selectedMenus.includes(record.key) ||
              !record.actions.includes(actionOf(column.key))
            "
            @change="onActionChange(record.key, actionOf(column.key), checkedOf($event))"
          />
        </template>
      </template>
    </a-table>

    <template #footer>
      <a-space>
        <a-button @click="close">{{
          readonly ? t('common.close') : t('modelCrud.cancel')
        }}</a-button>
        <a-button v-if="!readonly" type="primary" :loading="submitting" @click="onOk">
          {{ t('system.roles.save') }}
        </a-button>
      </a-space>
    </template>
  </a-modal>
</template>

<script setup lang="ts">
import type { TableColumnsType } from 'antdv-next'

import { useApp } from '@/composables/app'
import type { MenuKey } from '@/types/menu'
import type { ScopedPermission } from '@/types/permission'

import {
  hasPermissionCode,
  matrixActionColumns,
  matrixRows as buildMatrixRows,
  ROLE_CODE_PATTERN,
  suggestRoleCode,
  withPermission,
  withoutMenuPermissions,
} from './matrix'
import type { Role, RoleEditorMode, RoleMeta, RolePayload } from './types'

defineOptions({ name: 'RoleEditorModal' })

const props = defineProps<{
  open: boolean
  mode: RoleEditorMode
  role: Role | null
  meta: RoleMeta | null
  /** admin 角色只读 */
  readonly?: boolean
  submitting?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: RolePayload]
}>()

const { t } = useI18n()
const { message } = useApp()

const code = ref('')
const name = ref('')
const selectedMenus = ref<string[]>([])
const permissions = ref<string[]>([])
/** 用户手改过编码后，不再按名称自动建议 */
const codeTouched = ref(false)

const modalTitle = computed(() => {
  if (props.mode === 'create') return t('system.roles.createTitle')
  if (props.mode === 'copy') return t('system.roles.copyTitle')
  return t('system.roles.editTitle')
})

const matrixRows = computed(() => buildMatrixRows(props.meta))

const matrixColumns = computed<TableColumnsType>(() => [
  {
    title: t('system.roles.menuColumn'),
    dataIndex: 'key',
    key: 'menu',
    width: 180,
  },
  ...matrixActionColumns(props.meta).map((action) => ({
    title: t(`modelCrud.${action}`),
    key: `action:${action}`,
    width: 96,
    align: 'center' as const,
  })),
])

/** 列 key 里取出动作码（`action:edit` → `edit`） */
function actionOf(columnKey: string | number | undefined): string {
  const key = typeof columnKey === 'string' ? columnKey : ''
  return key.startsWith('action:') ? key.slice('action:'.length) : ''
}

/** 菜单标题：业务表复用 model.*，系统菜单复用角色管理标题 */
function menuLabel(key: string): string {
  if (key.startsWith('model.')) return t(`model.${key.slice('model.'.length)}`)
  if (key === 'system.roles') return t('system.roles.title')
  return key
}

function close(): void {
  emit('update:open', false)
}

function markCodeTouched(): void {
  codeTouched.value = true
}

/** 复选框 change 事件取值（不直接依赖 antd 事件类型） */
function checkedOf(event: unknown): boolean {
  if (!event || typeof event !== 'object' || !('target' in event)) return false
  const target = (event as { target?: { checked?: unknown } }).target
  return target?.checked === true
}

function hydrate(): void {
  const source = props.role
  if (props.mode === 'edit' && source) {
    code.value = source.code
    name.value = source.name
    selectedMenus.value = [...source.menus]
    permissions.value = [...source.permissions]
    codeTouched.value = true
    return
  }
  if (props.mode === 'copy' && source) {
    name.value = `${source.name}${t('system.roles.copySuffix')}`
    // 复制默认给出可编辑的新编码；冲突时由服务端 409 提示
    code.value = `${source.code}-copy`.slice(0, 32)
    selectedMenus.value = [...source.menus]
    permissions.value = [...source.permissions]
    codeTouched.value = true
    return
  }
  code.value = ''
  name.value = ''
  selectedMenus.value = []
  permissions.value = []
  codeTouched.value = false
}

watch(
  () => [props.open, props.mode, props.role] as const,
  ([open]) => {
    if (open) hydrate()
  },
  { immediate: true },
)

// 新建 / 复制时按名称建议编码；中文名称回退随机编码，用户始终可手填
watch(name, (value) => {
  if (!props.open || props.mode === 'edit' || codeTouched.value) return
  code.value = suggestRoleCode(value)
})

function onMenuChange(menuKey: string, checked: boolean): void {
  if (checked) {
    if (!selectedMenus.value.includes(menuKey))
      selectedMenus.value = [...selectedMenus.value, menuKey]
    return
  }
  selectedMenus.value = selectedMenus.value.filter((key) => key !== menuKey)
  permissions.value = withoutMenuPermissions(permissions.value, menuKey)
}

function onActionChange(menuKey: string, action: string, checked: boolean): void {
  // 勾选动作自动带出菜单
  if (checked && !selectedMenus.value.includes(menuKey)) {
    selectedMenus.value = [...selectedMenus.value, menuKey]
  }
  permissions.value = withPermission(permissions.value, menuKey, action, checked)
}

function onOk(): void {
  if (props.readonly) return close()
  const normalizedCode = code.value.trim()
  if (!normalizedCode) {
    message.error(t('system.roles.codeRequired'))
    return
  }
  if (!ROLE_CODE_PATTERN.test(normalizedCode)) {
    message.error(t('system.roles.codeInvalid'))
    return
  }
  const normalizedName = name.value.trim()
  if (!normalizedName) {
    message.error(t('system.roles.nameRequired'))
    return
  }
  emit('submit', {
    code: normalizedCode,
    name: normalizedName,
    menus: [...selectedMenus.value] as MenuKey[],
    permissions: [...permissions.value] as ScopedPermission[],
  })
}
</script>
