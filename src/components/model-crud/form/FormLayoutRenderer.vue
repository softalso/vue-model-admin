<template>
  <!--
    FormLayoutRenderer：布局树递归渲染器。

    只回答「布局树节点摆在哪」，不回答「字段长什么样」——字段叶子一律转交
    ModelFormField（三通道自洽），插入件（divider/slot/render）在此输出内容。
    ModelFormModal 拥有数据与 slots，本组件只透传。

    栅格语义：span 以「格」计，由 layout.columns 折算为 antd 24 栅格
    （columns:2 时 span:1→12 半行、span:2→24 整行）。缺省：
      group / divider    → 占满整行（divider 恒 24）
      field / slot/render → 占 1 格
    递归：本组件通过文件名自引用（Vue 支持）。
    -->
  <!-- 分组：标题 + 内嵌子栅格 -->
  <a-col v-if="isGroup" :span="colSpanOf" class="mb-2">
    <div
      class="rounded-lg border border-zinc-200/80 bg-zinc-50/60 dark:border-zinc-700 dark:bg-zinc-800/40"
    >
      <div v-if="groupOf?.title" class="px-3 pt-2 text-sm font-medium">
        {{ groupOf.title }}
      </div>
      <a-row :gutter="[16, 8]" class="p-3">
        <FormLayoutRenderer
          v-for="(child, idx) in groupOf?.children ?? []"
          :key="nodeKey(child, idx)"
          :item="child"
          :layout="layout"
          :fields="fields"
          :resolve-state="resolveState"
          :field-slots="fieldSlots"
          :model="model"
          :editing="editing"
        />
      </a-row>
    </div>
  </a-col>

  <!-- 分割线：恒占整行 -->
  <a-col v-else-if="isDivider" :span="24">
    <a-divider :title-placement="dividerOf?.title ? 'left' : undefined" class="mb-2 mt-0">
      {{ dividerOf?.title ?? '' }}
    </a-divider>
  </a-col>

  <!-- 页面具名 slot 占位：内容由页面提供 -->
  <a-col v-else-if="isSlot" :span="colSpanOf" class="mb-2">
    <component :is="slotBridge" v-if="slotBridge" />
  </a-col>

  <!-- render 函数：schema 内直接写 DOM -->
  <a-col v-else-if="isRender" :span="colSpanOf" class="mb-2">
    <component :is="renderBridge" v-if="renderBridge" />
  </a-col>

  <!-- 字段叶子：转交 ModelFormField（effect 隐藏时不渲染整格） -->
  <a-col v-else-if="field && fieldVisible" :span="colSpanOf" class="mb-2">
    <ModelFormField
      :field="field"
      :model="model"
      :render-state="fieldRenderState"
      :field-slot="fieldSlotOf"
      :label-col="fieldLabelCol"
    />
  </a-col>
</template>

<script setup lang="ts">
/**
 * FormLayoutRenderer：布局树递归渲染组件（配合 ModelFormModal.formLayout）。
 *
 * 边界：数据（model）、字段渲染状态（resolveState）、页面字段级 slot（fieldSlots）
 * 都由父层持有/注入，本组件纯排布。递归自引用走文件名。
 * 不持有组件实例：上传校验仍由 ModelFormField 内向表单层 provide 上报，
 * 这里不感知（任务 #2 已提供跨层上报机制）。
 */
import type { Slot } from 'vue'
import type { ColProps } from 'antdv-next'
import ModelFormField from './ModelFormField.vue'
import type { FieldDef, FieldRenderState, FormLayout, FormLayoutItem } from '@/models/types'

defineOptions({ name: 'FormLayoutRenderer' })

const props = defineProps<{
  /** 当前待渲染的布局节点 */
  item: FormLayoutItem
  /** 布局配置（取 columns 计算栅格） */
  layout?: FormLayout
  /** 字段字典（按 prop 反查 FieldDef / 下发渲染状态） */
  fields: FieldDef[]
  /** 查询某个字段的渲染状态（ModelFormModal 的 fieldStates 提供） */
  resolveState: (prop: string) => Partial<FieldRenderState> | undefined
  /** 页面 #field-{prop} 具名 slot 快照（ModelFormModal 透传） */
  fieldSlots?: Record<string, Slot>
  /** 表单响应式对象 */
  model: Record<string, unknown>
  /** 是否编辑态（render 节点上下文用） */
  editing?: boolean
}>()

/** 局部类型收紧（内部专用，不入 models/types.ts） */
type GroupItem = Extract<FormLayoutItem, { children: FormLayoutItem[] }>
type SlotItem = Extract<FormLayoutItem, { type: 'slot' }>
type RenderItem = Extract<FormLayoutItem, { type: 'render' }>
type FieldItem = Extract<FormLayoutItem, { field: string }>

// ---- 节点类型判定：品牌节点按 type 值，简写节点按存在性判别 ----
// 字段（field）/ 分组（children）均为无 type 简写，其余（divider/slot/render）带 type。
const itemType = computed<string | undefined>(() =>
  'type' in props.item ? props.item.type : undefined,
)
const isGroup = computed(() => itemType.value === undefined && 'children' in props.item)
const isDivider = computed(() => itemType.value === 'divider')
const isSlot = computed(() => itemType.value === 'slot')
const isRender = computed(() => itemType.value === 'render')
const isField = computed(() => itemType.value === undefined && 'field' in props.item)

/** 窄化后的节点访问（非该类型时为 undefined） */
const groupOf = computed<GroupItem | null>(() => (isGroup.value ? (props.item as GroupItem) : null))
const dividerOf = computed(() =>
  isDivider.value ? (props.item as Extract<FormLayoutItem, { type: 'divider' }>) : null,
)
const slotOf = computed<SlotItem | null>(() => (isSlot.value ? (props.item as SlotItem) : null))
const renderOf = computed<RenderItem | null>(() =>
  isRender.value ? (props.item as RenderItem) : null,
)
const fieldOf = computed<FieldItem | null>(() => (isField.value ? (props.item as FieldItem) : null))

// ---- 字段解析 ----
/** 布局节点引用的 FieldDef（反查字段字典） */
const field = computed<FieldDef | undefined>(() => {
  const f = fieldOf.value
  if (!f) return undefined
  return props.fields.find((x) => x.prop === f.field)
})

/** 该字段的渲染状态（effect 动态 props 下发到 ModelFormField） */
const fieldRenderState = computed<Partial<FieldRenderState> | undefined>(() =>
  field.value ? props.resolveState(field.value.prop) : undefined,
)

/** effect 隐藏字段不渲染整格（visible 缺省 true） */
const fieldVisible = computed(() => fieldRenderState.value?.visible ?? true)

/** 页面 #field-{prop} slot 内容函数（存在即字段覆盖） */
const fieldSlotOf = computed<Slot | null>(() => {
  const f = fieldOf.value
  if (!f) return null
  return props.fieldSlots?.[`field-${f.field}`] ?? null
})

/** 字段级 label 布局覆盖（布局树节点上的 labelCol，优先于全局 formLayout.labelCol） */
const fieldLabelCol = computed<ColProps | undefined>(() => fieldOf.value?.labelCol)

// ---- 栅格换算：span(格) → 24 栅格 ----
// columns:2 时 1 格 = 12；columns:3 时 1 格 = 8。缺省单列时整行。
const unit = computed(() => Math.floor(24 / Math.max(1, props.layout?.columns ?? 1)))

const colSpanOf = computed<number>(() => {
  if (isDivider.value) return 24
  // 缺省跨度：group 整行（span=columns）；field/slot/render 1 格
  const defaultSpan = isGroup.value ? (props.layout?.columns ?? 1) : 1
  const span = 'span' in props.item ? (props.item.span ?? defaultSpan) : defaultSpan
  return Math.min(24, Math.max(1, span * unit.value))
})

// ---- 递归 key：字段用 prop 保证稳定，插入件用 type+序号 ----
function nodeKey(item: FormLayoutItem, idx: number): string {
  if ('field' in item) return `f-${item.field}`
  if ('children' in item) return `g-${idx}` // 分组：key 用序号（title 变化不影响结构位置）
  const kind = 'type' in item ? item.type : 'field'
  return `${kind}-${idx}`
}

// ---- slot 节点 / render 节点：返回「渲染函数」供模板 <component :is> 使用 ----
// Vue 3 支持函数组件（渲染函数直接作 :is 的来源）。函数组件执行时读取的
// 响应式依赖（fieldSlots / model）会被 Vue 追踪，每次变化重新执行——与
// 原生 slot 机制一致，且不用 defineComponent 包装，避免一文件多组件。
const slotBridge = computed(() => {
  const s = slotOf.value
  if (!s) return null
  const slotFn = props.fieldSlots?.[s.slot]
  if (!slotFn) return null
  return () => slotFn()
})

const renderBridge = computed(() => {
  const r = renderOf.value
  if (!r) return null
  return () => [r.render({ form: props.model, editing: Boolean(props.editing) })]
})
</script>

<style scoped>
/* 分组块使用 Tailwind 工具类，样式可全局调节 */
</style>
