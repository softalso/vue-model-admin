<template>
  <a-modal
    :open="open"
    :title="editing ? t('modelCrud.edit') : t('modelCrud.add')"
    :confirm-loading="submitting"
    :width="modalWidth"
    :destroy-on-hidden="true"
    centered
    @ok="onOk"
    @cancel="emit('update:open', false)"
  >
    <a-form
      ref="formRef"
      :model="model"
      :label-col="labelCol"
      layout="horizontal"
      validate-on-rule-change
    >
      <!-- 布局通道：配置了 formLayout → 布局树（分组/多列/插入件）；
          未配置 → 默认单列 v-for，仅调换 ModelFormField 渲染 -->
      <template v-if="layout">
        <a-row :gutter="[16, 8]">
          <FormLayoutRenderer
            v-for="(item, idx) in layoutItems"
            :key="layoutItemKey(item, idx)"
            :item="item"
            :layout="layout"
            :fields="fields"
            :resolve-state="resolveState"
            :field-slots="slots as Record<string, Slot>"
            :model="model"
            :editing="Boolean(editing)"
          />
        </a-row>
      </template>

      <template v-else>
        <!-- 默认流程同样尊重 effect 显隐：visible=false 不渲染该字段（对齐原实现） -->
        <template v-for="field in fields" :key="field.prop">
          <ModelFormField
            v-if="renderState(field).visible !== false"
            :field="field"
            :model="model"
            :render-state="renderState(field)"
            :field-slot="fieldSlotOf(field)"
          />
        </template>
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
/**
 * ModelFormModal：新增/编辑表单弹窗。
 *
 * 表单模板（字段三通道）已下沉到 ModelFormField，这里只做两层事：
 * - 布局：默认单列 v-for；配置 formLayout 后走 FormLayoutRenderer 布局树
 *   （分组 / 多列 / 分割线 / 页面 slot / render 函数，见 models/types.ts FormLayout）
 * - 运行时：effect 接线 / 远程选项预拉 / 字段校验与上传校验统一 in onOk
 *
 * 协作约定：值级校验（formRef.validateFields）+ 状态级校验（上传字段逐个
 * validate）都在本组件完成，通过 emit('ok') 让页面驱动提交（useModelCrud
 * submitForm 只组装 payload + 调 api + 提示 + 刷新），与 composable 无耦合。
 */
import type { FormInstance } from 'antdv-next'
import type { Slot } from 'vue'
import ModelFormField from './ModelFormField.vue'
import FormLayoutRenderer from './FormLayoutRenderer.vue'
import { FormUploadKey, type FormUploadRegistrar } from './keys'
import { preloadFieldOptions } from '@/models/options'
import type {
  FieldDef,
  FieldEffectCtx,
  FieldRenderState,
  FormLayout,
  FormLayoutItem,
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
  /** 布局排版配置（可选；不配 = 默认单列） */
  layout?: FormLayout
}>()

const emit = defineEmits<{
  /** 关闭（点取消/遮罩/右上角） */
  'update:open': [value: boolean]
  /** 校验通过后触发，页面在此驱动提交（useModelCrud.submitForm） */
  ok: []
}>()

const { t } = useI18n()
const slots = useSlots()
const formRef = ref<FormInstance>()

// ---- 弹窗宽度 / label 栅格：formLayout 可覆盖默认 ----
const modalWidth = computed(() => props.layout?.width ?? 640)
const labelCol = computed(() => props.layout?.labelCol ?? { span: 5 })

// ---- 字段渲染状态（effect 收口处）--------------------------------------
// 每个字段一块 reactive 状态：模板读 visible + props 透传；effect 写它。
const fieldStates = reactive<Record<string, FieldRenderState>>({})

/** 字段渲染状态（读模板 / 布局树 resolveState 用）：不存在的字段给默认态 */
function renderState(field: FieldDef): Partial<FieldRenderState> {
  return fieldStates[field.prop] ?? { visible: true }
}

/** 布局树 resolveState：无状态时返回 undefined 表示「无条件，按默认」 */
function resolveState(prop: string): Partial<FieldRenderState> | undefined {
  return fieldStates[prop]
}

/**
 * effect 钩子接线：为每个声明了 effect 的字段注册一次 watchEffect（读谁追谁）。
 * - 默认立即跑一次：打开弹窗就按初始 form 值算一次显隐/选项，编辑态天然按回显值算；
 * - 依赖字段变化自动重跑：effect 里读了 form.x，只有 x 变才重跑（字段多的表不多跑）。
 * setState 写渲染状态（改谁传谁的 prop），undefined 重置为默认态。
 */
const effectStops = new Set<() => void>()
/** 监听是否处于激活态：关闭弹窗后迟到的异步 setState 直接丢弃 */
let effectsActive = false

/** 停止全部 effect 监听（字段变化重建 / 弹窗关闭时调用） */
function stopEffects() {
  effectsActive = false
  for (const stop of effectStops) stop()
  effectStops.clear()
}

/** 清空字段渲染状态（关闭后不残留上一次的显隐/动态 props） */
function clearFieldStates() {
  for (const key of Object.keys(fieldStates)) delete fieldStates[key]
}

function setupEffects(fields: FieldDef[]) {
  stopEffects()
  effectsActive = true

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
      // 每次重跑生成序号：异步 effect 迟到返回时只允许最后一次 setState 生效（CQ-10）
      let runSeq = 0
      const stop = watchEffect(
        () => {
          const seq = ++runSeq
          const scopedCtx: FieldEffectCtx = {
            get form() {
              return props.model
            },
            get editing() {
              return Boolean(props.editing)
            },
            setState(prop, state) {
              if (effectsActive && seq === runSeq) ctx.setState(prop, state)
            },
          }
          field.formOptions!.effect!(scopedCtx)
        },
        { flush: 'post' },
      )
      effectStops.add(stop)
    }
  }
}

// ---- 远程选项：表单层优先级 = formOptions.request 专属源 > optionsRequest 统一源 > 静态 ------
watch(
  () => props.fields,
  (fields) => {
    if (props.open) setupEffects(fields)
    else stopEffects()
    preloadFieldOptions(fields)
  },
  { deep: true, immediate: true },
)

// 打开时按当前表单值重建 effect 状态；关闭时清空状态并停止监听，避免下次打开残留
watch(
  () => props.open,
  (open) => {
    clearFieldStates()
    if (open) setupEffects(props.fields)
    else stopEffects()
  },
)

// ---- 布局树缺省流式：未显式声明 groups 时按字段顺序铺进 columns 网格 ----
// 末位补齐：columns>1 且最后一个字段所在行半格留白时，让末字段跨到行尾
//（只作用于缺省流式编排；显式 groups 的 span 由布局作者自己把控，不做干预）。
const layoutItems = computed<FormLayoutItem[]>(() => {
  if (props.layout?.groups?.length) return props.layout.groups
  const cols = props.layout?.columns ?? 1
  if (cols <= 1) return props.fields.map((f) => ({ field: f.prop }))
  // 计算末尾补跨：最后一个字段从它开始跨完所在行剩余格数
  const spans = props.fields.map(() => 1)
  const count = props.fields.length
  const usedInRow = (count - 1) % cols // 末字段在本行的位置（0 起）
  if (usedInRow !== 0) {
    const fill = cols - usedInRow // 填补到行尾需要的格数
    spans[count - 1] = fill
  }
  return props.fields.map((f, i) => ({ field: f.prop, span: spans[i] }))
})

function layoutItemKey(item: FormLayoutItem, idx: number): string {
  if ('field' in item) return `f-${item.field}`
  if ('children' in item) return `g-${idx}`
  const kind = item.type
  return `${kind}-${idx}`
}

// ---- 字段级具名 slot：页面 #field-{prop} → 作为 slot 内容函数传下去 ----
function fieldSlotOf(field: FieldDef): Slot | null {
  return slots[`field-${field.prop}`] ?? null
}

// ---- 上传字段校验：字段组件经 provide 注册，onOk 统一收集调用 ----
const uploadRegistrar: FormUploadRegistrar = {
  register(prop, validate) {
    uploadValidators.set(prop, validate)
  },
  unregister(prop) {
    uploadValidators.delete(prop)
  },
}
provide(FormUploadKey, uploadRegistrar)

/** 上传字段校验函数集（prop → validate），表单卸载时清场 */
const uploadValidators = new Map<string, () => Promise<boolean>>()

/** 确定：值级校验（formRules）→ 状态级校验（上传中/失败项）→ 通过才 emit ok（提交在 composable） */
async function onOk() {
  try {
    await formRef.value?.validateFields()
    for (const validate of uploadValidators.values()) {
      const ok = await validate()
      if (!ok) return
    }
    emit('ok')
  } catch {
    // 值级校验未通过：antdv 已高亮错误，静默拦截
  }
}
</script>
