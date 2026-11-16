/**
 * 选项统一解析层：把「远程选项」收敛成一处声明、一处拉取、三处共享。
 *
 * 背景：搜索区（ProSearch）、表单弹窗（ModelFormModal）、表格单元格标签映射（ModelCell）
 * 都需要字段的选项。本层提供：
 * - FieldDef.optionsRequest：字段级「统一源」，搜索/表单/表格三处共享同一份数据，
 *   同一 key 只发一次请求，结果进共享 optionStore（一次拉取、处处复用）。
 * - FieldDef.formOptions.request：表单层「专属源」，仅表单消费、打开时拉取，
 *   用于表单想用和全局不同的选项（如级联筛选）。
 * - FieldDef.searchOptions.request（searchOptions 里配）：搜索层「专属源」，仅搜索消费。
 *
 * 优先级（每层各自执行）：
 *   层专属 request > optionsRequest 统一源 > 静态 options（field.options / 层内 options）
 *
 * 错误处理：失败不向 optionStore 写值，下个消费方触发重试；错误提示由 axios 拦截器统一负责。
 */
import { reactive } from 'vue'
import type { FieldDef, OptionsRequest, SearchOption } from './types'
export type { OptionsRequest, SearchOption }

/** 共享结果集：所有消费方读同一份数据（reactive，写后模板/表格自动更新） */
export const optionStore = reactive(new Map<string, SearchOption[]>())

/** 进行中的请求（Promise 去重：并发消费者共用同一个请求），settle 后移除以支持重试 */
const pending = new Map<string, Promise<SearchOption[]>>()

/** 拉取一次并按 key 写入共享 store；失败时移除 pending，允许后续重试 */
async function runKey(key: string, fetcher: () => Promise<SearchOption[]>): Promise<void> {
  let p = pending.get(key)
  if (!p) {
    p = fetcher()
    pending.set(key, p)
  }
  try {
    optionStore.set(key, await p)
  } catch {
    // 提示已由 axios 拦截器处理；不写 store，后续消费方会重新触发
  } finally {
    pending.delete(key)
  }
}

/** 拉一次并共享结果；命中缓存直接短路（不重拉） */
function loadShared(spec: OptionsRequest): Promise<void> {
  if (optionStore.has(spec.key)) return Promise.resolve()
  return runKey(spec.key, spec.fetcher)
}

/**
 * 字段级统一源解析入口（搜索/表单/表格共享）：有 optionsRequest 就按 key 拉并共享。
 * 没有则返回 undefined，消费方回退到静态 options / 层专属 request。
 */
export function resolveFieldOptions(field: FieldDef): Promise<void> | undefined {
  if (field.optionsRequest) return loadShared(field.optionsRequest)
  return undefined
}

/** 从共享 store 取字段统一源当前已加载的选项（未加载返回 undefined，消费方回退静态） */
export function loadedOptions(field: FieldDef): SearchOption[] | undefined {
  return field.optionsRequest ? optionStore.get(field.optionsRequest.key) : undefined
}

/**
 * 表单层解析入口：formOptions.request（表单专属源）优先，否则回退到字段级统一源。
 * 表单专属源用私钥 #form:<prop> 隔离（只属于该字段的表单，不影响搜索/表格）。
 */
export function resolveFormOptions(field: FieldDef): Promise<void> | undefined {
  const request = field.formOptions?.request
  if (request) {
    const key = `#form:${field.prop}`
    if (optionStore.has(key)) return Promise.resolve()
    return runKey(key, request)
  }
  return resolveFieldOptions(field)
}

/** 表单层当前可用选项：优先表单专属源（formOptions.request）已加载结果，否则统一源 */
export function loadedFormOptions(field: FieldDef): SearchOption[] | undefined {
  if (field.formOptions?.request) return optionStore.get(`#form:${field.prop}`)
  return loadedOptions(field)
}

/** 批量预拉（供页面/引擎初始化调用：进表格前字典已就位，单元格免"先原值后标签"跳变） */
export function preloadFieldOptions(fields: FieldDef[]): Promise<void>[] {
  return fields.flatMap((f) => {
    const p = resolveFormOptions(f)
    return p ? [p] : []
  })
}
