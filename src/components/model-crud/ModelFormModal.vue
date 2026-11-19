<template>
  <a-modal
    :open="open"
    :title="editing ? t('modelCrud.edit') : t('modelCrud.add')"
    :confirm-loading="submitting"
    width="640"
    :destroy-on-hidden="true"
    centered
    @ok="onOk"
    @cancel="emit('update:open', false)"
  >
    <a-form
      ref="formRef"
      :model="model"
      :label-col="{ span: 5 }"
      layout="horizontal"
      validate-on-rule-change
    >
      <template v-for="field in fields" :key="field.prop">
        <a-form-item
          v-if="renderState(field).visible"
          :name="field.prop"
          :label="field.label"
          :rules="fieldRules(field)"
        >
          <!-- 通道一：字段级具名 slot，页面完全接管该字段渲染（最自由）。
             同时暴露 model（响应式表单对象）与 field，页面可自行 v-model 绑定值 -->
          <slot
            v-if="slots[`field-${field.prop}`]"
            :name="`field-${field.prop}`"
            :field="field"
            :model="model"
          ></slot>

          <!-- 通道二：formOptions.formComponent 覆盖控件（声明式换件）。
             可以是组件对象（import 后传入）或字符串短名（如 'radio-group' / 'tree-select'，
             经 resolveFormComponent 查共享控件表） -->
          <component
            :is="resolvedFormComponent(field)"
            v-else-if="field.formOptions?.formComponent"
            v-model:value="model[field.prop] as string | number | boolean | string[] | undefined"
            class="w-full"
            v-bind="mergedFormProps(field)"
          />

          <!-- 通道三：默认按 kind 渲染；动态 props 由 fieldState().props 覆盖（effect 写入） -->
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
            value-format="YYYY-MM-DD"
            v-bind="formPropsFrom(field)"
          />
          <a-date-picker
            v-else-if="field.kind === 'datetime'"
            v-model:value="model[field.prop] as string | undefined"
            class="w-full"
            show-time
            value-format="YYYY-MM-DD HH:mm:ss"
            v-bind="formPropsFrom(field)"
          />
          <a-input-number
            v-else-if="
              field.kind === 'number' || field.kind === 'money' || field.kind === 'percent'
            "
            v-model:value="model[field.prop] as number | undefined"
            class="w-full"
            :min="field.kind === 'percent' ? 0 : undefined"
            :max="field.kind === 'percent' ? 100 : undefined"
            :prefix="field.kind === 'money' ? '¥' : undefined"
            :suffix="field.kind === 'percent' ? '%' : undefined"
            :step="field.kind === 'money' || field.kind === 'percent' ? 0.1 : 1"
            v-bind="formPropsFrom(field)"
          />
          <!-- kind: image/avatar/file → FormUpload 上传/更换：
               image/avatar 表格仍是缩略图（kind 语义不变），表单侧走上传；
               值 = url（或 valueMode 决定的多文件形态） -->
          <FormUpload
            v-else-if="field.kind === 'file' || field.kind === 'image' || field.kind === 'avatar'"
            :ref="uploadFieldRef(field)"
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
        </a-form-item>
      </template>
    </a-form>

    <template #footer>
      <a-space>
        <a-button @click="emit('update:open', false)">{{ t('modelCrud.cancel') }}</a-button>
        <a-button type="primary" :loading="submitting" @click="onOk">
          {{ editing ? t('modelCrud.edit') : t('modelCrud.add') }}
        </a-button>
      </a-space>
    </template>
    <!-- 正文后的插槽（表单下方追加说明等） -->
    <slot name="extra" :model="model" />
  </a-modal>
</template>

<script setup lang="ts">
import type { FormInstance, Rule } from 'antdv-next'
import FormUpload from '@/c/pro-controls/FormUpload.vue'
import { resolveFormComponent } from '@/c/pro-controls/map'
import { useApp } from '@/composables/app'
import { loadedFormOptions, preloadFieldOptions } from '@/models/options'
import type {
  FieldDef,
  FieldEffectCtx,
  FieldRenderState,
  ModelOption,
  SearchOption,
} from '@/models/types'

defineOptions({ name: 'ModelFormModal' })

const props = defineProps<{
  open: boolean
  /** 可编辑字段（useModelCrud.formFields 默认，可自定义传入） */
  fields: FieldDef[]
  /** 表单数据对象（应为响应式，本组件直接读写其属性） */
  model: Record<string, unknown>
  /** 是否编辑态（决定标题与提交按钮文案） */
  editing?: boolean
  /** 提交中 loading（由页面驱动 useModelCrud.submitForm） */
  submitting?: boolean
}>()

const emit = defineEmits<{
  /** 关闭（点取消/遮罩/右上角） */
  'update:open': [value: boolean]
  /** 校验通过后触发，页面在此驱动提交（useModelCrud.submitForm） */
  ok: []
}>()

const { t } = useI18n()
const { message } = useApp()
const slots = useSlots()
const formRef = ref<FormInstance>()

// ---- 字段渲染状态（effect 收口处）----------------------------------------
// 每个字段一块 reactive 状态：模板读 visible（v-if）+ props 透传；effect 写它。
// 静态配置（formOptions.props）与动态（effect 写 props）合并见 formPropsFrom。
const fieldStates = reactive<Record<string, FieldRenderState>>({})

/** 字段渲染状态（读模板用）：不存在的字段给默认态（可见，无额外 props） */
function renderState(field: FieldDef): FieldRenderState {
  return (fieldStates[field.prop] ??= { visible: true })
}

/**
 * effect 钩子接线：为每个声明了 effect 的字段注册一次 watchEffect（读谁追谁）。
 * - 默认立即跑一次：打开弹窗就按初始 form 值算一次显隐/选项，编辑态天然按回显值算；
 * - 依赖字段变化自动重跑：effect 里读了 form.x，只有 x 变才重跑（字段多的表不多跑）。
 * setState 写渲染状态（改谁传谁的 prop），undefined 重置为默认态。
 * fields 变化（父级换表/重挂载）时先 stop 旧监听再重建，避免 watchEffect 累积。
 */
const effectStops = new Set<() => void>()

function setupEffects(fields: FieldDef[]) {
  // 停掉旧的：listen 同一批字段的前提下重建，保持「一个字段一个活监听」
  for (const stop of effectStops) stop()
  effectStops.clear()

  const ctx: FieldEffectCtx = {
    get form() {
      return props.model
    },
    get editing() {
      return Boolean(props.editing)
    },
    setState(prop, state) {
      if (state === undefined) {
        if (fieldStates[prop]) delete fieldStates[prop]
        return
      }
      const current = (fieldStates[prop] ??= { visible: true })
      if (state.visible !== undefined) current.visible = state.visible
      if (state.props !== undefined) current.props = state.props
    },
  }
  for (const field of fields) {
    if (field.formOptions?.effect) {
      const stop = watchEffect(() => field.formOptions!.effect!(ctx), { flush: 'post' })
      effectStops.add(stop)
    }
  }
}

// ---- 远程选项：表单层优先级 = formOptions.request 专属源 > optionsRequest 统一源 > 静态 ------
// 弹窗挂载（或字段变化）时预拉一次；拉取只会发生一次（resolveFormOptions / resolveFieldOptions
// 按 key 合并并发、命中缓存短路），这里只是"提前把字典备好"。
watch(
  () => props.fields,
  (fields) => {
    setupEffects(fields)
    preloadFieldOptions(fields)
  },
  { deep: true, immediate: true },
)

/** 字段动态 props（effect 写入，优先于静态配置） */
function dynamicPropsOf(field: FieldDef): Record<string, unknown> {
  return fieldStates[field.prop]?.props ?? {}
}

/**
 * 默认 select/status/tag 通道的选项：effect 动态（props.options）> formOptions.request 专属源
 * > optionsRequest 统一源 > 静态 options。effect 级联场景在 props.options 里直接写「当前依赖
 * 对应的选项」，故它优先级最高。
 */
function selectOptions(field: FieldDef): ModelOption[] {
  const dynamic = dynamicPropsOf(field).options as ModelOption[] | undefined
  return (dynamic ??
    loadedFormOptions(field) ??
    field.formOptions?.options ??
    field.options ??
    []) as ModelOption[]
}

/** 默认/换装控件的 props：静态 formOptions.props 为基础，effect 动态 props 覆盖其上 */
function formPropsFrom(field: FieldDef): Record<string, unknown> {
  return { ...(field.formOptions?.props ?? {}), ...dynamicPropsOf(field) }
}

/**
 * formComponent 通道的合并 props：控件事项 props 来自 formOptions.props，
 * effect 动态 props 覆盖其后；已加载选项按控件类型进数据入口——select / radio-group 走
 * options，tree-select 走 treeData + fieldNames（与 ProSearch 对树形控件的映射一致）。
 * 加载前保持 props 原值；动态 options 已在 both merging 中（dynamicPropsOf）。
 */
function mergedFormProps(field: FieldDef): Record<string, unknown> {
  const merged = { ...(field.formOptions?.props ?? {}), ...dynamicPropsOf(field) }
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

/**
 * 解析 formOptions.formComponent 为组件对象：
 * - 组件对象（函数/defineComponent）→ 原样
 * - 字符串短名（如 'radio-group' / 'tree-select'）→ 查共享控件表，未知兜底 Input
 */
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

// ---- kind:'file' 上传实例收集（状态级校验用）----
// FormUpload 实例通过函数 ref 收集到 Map（prop → 实例），onOk 逐个 validate。
// 弹窗销毁时 onBeforeUnmount 清空，避免实例残留。
const uploadFields = new Map<string, InstanceType<typeof FormUpload>>()

function uploadFieldRef(field: FieldDef) {
  return (el: unknown) => {
    if (el) uploadFields.set(field.prop, el as InstanceType<typeof FormUpload>)
    else uploadFields.delete(field.prop)
  }
}

onBeforeUnmount(() => uploadFields.clear())

/** 确定：值级校验（formRules）→ 状态级校验（上传中/失败项）→ 通过才 emit ok（提交在 composable） */
async function onOk() {
  try {
    await formRef.value?.validateFields()
    for (const instance of uploadFields.values()) {
      const ok = await instance.validate()
      if (!ok) {
        message.warning(t('modelCrud.uploadPending'))
        return
      }
    }
    emit('ok')
  } catch {
    // 值级校验未通过：antdv 已高亮错误，静默拦截
  }
}
</script>
