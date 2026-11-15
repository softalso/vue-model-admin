<template>
  <!--
    ModelCrudPage：模型 CRUD 的默认拼装（薄壳）。数据/行为全在 useModelCrud，
    本组件只做排布；所有出口都开放，页面按需覆盖：
      #header         页头（默认 title+desc，整体替换）
      #toolbar        工具栏（默认仅「新增」，替换/追加按钮）
      #batch-actions  批量操作栏（默认仅「批删」）
      #bodyCell       单元格整体接管（完全替代，含 dragsort/action 列，全权负责）
      #cell-{key}     单列定向覆盖（只改某列渲染，其余列仍走默认）
      #field-{prop}   表单该字段控件整体替换
      #form-extra     表单底部追加内容
    未声明的 props（scroll-y/page-size/bordered 等）经 attrs 透传到 ProCrudPage。
  -->
  <section class="model-crud-page">
    <!-- 页头：默认 title+desc，页面可用 #header 整体替换 -->
    <slot name="header">
      <div class="mb-4">
        <h2 class="mb-1 text-2xl font-bold text-ant-primary">{{ model.title }}</h2>
        <p class="mb-0 text-sm text-ant-text-secondary">{{ model.desc }}</p>
      </div>
    </slot>

    <!-- 表格 CRUD：数据/行为全走 useModelCrud，本组件只负责拼装；
         页面可任意覆盖 cell-*/toolbar/batch-actions/bodyCell，未声明 attrs 透传 ProCrudPage -->
    <ProCrudPage
      ref="crudPageRef"
      v-model:column-hidden-keys="hiddenKeys"
      :fields="searchFields"
      :columns="columns"
      :request="request"
      :build-params="buildParams"
      :row-key="rowKey"
      :selectable="editable"
      :page-size="model.defaultPageSize ?? 10"
      scroll-y="480"
      bordered
      show-column-settings
      :column-visibility-settings="{ fixedKeys: fixedColumnKeys }"
      :row-sortable="model.sortable"
      :row-sort-by-handle="model.sortable"
      v-bind="attrs"
    >
      <template #toolbar="scope">
        <!-- scope 注入 create 句柄：页面覆盖 toolbar 加按钮时仍能触发新增，不必自管 crud ref -->
        <slot
          name="toolbar"
          :selected-keys="scope.selectedKeys"
          :create="crud.openCreate"
          :editable="editable"
        >
          <a-button v-if="editable" type="primary" size="small" @click="crud.openCreate()">
            {{ t('modelCrud.add') }}
          </a-button>
        </slot>
      </template>

      <template #batch-actions="scope">
        <slot name="batch-actions" v-bind="scope">
          <a-button
            v-if="editable && scope.selectedKeys.length"
            type="primary"
            size="small"
            danger
            @click="crud.confirmBatchDelete(scope.selectedKeys)"
          >
            {{ t('modelCrud.batchDelete') }}
          </a-button>
        </slot>
      </template>

      <template #bodyCell="{ column, record }">
        <!-- 层一：整体接管 slot（页面写 #bodyCell 时完整替换，含 dragsort/action 列，全权负责） -->
        <slot v-if="hasBodyCellSlot" name="bodyCell" :column="column" :record="record" />
        <!-- 层二：按列定向 slot（#cell-{columnKey}）+ 默认分支。只覆盖指定列，其余走默认，
             不丢 dragsort/action/ModelCell 渲染 -->
        <slot v-else :name="`cell-${String(column.key)}`" :column="column" :record="record">
          <template v-if="column.key === 'dragsort'">
            <span class="drag-handle" draggable="true" @dragstart="handleDragStart(record, $event)">
              ::
            </span>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space>
              <a-button v-if="editable" type="link" size="small" @click="crud.openEdit(record)">
                {{ t('modelCrud.edit') }}
              </a-button>
              <a-button
                v-if="editable"
                type="link"
                size="small"
                danger
                @click="crud.confirmDelete(record)"
              >
                {{ t('modelCrud.delete') }}
              </a-button>
            </a-space>
          </template>
          <ModelCell
            v-else-if="crud.fieldOf(String(column.key))"
            :row="record"
            :field="crud.fieldOf(String(column.key))!"
          />
          <template v-else>{{ record[String(column.key)] }}</template>
        </slot>
      </template>
    </ProCrudPage>

    <!-- 表单弹窗：字段级可被页面 #field-{prop} 覆盖，行为走 crud.submitForm -->
    <ModelFormModal
      ref="formModalRef"
      :open="formOpen"
      :fields="formFields"
      :model="formModel"
      :editing="Boolean(editingId)"
      :submitting="formSubmitting"
      @update:open="formOpen = $event"
      @ok="crud.submitForm"
    >
      <template v-for="name in fieldSlotNames" #[name]="slotProps" :key="name">
        <slot :name="name" v-bind="slotProps" />
      </template>
      <template #extra="extraProps">
        <slot name="form-extra" v-bind="extraProps" />
      </template>
    </ModelFormModal>
  </section>
</template>

<script setup lang="ts">
import ProCrudPage, { type ProCrudPageExpose } from '@/components/pro-crud/ProCrudPage.vue'
import ModelCell from '@/components/model-crud/ModelCell.vue'
import ModelFormModal from '@/components/model-crud/ModelFormModal.vue'
import { useModelCrud } from '@/components/model-crud/useModelCrud'
import type { ModelApi } from '@/api/model'
import type { ModelDef } from '@/models/types'

defineOptions({ name: 'ModelCrudPage', inheritAttrs: false })

const props = defineProps<{
  /** 模型 schema（字段字典驱动列/搜索/表单/渲染） */
  model: ModelDef
  /** 模型 CRUD api */
  api: ModelApi<{ id: number }>
}>()

/** 对外暴露：页面 ref 可取到 crud / crudPageRef / formModalRef 手动接管 */
export interface ModelCrudPageExpose {
  crud: ReturnType<typeof useModelCrud>
  crudPageRef: Ref<ProCrudPageExpose | undefined>
  formModalRef: Ref<InstanceType<typeof ModelFormModal> | undefined>
}

const { t } = useI18n()
const attrs = useAttrs()

const crud = useModelCrud({ model: () => props.model, api: () => props.api })
const crudPageRef = ref<ProCrudPageExpose>()
const formModalRef = ref<InstanceType<typeof ModelFormModal>>()

// 解构成顶层 ref 供模板自动解包（项目既有模式，见 useCrudTable 消费方 ProCrudPage）：
// 直接访问 crud.xxx 是「对象属性访问 ref」，模板不会解包，v-model 还会写引用导致绑定断裂。
const {
  searchFields,
  columns,
  request,
  buildParams,
  rowKey,
  formFields,
  formOpen,
  formModel,
  editingId,
  formSubmitting,
  hiddenKeys,
} = crud

/** 该模型是否可编辑（决定新增/删除按钮显隐，页面可覆盖） */
const editable = computed(() => crud.editableModel.value)

/**
 * 不允许在列设置面板隐藏的列 key（由模型特性派生，不硬编码初始数组）：
 * - sortable 模型 → 拖拽手柄列钉住（隐藏后排序入口消失）
 * - 可编辑模型 → 操作列钉住（编辑/删除是核心交互）
 * - columnProps.fixed 的字段列钉住（隐藏会导致固定列布局错位）
 * 与 useModelCrud 的 columns 生成逻辑同源：列存在才钉住。
 */
const fixedColumnKeys = computed(() => {
  const keys: string[] = []
  if (props.model.sortable) keys.push('dragsort')
  if (crud.editableModel.value) keys.push('action')
  for (const field of props.model.fields) if (field.columnProps?.fixed) keys.push(field.prop)
  return keys
})

/**
 * ModelFormModal 字段级 slot 转发：只转发父级实际传入的 #field-{prop}。
 * 必须过滤——否则为每个字段无脑建空转发 slot，formModal 的 slots[field-x] 恒真，
 * 永远走空白槽而不是 kind 默认渲染。
 */
const fieldSlotNames = computed(() =>
  formFields.value.map((f) => `field-${f.prop}`).filter((name) => slots[name]),
)

const slots = useSlots()
/** 页面是否写了整体 `#bodyCell`（写了则完全接管单元格渲染，跳过分层逻辑） */
const hasBodyCellSlot = computed(() => Boolean(slots.bodyCell))

/** 行拖拽：代理给内部 ProTable（经由 useModelCrud 的钩子） */
function handleDragStart(record: Record<string, unknown>, $event: DragEvent) {
  crud.onHandleDragStart(record, $event, crudPageRef.value?.tableRef)
}

// 把刷新/清勾选钩子注入 composable（其内部不持有组件 ref）
crud.bindCrudRef({
  refresh: async () => {
    await crudPageRef.value?.refresh()
  },
  clearSelection: () => crudPageRef.value?.clearSelection(),
})

defineExpose<ModelCrudPageExpose>({ crud, crudPageRef, formModalRef })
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
