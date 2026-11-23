<template>
  <!-- avatar：头像（detail 更大） -->
  <a-avatar
    v-if="field.kind === 'avatar'"
    :src="textValue"
    shape="square"
    :size="isDetail ? 48 : 'small'"
  />

  <!-- image：图片（detail 大图可预览，cell 小缩略图） -->
  <a-image
    v-else-if="field.kind === 'image'"
    :src="textValue"
    :width="isDetail ? 120 : 44"
    :height="isDetail ? 90 : 36"
    class="rounded"
    style="object-fit: cover"
    :preview="true"
  />

  <!-- file：url 列表 → 图片墙 + 非图片下载/预览（详情），cell 态小图标 + 文件名 -->
  <span v-else-if="field.kind === 'file' && !fileItems.length" class="text-ant-text-secondary">
    —
  </span>
  <a-space v-else-if="field.kind === 'file'" :size="8" wrap>
    <template v-for="item in fileItems" :key="item.url">
      <a-image
        v-if="isImageUrl(item.url)"
        :src="item.url"
        :width="isDetail ? 80 : 36"
        :height="isDetail ? 60 : 28"
        class="rounded"
        style="object-fit: cover"
        :preview="true"
      />
      <a-button v-else type="link" size="small" :href="item.url" target="_blank">
        <FileTextOutlined class="mr-1" />
        {{ fileName(item) }}
      </a-button>
    </template>
  </a-space>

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
  <a-tag v-else-if="field.kind === 'status'" :color="statusColorFor(rawValue)">
    {{ displayText }}
  </a-tag>

  <!-- select：普通文本（值映射标签） -->
  <span v-else-if="field.kind === 'select'">{{ displayText }}</span>

  <!-- money / number / percent：数值排版 -->
  <span v-else-if="field.kind === 'money'">¥ {{ numberText }}</span>
  <span v-else-if="field.kind === 'percent'">{{ numberText }}%</span>
  <span v-else-if="field.kind === 'number'">{{ numberText }}</span>

  <!-- json：cell 紧凑摘要 + tooltip；detail 完整 JSON 块 -->
  <a-tooltip v-else-if="field.kind === 'json' && !isDetail" :title="jsonText">
    <code class="text-xs text-ant-text-secondary">{{ jsonSnippet }}</code>
  </a-tooltip>
  <pre
    v-else-if="field.kind === 'json'"
    class="m-0 rounded bg-ant-fill-secondary p-2 text-xs leading-relaxed text-ant-text"
    >{{ jsonText }}</pre>

  <!-- longtext：cell 截断+tooltip；detail 完整段落 -->
  <a-tooltip v-else-if="field.kind === 'longtext' && !isDetail" :title="textValue">
    <span>{{ textSnippet }}</span>
  </a-tooltip>
  <span v-else-if="field.kind === 'longtext'">{{ textValue }}</span>

  <!-- text / date / datetime / 兜底：detail 完整文本，cell 省略 -->
  <span v-else>{{ isDetail ? textValue : textSnippet }}</span>
</template>

<script setup lang="ts">
import { FileTextOutlined } from '@antdv-next/icons'
import type { FieldDef, SearchOption } from '@/models/types'
import { statusColor } from '@/models/fields'
import { loadedOptions, resolveFieldOptions } from '@/models/options'

defineOptions({ name: 'ModelCellValue' })

const props = defineProps<{
  field: FieldDef
  /** 字段值（已从行对象取出，与表格 ModelCell 解耦） */
  value: unknown
  /** 渲染状态：cell 压缩态（表格）/ detail 舒展态（详情） */
  variant?: 'cell' | 'detail'
}>()

const isDetail = computed(() => props.variant === 'detail')

const rawValue = computed(() => props.value)
const textValue = computed(() => {
  const v = rawValue.value
  return v === null || v === undefined ? '' : String(v)
})
/** cell 态文本省略（详情展示完整文本） */
const textSnippet = computed(() =>
  textValue.value.length > 80 ? `${textValue.value.slice(0, 80)}…` : textValue.value,
)
const boolValue = computed(() => rawValue.value === true || rawValue.value === 'true')
const numberValue = computed(() => Number(rawValue.value))
const numberText = computed(() =>
  Number.isFinite(numberValue.value) ? numberValue.value.toLocaleString() : '—',
)
const tagValues = computed(() => (Array.isArray(rawValue.value) ? rawValue.value.map(String) : []))
const jsonText = computed(() => {
  const v = rawValue.value
  if (v === null || v === undefined) return '—'
  return typeof v === 'string' ? v : JSON.stringify(v, null, 2)
})
const jsonSnippet = computed(() =>
  jsonText.value.length > 60 ? `${jsonText.value.slice(0, 60)}…` : jsonText.value,
)

/**
 * 标签映射选项：远程统一源（optionsRequest 已加载）优先，退而求其次才用静态 field.options。
 * 读 optionStore 是响应式的——统一源加载完成后自动刷新，单元格称号从"原值"平滑变为"标签"。
 * 这里同时幂等触发加载（命中缓存短路，不会重复请求）。
 */
const labelOptions = computed<SearchOption[] | undefined>(
  () => loadedOptions(props.field) ?? (props.field.options as SearchOption[] | undefined),
)
watchEffect(() => {
  void resolveFieldOptions(props.field)
})

/** select/status：把存储值映射为可读标签（options.label），找不到就原样返回 */
const displayText = computed(() => {
  const opt = labelOptions.value?.find((o) => String(o.value) === String(rawValue.value))
  return opt?.label ?? textValue.value
})

/** status：优先使用 options 里的 color（统一源/静态都行），没有才按值语义自动推断 */
function statusColorFor(value: unknown): string {
  const match = labelOptions.value?.find((o) => String(o.value) === String(value))
  const color = match && 'color' in match ? (match as { color?: string }).color : undefined
  return color ?? statusColor(value)
}

// ---- file 字段：把存储值宽容解析成 url 列表（兼容 url / urls-csv / urls-array / files 各 valueMode） ----
interface FileItemLike {
  url: string
  name?: string
  size?: number
  ext?: string
}

const fileItems = computed<FileItemLike[]>(() => {
  const v = rawValue.value
  if (Array.isArray(v)) {
    return v
      .map((it): FileItemLike | undefined => (typeof it === 'string' ? { url: it } : it))
      .filter((it): it is FileItemLike => Boolean(it?.url))
  }
  if (typeof v === 'string' && v.length) {
    // 兼容 urls-csv：逗号拼接的多 url 串
    const urls = v
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    return urls.map((url) => ({ url }))
  }
  return []
})

/** 展示名：优先 name，其次从 url 尾部取文件名 */
function fileName(item: FileItemLike): string {
  if (item.name) return item.name
  const tail = item.url.split('/').pop()
  return tail?.length ? tail : item.url
}

/** 图片判定（与 FormUpload 语义一致）：扩展名或 data:image 头 */
function isImageUrl(url: string): boolean {
  return /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(url) || /^data:image\//.test(url)
}
</script>
