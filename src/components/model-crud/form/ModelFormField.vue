<template>
  <!-- 一个完整字段的渲染：form-item 外壳（label/rules）+ 控制器。
      控件三通道与行为（effect 动态 props、远程选项、上传校验）全部收敛在本组件，
      布局树字段叶子与 ModelFormModal 默认流程共用它，避免两处重复实现。

      通道一：#field-{prop} 具名 slot（页面上写）。父层（ModelFormModal /
              FormLayoutRenderer）把该 slot 的「内容函数」以 fieldSlot prop 传入，
              本组件把它包成临时组件在运行时渲染——跨递归层不依赖组件边界
      通道二：formOptions.formComponent 覆盖控件（声明式换件）
      通道三：默认按 kind 渲染（chain） -->
  <a-form-item
    :name="field.prop"
    :label="field.label"
    :rules="fieldRules(field)"
    :label-col="labelCol"
  >
    <!-- 通道一：页面 slot 内容函数存在则完全接管；不存在走通道二/三。
        用 v-if 判断后 <template v-else> 收拢其余分支，保证不出现空白渲染 -->
    <component :is="fieldSlotBridge" v-if="fieldSlot" />

    <template v-else>
      <!-- 通道二：组件对象 / 字符串短名换装控件 -->
      <component
        :is="resolvedFormComponent(field)"
        v-if="field.formOptions?.formComponent"
        v-model:value="model[field.prop] as string | number | boolean | string[] | undefined"
        class="w-full"
        v-bind="mergedFormProps(field)"
      />
      <!-- 通道三：默认按 kind 渲染 -->
      <a-select
        v-else-if="field.kind === 'select' || field.kind === 'status' || field.kind === 'tag'"
        v-model:value="model[field.prop] as string | number | string[] | undefined"
        class="w-full"
        :mode="field.kind === 'tag' ? 'multiple' : undefined"
        :options="selectOptions(field)"
        :placeholder="t('modelCrud.pleaseSelect')"
        allow-clear
        v-bind="formPropsFrom(field)"
      />
      <a-switch
        v-else-if="field.kind === 'boolean'"
        v-model:checked="model[field.prop] as boolean | undefined"
        v-bind="formPropsFrom(field)"
      />
      <a-date-picker
        v-else-if="field.kind === 'date'"
        v-model:value="model[field.prop] as string | undefined"
        class="w-full"
        :value-format="DATE_VALUE_FORMAT"
        v-bind="formPropsFrom(field)"
      />
      <a-date-picker
        v-else-if="field.kind === 'datetime'"
        v-model:value="model[field.prop] as string | undefined"
        class="w-full"
        show-time
        :value-format="DATETIME_VALUE_FORMAT"
        v-bind="formPropsFrom(field)"
      />
      <a-input-number
        v-else-if="field.kind === 'number' || field.kind === 'money' || field.kind === 'percent'"
        v-model:value="model[field.prop] as number | undefined"
        class="w-full"
        :min="field.kind === 'percent' ? 0 : undefined"
        :max="field.kind === 'percent' ? 100 : undefined"
        :prefix="field.kind === 'money' ? '¥' : undefined"
        :suffix="field.kind === 'percent' ? '%' : undefined"
        :step="field.kind === 'money' || field.kind === 'percent' ? 0.1 : 1"
        v-bind="formPropsFrom(field)"
      />
      <FormUpload
        v-else-if="field.kind === 'file' || field.kind === 'image' || field.kind === 'avatar'"
        :ref="uploadFieldRef"
        v-model:value="model[field.prop] as string | string[] | undefined"
        :list-type="defaultUploadListType(field)"
        v-bind="formPropsFrom(field)"
      />
      <a-textarea
        v-else-if="field.kind === 'longtext'"
        v-model:value="model[field.prop] as string | undefined"
        :rows="4"
        :placeholder="field.label"
        v-bind="formPropsFrom(field)"
      />
      <a-input
        v-else
        v-model:value="model[field.prop] as string | undefined"
        :placeholder="field.label"
        v-bind="formPropsFrom(field)"
      />
    </template>
  </a-form-item>
</template>

<script setup lang="ts">
/**
 * ModelFormField：一个字段的「form-item + 控制器」完整渲染。
 *
 * 定位：字段控件三通道的唯一实现点，被 ModelFormModal（默认单列）与
 * FormLayoutRenderer（自定义布局树）共同引用。它不关心字段摆在哪个格子，
 * 只回答「这个字段在表单里长什么样、绑定哪个值、怎么校验」。
 *
 * 与 ModelFormModal 协作：
 * - 渲染状态（visible / effect 动态 props）由 ModelFormModal 持有并传入，
 *   本组件只读（formPropsFrom 先静态后动态合并），保持 effect 依赖收集逻辑不动。
 * - 上传校验：本组件内部持有 FormUpload 实例，校验函数经 provide/inject
 *   注册到 ModelFormModal，onOk 统一调用（跨布局树递归也正确上报）。
 * - 字段级具名 slot：#field-{prop} 由页面上写，父层以 fieldSlot prop（slot 内容
 *   函数）传入；本组件将函数包成临时组件渲染，跨 布局树 递归层不失效。
 */
import { inject, onBeforeUnmount, type Slot } from 'vue'
import type { ColProps, Rule } from 'antdv-next'
import { useApp } from '@/composables/app'
import FormUpload from '@/c/pro-controls/FormUpload.vue'
import { resolveFormComponent } from '@/c/pro-controls/map'
import { loadedFormOptions } from '@/models/options'
import { DATE_VALUE_FORMAT, DATETIME_VALUE_FORMAT } from '@/models/types'
import type { FieldDef, FieldRenderState, ModelOption, SearchOption } from '@/models/types'
import { FormUploadKey } from './keys'

defineOptions({ name: 'ModelFormField' })

const props = defineProps<{
  /** 字段定义 */
  field: FieldDef
  /** 表单响应式对象（直接读写其属性） */
  model: Record<string, unknown>
  /** 渲染状态（effect 写入 visible / 动态 props；缺失 = 默认可见无额外 props） */
  renderState?: Partial<FieldRenderState>
  /**
   * 页面 #field-{prop} 具名 slot 的内容函数（父层 useSlots() 快照中取到的原函数）。
   * 不传 / null = 页面没写该字段的覆盖，走 formComponent / kind 默认。
   * 传函数而非布尔，是为了连内容一起带下来，组件边界不影响渲染。
   */
  fieldSlot?: Slot | null
  /**
   * 该字段 label 布局覆盖（布局树 field 叶子上的 labelCol）。不传则继承
   * 全局 formLayout.labelCol（antd 单字段优先于全局）。
   */
  labelCol?: ColProps
}>()

const { t } = useI18n()
const { message } = useApp()

// ---- 通道一：把页面注入的 slot 内容函数包成函数组件 ---------------------
// 为什么这样能保持响应式：Vue 3 函数组件（渲染函数直接作 :is）每次渲染都
// 重新执行，其中读到的 model[prop] 是响应式对象，依赖被 Vue 追踪——
// 用户输入 → model 变 → 重新渲染 → slotFn 重新求值（与原生 scoped-slot
// 机制一致）。computed 缓存的是函数本身（引用稳定，不引发无谓重挂载），
// 绝不缓存 VNode。
const fieldSlotBridge = computed(() => {
  const slot = props.fieldSlot
  if (!slot) return null
  return () => slot({ field: props.field, model: props.model })
})

// ---- 字段动态 props（effect 写入，优先于静态配置）----
const dynamicPropsOf = (): Record<string, unknown> => props.renderState?.props ?? {}

/**
 * 默认 select/status/tag 通道的选项：effect 动态（props.options）> formOptions.request
 * 专属源 > optionsRequest 统一源 > 静态 options。effect 级联场景在 props.options 里
 * 直接写「当前依赖对应的选项」，故它优先级最高。
 */
function selectOptions(field: FieldDef): ModelOption[] {
  const dynamic = dynamicPropsOf().options as ModelOption[] | undefined
  return (dynamic ??
    loadedFormOptions(field) ??
    field.formOptions?.options ??
    field.options ??
    []) as ModelOption[]
}

/** 默认/换装控件的 props：静态 formOptions.props 为基础，effect 动态 props 覆盖其上 */
function formPropsFrom(field: FieldDef): Record<string, unknown> {
  return { ...(field.formOptions?.props ?? {}), ...dynamicPropsOf() }
}

/**
 * formComponent 通道的合并 props：控件事项 props 来自 formOptions.props，
 * effect 动态 props 覆盖其后；已加载选项按控件类型进数据入口——select / radio-group 走
 * options，tree-select 走 treeData + fieldNames（与 ProSearch 对树形控件的映射一致）。
 * 加载前保持 props 原值；动态 options 已随 dynamicPropsOf 合并。
 */
function mergedFormProps(field: FieldDef): Record<string, unknown> {
  const merged = { ...(field.formOptions?.props ?? {}), ...dynamicPropsOf() }
  const opts =
    (merged.options as SearchOption[] | undefined) ??
    loadedFormOptions(field) ??
    field.formOptions?.options
  if (!opts) return merged
  if (field.formOptions?.formComponent === 'tree-select') {
    merged.treeData = opts
    merged.fieldNames ??= { label: 'label', value: 'value', children: 'children' }
    merged.showSearch ??= true
    merged.treeNodeFilterProp ??= 'label'
    merged.allowClear ??= true
  } else {
    merged.options = opts
  }
  return merged
}

/**
 * FormUpload 默认样式：image/avatar 默认图片墙（picture-card），file 跟随
 * formOptions.props 显式声明（未声明时 FormUpload 兜底 text）。
 */
function defaultUploadListType(field: FieldDef): 'picture-card' | undefined {
  return field.kind === 'image' || field.kind === 'avatar' ? 'picture-card' : undefined
}

/** 解析 formOptions.formComponent 为组件对象（字符串短名查共享控件表） */
function resolvedFormComponent(field: FieldDef) {
  return resolveFormComponent(field.formOptions?.formComponent)
}

/** 字段规则：required + 字段自定义 formRules 合并 */
function fieldRules(field: FieldDef): Rule[] | undefined {
  const rules: Rule[] = []
  if (field.required) rules.push({ required: true, message: t('modelCrud.required') })
  if (field.formRules?.length) rules.push(...field.formRules)
  return rules.length ? rules : undefined
}

// ---- kind:file/image/avatar 上传实例收集与校验上报 ----
// 实例持有在字段组件内部；校验函数经 provide/inject 上报到 ModelFormModal，
// 由它的 onOk 统一调用（布局树跨层也能正确上报，见 keys.ts 契约）。
let uploadInstance: InstanceType<typeof FormUpload> | null = null

const uploadRegistrar = inject(FormUploadKey, null)

/** 校验函数：false = 存在未完成/失败上传项（onOk 收集后逐个调用） */
async function validateUploads(): Promise<boolean> {
  if (!uploadInstance) return true
  const ok = await uploadInstance.validate()
  if (!ok) message.warning(t('modelCrud.uploadPending'))
  return ok
}

/** 上传实例 ref 回调：实例挂载/卸载时同步注册与注销校验（同一 prop 重挂载不误伤） */
function uploadFieldRef(el: unknown) {
  if (uploadInstance) uploadRegistrar?.unregister(props.field.prop)
  uploadInstance = (el as InstanceType<typeof FormUpload>) ?? null
  if (uploadInstance) uploadRegistrar?.register(props.field.prop, validateUploads)
}

onBeforeUnmount(() => {
  uploadRegistrar?.unregister(props.field.prop)
})
</script>

<style scoped>
/* 无自定义样式：布局由 form-item 默认样式 + Tailwind w-full 工具类掌控 */
</style>
