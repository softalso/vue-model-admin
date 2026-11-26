/**
 * 请求体编码：JSON / x-www-form-urlencoded / multipart。
 *
 * 关键约束：
 * - form 用 URLSearchParams，浏览器按 utf-8 编码；
 * - multipart 不手写 Content-Type（boundary 必须交给浏览器生成）；
 * - 空值按 skip 处理，与 query 的「空值不发」保持一致。
 */
import type { BodyType } from './types'

export interface EncodedBody {
  data: unknown
  /** multipart 为空：交给浏览器生成 boundary */
  contentType?: string
}

function isAppendable(value: unknown): value is Blob {
  return typeof Blob !== 'undefined' && value instanceof Blob
}

/** 普通对象/数组 → JSON 字符串（form / multipart 无法直接承载结构化值） */
function stringify(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value)
}

/** 对象 → URLSearchParams：数组重复键，对象 JSON 序列化 */
function toURLSearchParams(body: unknown): URLSearchParams {
  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return body
  const search = new URLSearchParams()
  if (!body || typeof body !== 'object') return search
  for (const [key, value] of Object.entries(body)) {
    if (value === undefined || value === null) continue
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item === undefined || item === null) continue
        search.append(key, stringify(item))
      }
      continue
    }
    search.append(key, stringify(value))
  }
  return search
}

/** 对象 → FormData：Blob/File 原样追加，数组重复键，其余 JSON 序列化 */
function toFormData(body: unknown): FormData {
  // 已是 FormData 时原样透传（调用方自行 append 文件/字段）
  if (typeof FormData !== 'undefined' && body instanceof FormData) return body
  const form = new FormData()
  if (!body || typeof body !== 'object') return form
  for (const [key, value] of Object.entries(body)) {
    if (value === undefined || value === null) continue
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item === undefined || item === null) continue
        form.append(key, isAppendable(item) ? item : stringify(item))
      }
      continue
    }
    form.append(key, isAppendable(value) ? value : stringify(value))
  }
  return form
}

/** 按 bodyType 编码；undefined 表示无请求体（GET / 无 body 的 DELETE） */
export function encodeBody(body: unknown, type: BodyType): EncodedBody {
  if (body === undefined) return { data: undefined }
  if (type === 'json') {
    return { data: body, contentType: 'application/json;charset=utf-8' }
  }
  if (type === 'form') {
    return {
      data: toURLSearchParams(body),
      contentType: 'application/x-www-form-urlencoded;charset=utf-8',
    }
  }
  return { data: toFormData(body) }
}
