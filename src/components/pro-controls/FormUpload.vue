<template>
  <a-upload
    v-model:file-list="fileList"
    :action="action"
    :method="method"
    :name="name"
    :accept="accept"
    :multiple="isMultiple"
    :max-count="maxCount"
    :list-type="listType"
    :disabled="disabled"
    :before-upload="beforeUpload"
    :custom-request="resolvedCustomRequest"
    v-bind="nativeProps"
    @change="onUploadChange"
    @error="onUploadError"
  >
    <slot :file-list="fileList" :disabled="disabled">
      <!-- picture-card 模式：虚线框本身即触发区，放纯 icon（antd 惯例）；否则用带文案按钮 -->
      <a-button v-if="listType !== 'picture-card'" :disabled="disabled">
        <template #icon><UploadOutlined /></template>
        {{ buttonText }}
      </a-button>
      <div v-else class="flex flex-col items-center justify-center gap-1 text-ant-text-secondary">
        <PlusOutlined :class="{ 'opacity-40': disabled }" />
        <span v-if="buttonText" class="text-xs" :class="{ 'opacity-40': disabled }">
          {{ buttonText }}
        </span>
      </div>
    </slot>
  </a-upload>
</template>

<script setup lang="ts">
/**
 * FormUpload：文件字段「上传 / 更换」的通用控件（docs/model-form-file.md）。
 *
 * 定位：
 * - 值契约对普通字段友好：对外只暴露 value（按 valueMode 序列化的 url 形态），
 *   内部维护 UploadFile[] 并把「done 项」抽成 url 回写（url ⇄ UploadFile 双向转换收敛在此）。
 * - 不感知 ModelDef / 模型引擎：props 即契约，可独立用于任何页面 / 表单。
 * - 校验：值级（url 有没有/格式）交给外部 formRules；状态级（上传中/失败项）走
 *   expose.validate()，由承载表单在提交前统一调用。
 * - 自定义上传：beforeUpload 返回 false / customRequest 接管后，依赖上传完成把
 *   status 置 done 的项，本组件只负责序列化（无论谁推进来，done+url 即算有效）。
 *
 * 版本差异（与 a-upload 的关系）：未来若接入"受控 value 直连"能力可再演进；
 * 当前采用「回显重建 + onChange 回写」的非受控 file-list 形态，规避双向绑定死循环。
 */
import type { UploadChangeParam, UploadFile, UploadProps } from 'antdv-next'
import { PlusOutlined, UploadOutlined } from '@antdv-next/icons'
import { request } from '@/api/http'
import type { HttpMethod } from '@/api/core/types'
import type { FileItem, UploadValueMode } from './uploadValue'
import { resolveUploadValue, serializeUploadValue } from './uploadValue'

defineOptions({ name: 'FormUpload' })

const props = withDefaults(
  defineProps<{
    /** 存储值（按 valueMode 决定形状：string | string[] | FileItem[] | undefined） */
    value?: unknown
    /** 存储形状声明（见 uploadValue.ts） */
    valueMode?: UploadValueMode
    /** 上传地址（同 a-upload，自定义上传时被 beforeUpload 旁路） */
    action?: UploadProps['action']
    /** 上传方法，默认 POST */
    method?: UploadProps['method']
    /** 上传字段名，默认 'file' */
    name?: string
    /** 可选文件类型（'image/*' 或 '.pdf,.docx'），默认全部 */
    accept?: string
    /** 是否开启多选（配合 max-count>1），默认按 valueMode 推断：csv/array/files/prefixed 开 */
    multiple?: boolean
    /** 最多文件数：1 = 单文件（后选覆盖前者），>1 = 多文件 */
    maxCount?: number
    /** 展示形态：text / picture / picture-card */
    listType?: 'text' | 'picture' | 'picture-card'
    /** 只读 / 详情态：禁用交互，仅展示已有文件 */
    disabled?: boolean
    /** 上传前拦截（返回 false / Promise<File> 即旁路默认上传，转自定义逻辑），同 a-upload */
    beforeUpload?: UploadProps['beforeUpload']
    /** 完全接管上传（配合 action 不传使用），同 a-upload */
    customRequest?: UploadProps['customRequest']
    /** 按钮文案（默认「上传文件」） */
    buttonText?: string
    /** 其余 a-upload 原生 props 透传（含 value 无关项） */
    nativeProps?: Record<string, unknown>
  }>(),
  {
    value: undefined,
    valueMode: undefined,
    method: 'POST',
    name: 'file',
    accept: undefined,
    multiple: undefined,
    maxCount: 1,
    listType: 'text',
    disabled: false,
    beforeUpload: undefined,
    customRequest: undefined,
    action: '/api/files',
    buttonText: '上传文件',
    nativeProps: () => ({}),
  },
)

const emit = defineEmits<{
  /** 值已就绪（按 valueMode 序列化的 url 形态）；undefined = 无有效文件 */
  'update:value': [value: unknown]
  /** 原始文件列表变更（供高级层使用） */
  change: [fileList: UploadFile[]]
}>()

/** 当前编辑中的文件列表（受控，antd 通过 @change 带出变化，由本组件统一 set） */
const fileList = ref<UploadFile[]>([])

/** 解析 valueMode 兜底：缺省按 maxCount 推断（1 → 单文件 url；>1 → 逗号串） */
const mode = computed<UploadValueMode>(
  () =>
    props.valueMode ??
    (props.maxCount && props.maxCount > 1 ? { type: 'urls-csv' } : { type: 'url' }),
)

const isMultiple = computed(
  () => props.multiple ?? (props.maxCount !== undefined && props.maxCount > 1),
)

type UploadRequestOption = Parameters<NonNullable<UploadProps['customRequest']>>[0]

/** 上传路径：action 兼容旧写法 /api/files，统一去掉 /api 前缀交给 baseURL */
function uploadPath(): string {
  const action = typeof props.action === 'string' ? props.action : '/files'
  return action.replace(/^\/api(?=\/)/, '') || '/files'
}

/** 上传方法：a-upload 的 method 透传到统一传输层（非 PUT/PATCH 一律 POST） */
const uploadMethod = computed<HttpMethod>(() => {
  const raw = typeof props.method === 'string' ? props.method.toUpperCase() : 'POST'
  return raw === 'PUT' || raw === 'PATCH' ? raw : 'POST'
})

/** 透传 a-upload 的 data（附加表单字段）与 headers（仅取字符串值） */
function uploadExtras() {
  const data = props.nativeProps?.data
  const extraFields =
    data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : undefined

  const headers = props.nativeProps?.headers
  const extraHeaders =
    headers && typeof headers === 'object' && !Array.isArray(headers)
      ? Object.fromEntries(
          Object.entries(headers as Record<string, unknown>).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string',
          ),
        )
      : undefined

  return { extraFields, extraHeaders }
}

/**
 * 默认上传：走统一传输层（鉴权、超时、错误归一、取消都在基座里），
 * 替代 a-upload 直传；外部传入 customRequest 时仍可完全接管。
 */
async function defaultUpload(options: UploadRequestOption) {
  const { extraFields, extraHeaders } = uploadExtras()
  const form = new FormData()
  if (extraFields) {
    for (const [key, value] of Object.entries(extraFields)) {
      if (value === undefined || value === null) continue
      form.append(key, typeof value === 'string' ? value : JSON.stringify(value))
    }
  }
  const file = options.file as File
  form.append(props.name, file, file.name)

  try {
    const data = await request<{ url?: string }>({
      method: uploadMethod.value,
      url: uploadPath(),
      body: form,
      bodyType: 'multipart',
      headers: extraHeaders,
      timeout: 60_000,
      onUploadProgress: (event) => {
        if (!event.total) return
        options.onProgress?.({ percent: Math.round((event.loaded / event.total) * 100) })
      },
    })
    options.onSuccess?.(data)
  } catch (error) {
    options.onError?.(error as Error)
  }
}

const resolvedCustomRequest = computed(() => props.customRequest ?? defaultUpload)

/**
 * 已完成项的真实 url：只认服务端地址，禁止把 antd 的 thumbUrl（data URL）写回业务字段。
 */
function doneUrl(file: UploadFile): string | undefined {
  const url = typeof file.url === 'string' ? file.url : undefined
  if (!url || url.startsWith('data:')) return undefined
  return url
}

/** 由 value 重建回显文件列表（编辑态打开、或外部 value 变化时调用） */
function buildFileListFromValue(): UploadFile[] {
  const modeValue = mode.value
  const items: FileItem[] = resolveUploadValue(modeValue, props.value)
  return items.map((it, i) => ({
    uid: `u-${i}-${it.url}`,
    name: it.name ?? it.url.split('/').pop() ?? `file-${i}`,
    url: it.url,
    size: it.size,
    status: 'done',
  }))
}

/** 把当前 fileList 中「已完成的 url 部分」序列化成 value（用于与 props.value 比对） */
function currentValueOf(): unknown {
  const done = fileList.value.filter((f) => f.status === 'done' && doneUrl(f))
  const items: FileItem[] = done.map((f) => ({
    url: doneUrl(f) as string,
    name: f.name,
    size: f.size,
    ext: f.url?.includes('.') ? f.url.split('.').pop() : undefined,
  }))
  return serializeUploadValue(mode.value, items)
}

/**
 * props.value 变化 → 仅当与「当前已完成列表」不一致时重建回显。
 * 守护条件：onUploadChange emit 回写的 value 与 currentValueOf 一致 → 跳过重建，
 * 避免覆盖掉正在上传中的项；编辑态初开/外部覆盖则走到重建。
 */
watch(
  () => props.value,
  (v) => {
    if (JSON.stringify(currentValueOf()) === JSON.stringify(v)) return
    fileList.value = buildFileListFromValue()
  },
  { immediate: true },
)

/**
 * 从上传响应中提取真实 url。
 * antd 默认把 file.url 设为整个响应体（统一契约 {code,data:{url}} 时是对象），
 * 这里按契约解包：response.data.url → 回填 file.url，picture-card 才能渲染缩略图。
 */
function resolveUploadedUrl(file: UploadFile): { url?: string; thumbUrl?: string } {
  const resp = file.response as { data?: { url?: unknown }; url?: unknown } | undefined
  const rawUrl = resp?.data?.url ?? resp?.url
  const url =
    typeof rawUrl === 'string' ? rawUrl : typeof file.url === 'string' ? file.url : undefined
  return { url, thumbUrl: typeof file.thumbUrl === 'string' ? file.thumbUrl : undefined }
}

/**
 * 上传状态变化：
 * - fileList 由 v-model:file-list 天然受控（antd emit update:file-list → 写回本 ref），
 *   这里不做数组替换（替换新对象可能与 antd 内部 mergedFileList 的引用断开，导致列表不刷新）。
 * - 对 done 项仅原地补 url/thumbUrl（保持引用），picture-card 才能解析到缩略图地址；
 * - 从 fileList 抽 done+url 序列化回写 value。
 */
function onUploadChange({ fileList: list }: UploadChangeParam<UploadFile>) {
  for (const f of list) {
    if (f.status === 'done') {
      const { url, thumbUrl } = resolveUploadedUrl(f)
      if (url && f.url !== url) f.url = url
      if (thumbUrl && !f.thumbUrl) f.thumbUrl = thumbUrl
    }
  }
  emit('change', list)
  const done = list.filter((f) => f.status === 'done' && doneUrl(f))
  const items: FileItem[] = done.map((f) => {
    const url = doneUrl(f) as string
    return {
      url,
      name: f.name,
      size: f.size,
      ext: url.includes('.') ? url.split('.').pop() : undefined,
    }
  })
  emit('update:value', serializeUploadValue(mode.value, items))
}

/** 上传错误兜底：触发一次虚变更，确保失败项不被序列化（done 过滤天然排除） */
function onUploadError() {
  emit('change', fileList.value)
}

/** 状态级校验：存在 uploading/error 项 → 拒绝（值级校验交给外部 formRules） */
async function validate(): Promise<boolean> {
  const bad = fileList.value.some((f) => f.status === 'uploading' || f.status === 'error')
  return !bad
}

defineExpose({
  validate,
  getFileList: () => fileList.value,
})
</script>
