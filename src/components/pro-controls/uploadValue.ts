/**
 * 文件字段「存储值 ⇄ 内部表示」的序列化矩阵（纯函数，无 Vue 依赖）。
 *
 * 背景：kind:'file' 的值按 valueMode 分组折——单字符串 url、逗号串、字符串数组、
 * 元数据对象数组、相对路径+base 五种（见 formOptions / FieldDef 的文件字段配置与 FormUpload）。
 * FormUpload 内部不强存这种多态，统一解析成「url 列表 + 可选元数据」，读写两侧都过本层。
 *
 * 对外只暴露两个纯函数：
 * - resolveUploadValue(mode, value) → FileItem[]（读：value → 内部）
 * - serializeUploadValue(mode, items) → 存储值（写：内部 → value）
 * 组件的 UploadFile 转换基于 FileItem（url/name/size/ext），二者只差 uid/status 等控件字段。
 */
import type { StoredFileMeta } from '@/models/types'

/** FileItem：内部统一表示（上传完成/回显均落到它） */
export interface FileItem {
  url: string
  name?: string
  size?: number
  ext?: string
}

/**
 * valueMode：
 * - url          单文件字符串
 * - urls-csv     多文件逗号拼接字符串（易读、适合 Handled 字段）
 * - urls-array   多文件字符串数组
 * - files        多文件元数据对象数组（{ url, name, size?, ext? }）
 * - prefixed     多文件相对路径数组，渲染/展示用 baseURL 拼接（baseURL 在组件/调用侧，本层只负责原样拆分）
 */
export type UploadValueMode =
  | { type: 'url' }
  | { type: 'urls-csv' }
  | { type: 'urls-array' }
  | { type: 'files' }
  | { type: 'prefixed' }

/** 把入库值解析成内部 FileItem[]（读方向） */
export function resolveUploadValue(mode: UploadValueMode, value: unknown): FileItem[] {
  switch (mode.type) {
    case 'url':
      return isNonEmptyStr(value) ? [{ url: value as string }] : []
    case 'urls-csv':
      return isNonEmptyStr(value)
        ? (value as string)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((url) => ({ url }))
        : []
    case 'urls-array':
    case 'prefixed':
      // 形态宽容：声明数组模式但库里存了单个字符串（如旧 image 字段升级），当单元素数组回显。
      return Array.isArray(value)
        ? (value as unknown[]).filter(isNonEmptyStr).map((url) => ({ url: url as string }))
        : isNonEmptyStr(value)
          ? [{ url: value as string }]
          : []
    case 'files':
      return Array.isArray(value)
        ? (value as StoredFileMeta[])
            .filter((f) => isNonEmptyStr(f?.url))
            .map((f) => ({
              url: f.url,
              name: f.name,
              size: f.size,
              ext: f.ext,
            }))
        : []
  }
}

/** 把内部 FileItem[] 序列化为入库值（写方向） */
export function serializeUploadValue(mode: UploadValueMode, items: FileItem[]): unknown {
  const clean = items.filter((f) => isNonEmptyStr(f.url))
  switch (mode.type) {
    case 'url':
      return clean[0]?.url ?? undefined
    case 'urls-csv':
      return clean.map((f) => f.url).join(',') || undefined
    case 'urls-array':
    case 'prefixed':
      return clean.map((f) => f.url)
    case 'files':
      return clean.map<StoredFileMeta>((f) => ({
        url: f.url,
        ...(f.name !== undefined ? { name: f.name } : {}),
        ...(f.size !== undefined ? { size: f.size } : {}),
        ...(f.ext !== undefined ? { ext: f.ext } : {}),
      }))
  }
}

/** 拼接预览地址（prefixed 模式用 baseURL 前缀补全） */
export function resolvePreviewUrl(
  mode: UploadValueMode,
  baseURL: string | undefined,
  item: FileItem,
): string {
  if (mode.type === 'prefixed' && baseURL) return `${baseURL}${item.url}`
  return item.url
}

function isNonEmptyStr(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0
}
