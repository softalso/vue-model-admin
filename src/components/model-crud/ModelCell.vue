<template>
  <!-- avatar / image：媒体 -->
  <a-avatar v-if="field.kind === 'avatar'" :src="textValue" shape="square" size="small" />
  <a-image
    v-else-if="field.kind === 'image'"
    :src="textValue"
    :width="44"
    :height="36"
    class="rounded"
    style="object-fit: cover"
    :preview="true"
  />

  <!-- boolean：只读开关 -->
  <a-tag v-else-if="field.kind === 'boolean'" :color="boolValue ? 'green' : 'default'">
    {{ boolValue ? '是' : '否' }}
  </a-tag>

  <!-- tag 集合：多个小标签 -->
  <template v-else-if="field.kind === 'tag'">
    <a-tag v-if="!tagValues.length" class="text-ant-text-secondary">—</a-tag>
    <a-space v-else :size="4" wrap>
      <a-tag v-for="t in tagValues" :key="t" class="mb-0" color="geekblue">{{ t }}</a-tag>
    </a-space>
  </template>

  <!-- status：语义色 tag（value → label 经 options 映射） -->
  <a-tag v-else-if="field.kind === 'status'" :color="statusColorFor(field, rawValue)">
    {{ displayText }}
  </a-tag>

  <!-- select：普通文本（值映射标签） -->
  <span v-else-if="field.kind === 'select'">{{ displayText }}</span>

  <!-- money / number / percent：数值排版 -->
  <span v-else-if="field.kind === 'money'">¥ {{ numberText }}</span>
  <span v-else-if="field.kind === 'percent'">{{ numberText }}%</span>
  <span v-else-if="field.kind === 'number'">{{ numberText }}</span>

  <!-- json：紧凑 JSON 文本 -->
  <a-tooltip v-else-if="field.kind === 'json'" :title="jsonText">
    <code class="text-xs text-ant-text-secondary">{{ jsonSnippet }}</code>
  </a-tooltip>

  <!-- date / datetime / text / longtext / 兜底 -->
  <span v-else>{{ textValue }}</span>
</template>

<script setup lang="ts">
import type { FieldDef } from '@/models/types'
import { statusColor } from '@/models/fields'

defineOptions({ name: 'ModelCell' })

const props = defineProps<{
  row: Record<string, unknown>
  field: FieldDef
}>()

const rawValue = computed<unknown>(() => props.row[props.field.prop])
const textValue = computed(() => {
  const v = rawValue.value
  return v === null || v === undefined ? '' : String(v)
})
const boolValue = computed(() => rawValue.value === true || rawValue.value === 'true')
const numberValue = computed(() => Number(rawValue.value))
const numberText = computed(() =>
  Number.isFinite(numberValue.value) ? numberValue.value.toLocaleString() : '—',
)
const tagValues = computed(() => (Array.isArray(rawValue.value) ? rawValue.value.map(String) : []))
const jsonText = computed(() => {
  const v = rawValue.value
  if (v === null || v === undefined) return '—'
  return typeof v === 'string' ? v : JSON.stringify(v)
})
const jsonSnippet = computed(() =>
  jsonText.value.length > 60 ? `${jsonText.value.slice(0, 60)}…` : jsonText.value,
)

/** select/status：把存储值映射为可读标签（options.label），找不到就原样返回 */
const displayText = computed(() => {
  const opt = props.field.options?.find((o) => String(o.value) === String(rawValue.value))
  return opt?.label ?? textValue.value
})

/** status：优先使用 options.color，否则按值语义自动推断 */
function statusColorFor(field: FieldDef, value: unknown): string {
  return field.options?.find((o) => String(o.value) === String(value))?.color ?? statusColor(value)
}
</script>
