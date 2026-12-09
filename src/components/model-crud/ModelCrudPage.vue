<template>
  <!--
    ModelCrudPage：模型 CRUD 的默认拼装（薄壳）。数据/行为全在 useModelCrud，
    本组件只做排布；所有出口都开放，页面按需覆盖：
      #toolbar        工具栏（默认仅「新增」，替换/追加按钮）
      #batch-actions  批量操作栏（默认仅「批删」）
      #bodyCell       单元格整体接管（完全替代，含 dragsort/action 列，全权负责）
      #cell-{key}     单列定向覆盖（只改某列渲染，其余列仍走默认）
      #field-{prop}   表单该字段控件整体替换
      #form-extra     表单底部追加内容
    未声明的 props（scroll-y/page-size/bordered 等）经 attrs 透传到 ProCrudPage。
  -->
  <section class="model-crud-page">
    <!-- 页头标题由二期面包屑承担（路由 meta.titleKey → t()），不再在页内渲染 title/desc -->
    <!-- 表格 CRUD：数据/行为全走 useModelCrud，本组件只负责拼装；
         页面可任意覆盖 cell-*/toolbar/batch-actions/bodyCell，未声明 attrs 透传 ProCrudPage -->
    <ProCrudPage
      ref="crudPageRef"
      :fields="searchFields"
      :columns="columns"
      :request="request"
      :build-params="buildParams"
      :row-key="rowKey"
      :selectable="selectable"
      :page-size="model.defaultPageSize ?? 10"
      scroll-y="480"
      bordered
      show-column-settings
      :column-visibility-settings="{ fixedKeys: fixedColumnKeys, defaultHiddenKeys: hiddenKeys }"
      :row-sortable="sortableMode !== null"
      :row-sort-by-handle="sortableMode === 'handle'"
      v-bind="attrs"
    >
      <template #toolbar="scope">
        <!-- scope 注入各权限句柄：页面覆盖 toolbar 加按钮时仍能触发对应动作，不必自管 crud ref -->
        <slot
          name="toolbar"
          :selected-keys="scope.selectedKeys"
          :create="crud.openCreate"
          :permissions="crud.permissions"
          :can-create="canCreate"
          :can-import="canImport"
          :can-export="canExport"
          :can-batch-delete="canBatchDelete"
        >
          <a-button v-if="canImport" type="default" size="small" @click="onNotImplemented()">
            {{ t('modelCrud.import') }}
          </a-button>
          <a-button v-if="canCreate" type="primary" size="small" @click="crud.openCreate()">
            {{ t('modelCrud.add') }}
          </a-button>
          <a-button v-if="canExport" type="default" size="small" @click="onNotImplemented()">
            {{ t('modelCrud.export') }}
          </a-button>
        </slot>
      </template>

      <template #batch-actions="scope">
        <slot name="batch-actions" v-bind="scope">
          <a-button
            v-if="canBatchDelete && scope.selectedKeys.length"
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
              <a-button v-if="canView" type="link" size="small" @click="crud.openDetail(record)">
                {{ t('modelCrud.view') }}
              </a-button>
              <a-button v-if="canEdit" type="link" size="small" @click="crud.openEdit(record)">
                {{ t('modelCrud.edit') }}
              </a-button>
              <a-button
                v-if="canDelete"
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
      :layout="model.formLayout"
      @update:open="formOpen = $event"
      @ok="crud.submitForm"
    >
      <!-- 转发规则：
           - #field-{prop}：字段级覆盖（原机制，只转发页面真正写的）
           - 布局树声明过的具名 slot（model.formLayout 里的 {type:'slot'}）：页面可注入任意 DOM -->
      <template v-for="name in formSlotNames" #[name]="slotProps" :key="name">
        <slot :name="name" v-bind="slotProps" />
      </template>
      <template #extra="extraProps">
        <slot name="form-extra" v-bind="extraProps" />
      </template>
    </ModelFormModal>

    <!-- 详情弹窗：值渲染走 ModelCellValue（detail 态）；字段级可被页面 #detail-cell-{prop} 覆盖 -->
    <ModelDetailModal
      ref="detailModalRef"
      :open="detailOpen"
      :record="detailModel"
      :fields="detailFields"
      :hide-empty="model.detailOptions?.hideEmpty"
      @update:open="detailOpen = $event"
    >
      <template v-for="name in detailSlotNames" #[name]="slotProps" :key="name">
        <slot :name="name" v-bind="slotProps" />
      </template>
    </ModelDetailModal>
  </section>
</template>

<script setup lang="ts">
import ProCrudPage, { type ProCrudPageExpose } from '@/c/pro-crud/ProCrudPage.vue'
import ModelCell from '@/c/model-crud/cell/ModelCell.vue'
import ModelDetailModal from '@/c/model-crud/detail/ModelDetailModal.vue'
import ModelFormModal from '@/c/model-crud/form/ModelFormModal.vue'
import { useModelCrud } from '@/c/model-crud/useModelCrud'
import { useApp } from '@/composables/app'
import { usePermission } from '@/composables/usePermission'
import type { ModelApi } from '@/api/model'
import type { FormLayoutItem, ModelDef } from '@/models/types'
import type { MenuKey } from '@/types/menu'
import { ALL_PERMISSION_CODES } from '@/types/permission'

defineOptions({ name: 'ModelCrudPage', inheritAttrs: false })

const props = defineProps<{
  /** 模型 schema（字段字典驱动列/搜索/表单/渲染） */
  model: ModelDef
  /** 模型 CRUD api */
  api: ModelApi<{ id: number }>
}>()

/** 对外暴露：页面 ref 可取到 crud / crudPageRef / formModalRef / detailModalRef 手动接管 */
export interface ModelCrudPageExpose {
  crud: ReturnType<typeof useModelCrud>
  crudPageRef: Ref<ProCrudPageExpose | undefined>
  formModalRef: Ref<InstanceType<typeof ModelFormModal> | undefined>
  detailModalRef: Ref<InstanceType<typeof ModelDetailModal> | undefined>
}

const { t } = useI18n()
const { message } = useApp()
const attrs = useAttrs()

const { can } = usePermission()

/** 当前模型对应的菜单/资源键：资源级动作码 = `<menuKey>:<action>` */
const menuKey = computed(() => `model.${props.model.key}` as MenuKey)

/**
 * 按钮有效权限完全来自后端下发的资源级动作码（`model.<table>:<action>`）。
 * 模型只描述字段，不声明按钮；前端只用于 UX，真正的强制点在 Mock/真实后端。
 */
const effectivePermissions = computed(() =>
  ALL_PERMISSION_CODES.filter((code) => can(code, menuKey.value)),
)

const crud = useModelCrud({
  model: () => props.model,
  api: () => props.api,
  permissions: effectivePermissions,
})
const crudPageRef = ref<ProCrudPageExpose>()
const formModalRef = ref<InstanceType<typeof ModelFormModal>>()
const detailModalRef = ref<InstanceType<typeof ModelDetailModal>>()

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
  selectable,
  sortableMode,
  canCreate,
  canEdit,
  canDelete,
  canBatchDelete,
  canView,
  canImport,
  canExport,
  hasRowActions,
  detailOpen,
  detailModel,
  detailFields,
} = crud

/**
 * 占位行为：已列入 permissions 枚举但尚未实现交互的按钮（import/export）统一提示。
 * view 已接详情弹窗（openDetail），不再经过这里。
 */
function onNotImplemented() {
  message.info(t('modelCrud.notImplemented'))
}

/**
 * 不允许在列设置面板隐藏的列 key（由模型特性派生，不硬编码初始数组）：
 * - handle 拖拽模式模型 → 拖拽手柄列钉住（隐藏后排序入口消失）
 * - 存在行级按钮 → 操作列钉住（编辑/删除/查看是核心交互）
 * - columnProps.fixed 的字段列钉住（隐藏会导致固定列布局错位）
 * 与 useModelCrud 的 columns 生成逻辑同源：列存在才钉住。
 */
const fixedColumnKeys = computed(() => {
  const keys: string[] = []
  if (sortableMode.value === 'handle') keys.push('dragsort')
  if (hasRowActions.value) keys.push('action')
  for (const field of props.model.fields) if (field.columnProps?.fixed) keys.push(field.prop)
  return keys
})

/**
 * ModelFormModal 具名 slot 转发名单（只转发父级实际传入的，否则为每个字段无脑建
 * 空转发 slot 会让 slots[field-x] 恒真，永远走空白槽而不是 kind 默认渲染）：
 * - #field-{prop}：字段级覆盖（原机制）
 * - 布局树 {type:'slot', slot:name} 声明过的名字：页面可给表单任意位置注入 DOM
 */
const formSlotNames = computed(() => {
  const names = new Set<string>()
  // 字段级覆盖
  for (const f of formFields.value) if (slots[`field-${f.prop}`]) names.add(`field-${f.prop}`)
  // 布局树声明的具名插槽
  for (const name of layoutSlotNames.value) if (slots[name]) names.add(name)
  return [...names]
})

/**
 * 收集 formLayout 布局树里所有 {type:'slot'} 声明的 slot 名（递归遍历 groups）。
 * 只收集「声明过」的名字——页面可按需为其中任意一个写 <template #name> 注入内容。
 */
const layoutSlotNames = computed<string[]>(() => {
  const collect = (items: FormLayoutItem[]): string[] => {
    const names: string[] = []
    for (const item of items) {
      if ('children' in item) {
        // 分组简写（无 type）：递归下钻
        names.push(...collect(item.children))
      } else if ('type' in item && item.type === 'slot') {
        names.push(item.slot)
      }
    }
    return names
  }
  return props.model.formLayout?.groups ? collect(props.model.formLayout.groups) : []
})

/** 详情字段级 slot 转发：只转发父级实际传入的 #detail-cell-{prop}（同 field-{prop} 的规则） */
const detailSlotNames = computed(() =>
  detailFields.value.map((f) => `detail-cell-${f.prop}`).filter((name) => slots[name]),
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

defineExpose<ModelCrudPageExpose>({ crud, crudPageRef, formModalRef, detailModalRef })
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
