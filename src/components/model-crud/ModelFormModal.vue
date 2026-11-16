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
      <a-form-item
        v-for="field in fields"
        :key="field.prop"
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
import { resolveFormComponent } from '@/c/pro-controls/map'
import { loadedFormOptions, preloadFieldOptions } from '@/models/options'
import type { FieldDef, ModelOption } from '@/models/types'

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
const slots = useSlots()
const formRef = ref<FormInstance>()

// ---- 远程选项：表单层优先级 = formOptions.request 专属源 > optionsRequest 统一源 > 静态 ------
// 弹窗挂载（或字段变化）时预拉一次；拉取只会发生一次（resolveFormOptions / resolveFieldOptions
// 按 key 合并并发、命中缓存短路），这里只是"提前把字典备好"。
watch(
  () => props.fields,
  (fields) => preloadFieldOptions(fields),
  { deep: true, immediate: true },
)

/** 默认 select/status/tag 通道的选项：formOptions.request 专属源 > optionsRequest 统一源 > 静态 options */
function selectOptions(field: FieldDef): ModelOption[] {
  return (loadedFormOptions(field) ??
    field.formOptions?.options ??
    field.options ??
    []) as ModelOption[]
}

/** 默认/换装控件的 props：取 formOptions.props（即原 formProps 的位置） */
function formPropsFrom(field: FieldDef): Record<string, unknown> {
  return field.formOptions?.props ?? {}
}

/**
 * formComponent 通道的合并 props：控件事项 props 来自 formOptions.props，
 * 已加载选项按控件类型进数据入口——select / radio-group 走 options，tree-select 走
 * treeData + fieldNames（与 ProSearch 对树形控件的映射一致）。加载前保持 props 原值。
 */
function mergedFormProps(field: FieldDef): Record<string, unknown> {
  const merged = { ...(field.formOptions?.props ?? {}) }
  const opts = loadedFormOptions(field) ?? field.formOptions?.options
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

/** 确定：先校验，通过才向外 emit ok（提交逻辑在 composable，这里不碰 api） */
async function onOk() {
  try {
    await formRef.value?.validateFields()
    emit('ok')
  } catch {
    // 校验未通过：antdv 已高亮错误，静默拦截
  }
}
</script>
