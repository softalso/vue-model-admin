<template>
  <section class="model-crud-page">
    <!-- 页头：模型标题 + 说明 -->
    <div class="mb-4">
      <h2 class="mb-1 text-2xl font-bold text-ant-primary">{{ model.title }}</h2>
      <p class="mb-0 text-sm text-ant-text-secondary">{{ model.desc }}</p>
    </div>

    <!-- 表格 CRUD 引擎：搜索区 + 表格（勾选/列设置/排序/分页） -->
    <ProCrudPage
      ref="crudPageRef"
      v-model:column-hidden-keys="hiddenKeys"
      :fields="searchFields"
      :columns="columns"
      :request="request"
      :build-params="buildParams"
      :row-key="rowKey"
      :selectable="editableModel"
      :page-size="10"
      scroll-y="480"
      bordered
      show-column-settings
      :column-visibility-settings="{ fixedKeys: ['dragsort', 'action'] }"
      :row-sortable="model.sortable"
      :row-sort-by-handle="model.sortable"
    >
      <template #toolbar>
        <a-button v-if="editableModel" type="primary" size="small" @click="openCreate">
          {{ t('modelCrud.add') }}
        </a-button>
      </template>

      <template #batch-actions="{ selectedKeys }">
        <a-button
          v-if="editableModel"
          type="primary"
          size="small"
          danger
          @click="confirmBatchDelete(selectedKeys)"
        >
          {{ t('modelCrud.batchDelete') }}
        </a-button>
      </template>

      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'dragsort'">
          <span class="drag-handle" draggable="true" @dragstart="onHandleDragStart(record, $event)">
            ::
          </span>
        </template>
        <template v-else-if="column.key === 'action'">
          <a-space>
            <a-button v-if="editableModel" type="link" size="small" @click="openEdit(record)">
              {{ t('modelCrud.edit') }}
            </a-button>
            <a-button
              v-if="editableModel"
              type="link"
              size="small"
              danger
              @click="confirmDelete(record)"
            >
              {{ t('modelCrud.delete') }}
            </a-button>
          </a-space>
        </template>
        <ModelCell
          v-else-if="fieldOfColumn(String(column.key))"
          :row="record"
          :field="fieldOfColumn(String(column.key))!"
        />
        <template v-else>{{ record[String(column.key)] }}</template>
      </template>
    </ProCrudPage>

    <!-- 新增 / 编辑弹窗：可编辑字段按 kind 渲染控件 -->
    <a-modal
      v-model:open="formOpen"
      :title="editingId ? t('modelCrud.edit') : t('modelCrud.add')"
      :confirm-loading="formSubmitting"
      width="640"
      :destroy-on-hidden="true"
      centered
      @ok="onFormSubmit"
    >
      <a-form ref="formRef" :model="formModel" :label-col="{ span: 5 }" layout="horizontal">
        <a-form-item
          v-for="field in formFields"
          :key="field.prop"
          :name="field.prop"
          :label="field.label"
          :rules="
            field.required ? [{ required: true, message: t('modelCrud.required') }] : undefined
          "
        >
          <!-- 下拉 / 标签多选：共用 a-select（tag 用 multiple） -->
          <a-select
            v-if="field.kind === 'select' || field.kind === 'status' || field.kind === 'tag'"
            v-model:value="formModel[field.prop] as string | number | string[] | undefined"
            class="w-full"
            :mode="field.kind === 'tag' ? 'multiple' : undefined"
            :options="(field.options ?? []) as { label: string; value: string | number }[]"
            :placeholder="t('modelCrud.pleaseSelect')"
            allow-clear
          />
          <!-- 布尔：开关 -->
          <a-switch
            v-else-if="field.kind === 'boolean'"
            v-model:checked="formModel[field.prop] as boolean | undefined"
          />
          <!-- 日期 -->
          <a-date-picker
            v-else-if="field.kind === 'date'"
            v-model:value="formModel[field.prop] as string | undefined"
            class="w-full"
            value-format="YYYY-MM-DD"
          />
          <!-- 日期时间 -->
          <a-date-picker
            v-else-if="field.kind === 'datetime'"
            v-model:value="formModel[field.prop] as string | undefined"
            class="w-full"
            show-time
            value-format="YYYY-MM-DD HH:mm:ss"
          />
          <!-- 数字 / 金额 / 百分比 -->
          <a-input-number
            v-else-if="
              field.kind === 'number' || field.kind === 'money' || field.kind === 'percent'
            "
            v-model:value="formModel[field.prop] as number | undefined"
            class="w-full"
            :min="field.kind === 'percent' ? 0 : undefined"
            :max="field.kind === 'percent' ? 100 : undefined"
            :prefix="field.kind === 'money' ? '¥' : undefined"
            :suffix="field.kind === 'percent' ? '%' : undefined"
            :step="field.kind === 'money' || field.kind === 'percent' ? 0.1 : 1"
          />
          <!-- 长文本 -->
          <a-textarea
            v-else-if="field.kind === 'longtext'"
            v-model:value="formModel[field.prop] as string | undefined"
            :rows="field.rows ?? 4"
            :placeholder="field.label"
          />
          <!-- 其余（text / avatar 填写值） -->
          <a-input
            v-else
            v-model:value="formModel[field.prop] as string | undefined"
            :placeholder="field.label"
          />
        </a-form-item>
      </a-form>
    </a-modal>
  </section>
</template>

<script setup lang="ts">
import type { FormInstance } from 'antdv-next'

import { useApp } from '@/composables/app'
import ProCrudPage, { type ProCrudPageExpose } from '@/components/pro-crud/ProCrudPage.vue'
import ModelCell from '@/components/model-crud/ModelCell.vue'
import { toColumns, toSearchFields } from '@/models/fields'
import type { FieldDef, ModelDef } from '@/models/types'
import type { ModelApi } from '@/api/model'
import type { PageResult } from '@/api/http'

defineOptions({ name: 'ModelCrudPage' })

const props = defineProps<{
  /** 模型 schema（字段字典驱动列/搜索/表单/渲染） */
  model: ModelDef
  /** 模型 CRUD api（列表/增/改/删/批删/排序） */
  api: ModelApi<{ id: number }>
}>()

const { t } = useI18n()
const { message, modal } = useApp()
const crudPageRef = ref<ProCrudPageExpose>()

// props 直通不改写；组件内统一经 service 句柄调用 api 方法
const service = props.api

const editableModel = computed(() => props.model.editableModel !== false)
const rowKey = computed(() => props.model.rowKey ?? 'id')

/** 搜索区字段（kind → ProSearch 控件） */
const searchFields = computed(() => toSearchFields(props.model.fields))

/** 列：可排序表默认手柄列 + 业务列 + 操作列 */
const columns = computed(() => [
  ...(props.model.sortable ? [{ key: 'dragsort', width: 48 }] : []),
  ...toColumns(props.model.fields),
  ...(editableModel.value ? [{ title: t('modelCrud.action'), key: 'action', width: 140 }] : []),
])

/** 字段索引（列 key → FieldDef） */
const fieldsByKey = computed(() => {
  const map = new Map<string, FieldDef>()
  for (const f of props.model.fields) map.set(f.prop, f)
  return map
})

/** 列 key → 字段定义（供 bodyCell 渲染按列取 FieldDef） */
function fieldOfColumn(key: string): FieldDef | undefined {
  return fieldsByKey.value.get(key)
}

/** 默认折叠列：schema 里 hidden 的字段（列设置面板可随时打开） */
const hiddenKeys = ref<string[]>(props.model.fields.filter((f) => f.hidden).map((f) => f.prop))

/** 平铺出参：查询条件 + pageIndex/pageSize（对齐 mock 后端契约） */
const buildParams = (query: Record<string, unknown>, pageIndex: number, pageSize: number) => ({
  ...query,
  pageIndex,
  pageSize,
})

/** 列表请求：拆行 + 总数（useCrudTable 白名单解析已可识别 rows/total，这里显式等宽） */
const request = async (
  params: Record<string, unknown>,
): Promise<PageResult<Record<string, unknown>>> => {
  const res = await service.list(params)
  return { rows: res.rows as Record<string, unknown>[], total: res.total }
}

// ---- 新增 / 编辑 ------------------------------------------------------
const formFields = computed(() => props.model.fields.filter((f) => isEditableOf(f)))
function isEditableOf(field: FieldDef): boolean {
  // media / json 等不进表单；id 主键不可编辑
  if (field.kind === 'avatar' || field.kind === 'image' || field.kind === 'json') return false
  if (field.prop === 'id') return false
  return field.editable ?? true
}

const formOpen = ref(false)
const formSubmitting = ref(false)
const editingId = ref<number | null>(null)
const formModel = reactive<Record<string, unknown>>({})
const formRef = ref<FormInstance>()

function openCreate() {
  editingId.value = null
  clearForm()
  formOpen.value = true
}

function openEdit(record: Record<string, unknown>) {
  editingId.value = Number(record[props.model.rowKey ?? 'id'])
  clearForm()
  Object.assign(formModel, record)
  formOpen.value = true
}

function clearForm() {
  for (const key of Object.keys(formModel)) delete formModel[key]
}

async function onFormSubmit() {
  await formRef.value?.validateFields()
  formSubmitting.value = true
  try {
    // 空值归一：'' / undefined / null 不提交（后端默认值接管）
    const payload: Record<string, unknown> = {}
    for (const field of formFields.value) {
      const v = formModel[field.prop]
      if (v !== '' && v !== undefined && v !== null) payload[field.prop] = v
    }
    if (editingId.value) {
      await service.update(editingId.value, payload)
      message.success(t('modelCrud.updateSuccess'))
    } else {
      await service.create(payload)
      message.success(t('modelCrud.createSuccess'))
    }
    formOpen.value = false
    await crudPageRef.value?.refresh()
  } finally {
    formSubmitting.value = false
  }
}

// ---- 删除 / 批量删除 --------------------------------------------------
function confirmDelete(record: Record<string, unknown>) {
  modal.confirm({
    title: t('modelCrud.deleteConfirmTitle'),
    content: t('modelCrud.deleteConfirmContent', { id: record[props.model.rowKey ?? 'id'] }),
    okText: t('modelCrud.delete'),
    cancelText: t('modelCrud.cancel'),
    onOk: () => removeOneAndRefresh(Number(record[props.model.rowKey ?? 'id'])),
  })
}

async function removeOneAndRefresh(id: number) {
  await service.remove(id)
  message.success(t('modelCrud.deleteSuccess'))
  await crudPageRef.value?.refresh()
}

function confirmBatchDelete(keys: unknown[] | readonly unknown[]) {
  const ids = keys.map((k) => Number(k))
  if (ids.length === 0) return
  modal.confirm({
    title: t('modelCrud.batchDeleteConfirmTitle'),
    content: t('modelCrud.batchDeleteConfirmContent', { count: ids.length }),
    okText: t('modelCrud.batchDelete'),
    cancelText: t('modelCrud.cancel'),
    onOk: () => removeManyAndRefresh(ids),
  })
}

async function removeManyAndRefresh(ids: number[]) {
  await service.batchRemove(ids)
  message.success(t('modelCrud.batchDeleteSuccess'))
  await crudPageRef.value?.refresh()
  crudPageRef.value?.clearSelection()
}

// ---- 行拖拽排序（纯本地）：ProTable 内部副本重排当前页，不向后端持久化 ----
// 手柄模式需通知内部记录拖拽源；整行拖由 ProTable 自行处理，无需本页介入。
function onHandleDragStart(record: Record<string, unknown>, event: DragEvent) {
  crudPageRef.value?.tableRef?.value?.startRowDrag(record, event)
}
</script>

<style scoped>
.drag-handle {
  cursor: grab;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
}
</style>
