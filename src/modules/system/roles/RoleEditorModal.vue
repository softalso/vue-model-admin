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
            <a-input
              v-model:value="name"
              :disabled="readonly"
              :maxlength="ROLE_NAME_MAX_LENGTH"
              show-count
            />
          </a-form-item>
        </a-col>
      </a-row>
    </a-form>

    <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <span class="font-medium">{{ t('system.roles.matrix') }}</span>
        <span class="text-ant-text-secondary text-xs">
          {{ t('system.roles.emptyMatrixHint') }}
        </span>
      </div>
      <a-space :size="8">
        <a-button size="small" :disabled="readonly || !matrixRows.length" @click="invertMenus">
          {{ t('system.roles.invertMenus') }}
        </a-button>
        <a-button
          size="small"
          :disabled="readonly || (!selectedMenus.length && !permissions.length)"
          @click="clearAll"
        >
          {{ t('system.roles.clearAll') }}
        </a-button>
      </a-space>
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
      <template #headerCell="{ column }">
        <template v-if="column.key === 'menu'">
          <a-checkbox
            :checked="menuCheckState.checked"
            :indeterminate="menuCheckState.indeterminate"
            :disabled="readonly || !matrixRows.length"
            :aria-label="t('system.roles.selectAllMenus')"
            @change="onAllMenusChange(checkedOf($event))"
          />
          <span class="ml-2">{{ t('system.roles.menuColumn') }}</span>
        </template>
        <template v-else-if="actionOf(column.key)">
          <a-checkbox
            :checked="actionCheckState(actionOf(column.key)).checked"
            :indeterminate="actionCheckState(actionOf(column.key)).indeterminate"
            :disabled="readonly || !actionMenus(actionOf(column.key)).length"
            :aria-label="
              t('system.roles.selectActionAll', { action: actionLabel(actionOf(column.key)) })
            "
            @change="onAllActionChange(actionOf(column.key), checkedOf($event))"
          />
          <span class="ml-2">{{ actionLabel(actionOf(column.key)) }}</span>
        </template>
        <template v-else>{{ column.title }}</template>
      </template>

      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'menu'">
          <a-checkbox
            :checked="selectedMenus.includes(record.key)"
            :disabled="readonly"
            :aria-label="`${menuLabel(record.key)} ${t('system.roles.menuColumn')}`"
            @change="onMenuChange(record.key, checkedOf($event))"
          >
            {{ menuLabel(record.key) }}
          </a-checkbox>
        </template>
        <template v-else>
          <span :title="actionHint(record, actionOf(column.key))">
            <a-checkbox
              :checked="hasPermissionCode(permissions, record.key, actionOf(column.key))"
              :disabled="
                readonly ||
                !selectedMenus.includes(record.key) ||
                !record.actions.includes(actionOf(column.key))
              "
              :aria-label="`${menuLabel(record.key)} ${actionLabel(actionOf(column.key))}`"
              @change="onActionChange(record.key, actionOf(column.key), checkedOf($event))"
            />
          </span>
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
  parsePermissionCode,
  permissionCode,
  ROLE_CODE_PATTERN,
  ROLE_NAME_MAX_LENGTH,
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

/** 动作标题：复用 modelCrud.* 文案 */
function actionLabel(action: string): string {
  return t(`modelCrud.${action}`)
}

/** 矩阵里出现过的全部菜单键（批量操作的数据源） */
const allMenuKeys = computed(() => matrixRows.value.map((row) => row.key))

/** 菜单列头全选态 */
const menuCheckState = computed(() => {
  const total = allMenuKeys.value.length
  const selected = allMenuKeys.value.filter((key) => selectedMenus.value.includes(key)).length
  return {
    checked: total > 0 && selected === total,
    indeterminate: selected > 0 && selected < total,
  }
})

/** 支持指定动作的菜单键 */
function actionMenus(action: string): string[] {
  return matrixRows.value.filter((row) => row.actions.includes(action)).map((row) => row.key)
}

/** 动作列头全选态：只统计支持该动作的菜单 */
function actionCheckState(action: string): { checked: boolean; indeterminate: boolean } {
  const menuKeys = actionMenus(action)
  const selected = menuKeys.filter((key) =>
    hasPermissionCode(permissions.value, key, action),
  ).length
  return {
    checked: menuKeys.length > 0 && selected === menuKeys.length,
    indeterminate: selected > 0 && selected < menuKeys.length,
  }
}

/** 禁用动作复选框的提示：不支持该动作 / 尚未勾选菜单 */
function actionHint(target: unknown, action: string): string | undefined {
  const row = target as { key: string; actions: string[] }
  if (!row.actions.includes(action)) return t('system.roles.actionUnsupported')
  if (!selectedMenus.value.includes(row.key)) return t('system.roles.menuRequired')
  return undefined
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
    // 复制默认重新生成可编辑的编码（名称变化会继续联动），冲突时由服务端 409 提示
    code.value = suggestRoleCode(name.value)
    selectedMenus.value = [...source.menus]
    permissions.value = [...source.permissions]
    codeTouched.value = false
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

/** 菜单列头：全选 / 取消全选（取消时同步清空全部动作） */
function onAllMenusChange(checked: boolean): void {
  if (props.readonly) return
  if (checked) {
    selectedMenus.value = [...allMenuKeys.value]
    return
  }
  selectedMenus.value = []
  permissions.value = []
}

/** 动作列头：对所有支持该动作的菜单批量勾选 / 取消 */
function onAllActionChange(action: string, checked: boolean): void {
  if (props.readonly) return
  const menuKeys = actionMenus(action)

  if (checked) {
    const nextMenus = new Set(selectedMenus.value)
    const nextPermissions = new Set(permissions.value)
    for (const key of menuKeys) {
      nextMenus.add(key)
      nextPermissions.add(permissionCode(key, action))
    }
    selectedMenus.value = [...nextMenus]
    permissions.value = [...nextPermissions]
    return
  }

  const target = new Set<string>(menuKeys.map((key) => permissionCode(key, action)))
  permissions.value = permissions.value.filter((code) => !target.has(code))
}

/** 反选菜单：未选中的变为选中（不带动作），已选中的取消并清掉其动作 */
function invertMenus(): void {
  if (props.readonly) return
  const current = new Set(selectedMenus.value)
  const next = allMenuKeys.value.filter((key) => !current.has(key))
  const allowed = new Set(next)
  selectedMenus.value = next
  permissions.value = permissions.value.filter((code) => {
    const parsed = parsePermissionCode(code)
    return parsed !== null && allowed.has(parsed.menuKey)
  })
}

/** 清空菜单与动作 */
function clearAll(): void {
  if (props.readonly) return
  selectedMenus.value = []
  permissions.value = []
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
  if (normalizedName.length > ROLE_NAME_MAX_LENGTH) {
    message.error(t('system.roles.nameTooLong', { max: ROLE_NAME_MAX_LENGTH }))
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
