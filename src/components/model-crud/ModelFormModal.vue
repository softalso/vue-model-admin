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

        <!-- 通道二：formComponent 覆盖控件（声明式换件）。
             formComponent 可以是组件对象（import 后传入）或字符串短名（如 'radio-group'，
             经 resolveFormComponent 查共享控件表） -->
        <component
          :is="resolvedFormComponent(field)"
          v-else-if="field.formComponent"
          v-model:value="model[field.prop] as string | number | boolean | string[] | undefined"
          class="w-full"
          v-bind="field.formProps"
        />

        <!-- 通道三：默认按 kind 渲染 -->
        <a-select
          v-else-if="field.kind === 'select' || field.kind === 'status' || field.kind === 'tag'"
          v-model:value="model[field.prop] as string | number | string[] | undefined"
          class="w-full"
          :mode="field.kind === 'tag' ? 'multiple' : undefined"
          :options="(field.options ?? []) as { label: string; value: string | number }[]"
          :placeholder="t('modelCrud.pleaseSelect')"
          allow-clear
          v-bind="field.formProps"
        />
        <a-switch
          v-else-if="field.kind === 'boolean'"
          v-model:checked="model[field.prop] as boolean | undefined"
          v-bind="field.formProps"
        />
        <a-date-picker
          v-else-if="field.kind === 'date'"
          v-model:value="model[field.prop] as string | undefined"
          class="w-full"
          value-format="YYYY-MM-DD"
          v-bind="field.formProps"
        />
        <a-date-picker
          v-else-if="field.kind === 'datetime'"
          v-model:value="model[field.prop] as string | undefined"
          class="w-full"
          show-time
          value-format="YYYY-MM-DD HH:mm:ss"
          v-bind="field.formProps"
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
          v-bind="field.formProps"
        />
        <a-textarea
          v-else-if="field.kind === 'longtext'"
          v-model:value="model[field.prop] as string | undefined"
          :rows="4"
          :placeholder="field.label"
          v-bind="field.formProps"
        />
        <a-input
          v-else
          v-model:value="model[field.prop] as string | undefined"
          :placeholder="field.label"
          v-bind="field.formProps"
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
import { resolveFormComponent } from '@/components/pro-controls/map'
import type { FieldDef } from '@/models/types'

defineOptions({ name: 'ModelFormModal' })

defineProps<{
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

/**
 * 解析 formComponent 为组件对象：
 * - 组件对象（函数/defineComponent）→ 原样
 * - 字符串短名（如 'radio-group'）→ 查共享控件表，未知兜底 Input
 */
function resolvedFormComponent(field: FieldDef) {
  return resolveFormComponent(field.formComponent)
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
