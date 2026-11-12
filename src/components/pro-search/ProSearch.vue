<template>
  <a-form
    ref="formRef"
    :model="model"
    :layout="layout"
    :label-align="labelAlign"
    @finish="onFinish"
  >
    <a-row :gutter="gutter">
      <a-col
        v-for="field in visibleFields"
        v-show="!field.hidden"
        :key="field.field"
        :span="field.span ?? defaultSpan"
      >
        <a-form-item :name="field.field" :label="field.label" :rules="field.rules">
          <component
            :is="resolveControl(field.type)"
            v-model:value="model[field.field]"
            v-bind="controlProps(field)"
          />
        </a-form-item>
      </a-col>
    </a-row>

    <div class="flex items-center justify-end">
      <a-space>
        <a-button type="primary" html-type="submit" :loading="submitting">
          {{ t('proSearch.search') }}
        </a-button>
        <a-button @click="onReset">{{ t('proSearch.reset') }}</a-button>
        <a-button v-if="expandable" type="text" size="small" @click="expanded = !expanded">
          {{ expanded ? t('proSearch.collapse') : t('proSearch.expand') }}
        </a-button>
      </a-space>
    </div>
  </a-form>
</template>

<script setup lang="ts">
import type { FormInstance } from 'antdv-next'
import {
  Cascader,
  DatePicker,
  Input,
  Select,
  TimePicker,
  TimeRangePicker,
  TreeSelect,
} from 'antdv-next'
import type { Component } from 'vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { ProSearchExpose, SearchField, SearchOption } from './types'

defineOptions({ name: 'ProSearch' })

const props = withDefaults(
  defineProps<{
    /** 查询字段规则列表（唯一数据来源） */
    fields?: SearchField[]
    /** 每字段栅格占位，默认 8（一行 3 个） */
    defaultSpan?: number
    /** 折叠前最多展示字段数，超出显示"展开/收起"；0 表示不折叠 */
    maxVisible?: number
    /** 表单布局 */
    layout?: 'horizontal' | 'vertical' | 'inline'
    /** label 对齐 */
    labelAlign?: 'left' | 'right'
    /** 栅格间距 */
    gutter?: number
    /** 初始表单值 */
    initialValues?: Record<string, unknown>
    /** 提交期间 loading（通常由外部表格 loading 决定，避免重复请求） */
    submitting?: boolean
  }>(),
  {
    fields: () => [],
    defaultSpan: 8,
    maxVisible: 6,
    layout: 'horizontal',
    labelAlign: 'right',
    gutter: 24,
    initialValues: () => ({}),
    submitting: false,
  },
)

const emit = defineEmits<{
  /** 点搜索：携带清洗后的查询参数 */
  search: [params: Record<string, unknown>]
  /** 点重置：已清空表单值 */
  reset: []
}>()

const { t } = useI18n()

const formRef = ref<FormInstance>()
const model = reactive<Record<string, unknown>>({ ...props.initialValues })
const expanded = ref(false)

// ---- 折叠逻辑 ----------------------------------------------------
const expandable = computed(() => props.maxVisible > 0 && props.fields.length > props.maxVisible)

const visibleFields = computed(() => {
  if (!expandable.value || expanded.value) return props.fields
  return props.fields.slice(0, props.maxVisible)
})

// ---- 控件解析 ----------------------------------------------------
const controlMap: Record<NonNullable<SearchField['type']>, Component> = {
  input: Input,
  select: Select,
  'date-range': DatePicker.RangePicker,
  cascader: Cascader,
  'tree-select': TreeSelect,
  time: TimePicker,
  'time-range': TimeRangePicker,
}

function resolveControl(type: SearchField['type']): Component {
  return controlMap[type ?? 'input']
}

// 异步选项（reactive Map 保证模板响应式），select / cascader / tree-select 共用
const optionStore = reactive(new Map<string, SearchOption[]>())

/**
 * 组装控件 props：
 * - 页面传入 field.props 优先级最高，可覆盖内部默认值（含 placeholder/format 等）；
 * - 数据入口（options/treeData）固定走 field.options / field.request，
 *   与行为属性分离，避免页面误传导致数据源失效；
 * - 树形控件默认适配 fieldNames（label/value/children）。
 */
function controlProps(field: SearchField): Record<string, unknown> {
  const base: Record<string, unknown> = {
    placeholder: field.placeholder,
    allowClear: true,
    ...field.props,
  }
  const options = optionStore.get(field.field) ?? field.options ?? []

  switch (field.type) {
    case 'select':
      base.options = options
      break
    case 'cascader':
      base.options = options
      break
    case 'tree-select':
      // tree-select 使用 treeData；统一把内部字段映射为 label/value/children
      base.treeData = options
      base.fieldNames ??= { label: 'label', value: 'value', children: 'children' }
      break
    case 'date-range':
      // 让 v-model 直接产出字符串日期，方便对接后端；页面传 format/valueFormat 可覆盖
      base.valueFormat ??= 'YYYY-MM-DD'
      base.format ??= 'YYYY-MM-DD'
      break
    case 'time':
      base.valueFormat ??= 'HH:mm:ss'
      base.format ??= 'HH:mm:ss'
      break
    case 'time-range':
      // 时间范围：v-model 产出 [string, string]
      base.valueFormat ??= 'HH:mm:ss'
      base.format ??= 'HH:mm:ss'
      break
    default:
      break
  }
  return base
}

// ---- 异步选项加载（含树形控件） -------------------------------------
async function loadMissingOptions(fields: SearchField[]) {
  const pendings = fields.filter(
    (f) =>
      (f.type === 'select' || f.type === 'cascader' || f.type === 'tree-select') &&
      f.request &&
      !optionStore.has(f.field),
  )
  await Promise.all(
    pendings.map((f) => f.request!().then((opts) => optionStore.set(f.field, opts))),
  )
}

watch(
  () => props.fields,
  (fields) => void loadMissingOptions(fields),
  { deep: true },
)

onMounted(() => void loadMissingOptions(props.fields))

// ---- 事件 ----------------------------------------------------------
/** 提交（antdv 已在 @finish 前完成校验）：忽略空值的字段，抛出清洗后的查询参数 */
function onFinish(raw: Record<string, unknown>) {
  emit('search', pickFilled(raw))
}

function onReset() {
  formRef.value?.resetFields()
  emit('reset')
}

function pickFilled(values: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).filter(([, v]) => !isBlank(v)))
}

function isBlank(v: unknown): boolean {
  if (v === undefined || v === null || v === '') return true
  if (Array.isArray(v) && (v.length === 0 || v.every((x) => x === undefined || x === null))) {
    return true
  }
  return false
}

// ---- 暴露给父组件（ProCrudPage 通常就够用） -------------------------
defineExpose<ProSearchExpose>({
  /** 校验并取回当前表单值（含空值） */
  async validate() {
    await formRef.value?.validateFields?.()
    return { ...model }
  },
  /** 取回当前表单值（不校验） */
  getValues() {
    return { ...model }
  },
  /** 重置表单值 */
  resetFields() {
    formRef.value?.resetFields()
  },
  /** 批量设置表单值（用于外部回填） */
  setFieldsValue(values: Record<string, unknown>) {
    Object.entries(values).forEach(([k, v]) => (model[k] = v))
  },
})
</script>
