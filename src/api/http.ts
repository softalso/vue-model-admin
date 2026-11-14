/**
 * axios 统一实例与封装。
 *
 * 契约（与 mock/routes.ts 对齐，换真实后端时只改这里的解包/业务码判断即可）：
 * - 成功：HTTP 2xx + body { code: 0, ... }
 * - 业务失败：HTTP 2xx + body { code 非 0, message }（列表类不会有此形态）
 * - HTTP 层失败：4xx/5xx，body { code, message } 或网络/超时
 *
 * 拦截器职责：
 * - 请求：注入鉴权头（占位，真实项目从 auth store 取）
 * - 响应：把上述三类失败统一转成 message 提示 + reject；成功不做拆壳，
 *   保留下 `code/rows/total` 外层，供 useCrudTable 的白名单解析使用。
 *
 * 所有用户可见文案走 t()（非组件环境用 i18n.global.t），弹提示走 useApp() 全局单例。
 */
import axios, { type AxiosInstance, type AxiosResponse } from 'axios'

import { useApp } from '@/composables/app'
import { i18n } from '@/locales'

/** 后端统一响应壳（列表含 rows/total；单个对象操作含 data） */
export interface ApiResponse<T = unknown> {
  code: number
  message: string
  rows?: T[]
  total?: number
  data?: T
}

/** 列表统一出参：行数组 + 过滤后总数（服务端分页） */
export interface PageResult<T> {
  rows: T[]
  total: number
}

/** 业务码约定：0 成功 */
const OK_CODE = 0

const instance: AxiosInstance = axios.create({
  baseURL: '/api',
  timeout: 10_000,
})

// 请求拦截器：注入鉴权头（占位 —— 真实项目从 auth store 读取 token）
instance.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.set('Authorization', `Bearer ${token}`)
  return config
})

// 响应拦截器：成功原样过，业务码/HTTP 错误统一 message + reject
instance.interceptors.response.use(
  (response: AxiosResponse<ApiResponse>) => {
    const body = response.data
    if (body && typeof body === 'object' && typeof body.code === 'number') {
      if (body.code !== OK_CODE) {
        const message = body.message || i18n.global.t('http.businessError')
        useApp().message.error(message)
        return Promise.reject(new Error(message))
      }
    }
    return response
  },
  (error: { response?: AxiosResponse<ApiResponse>; message?: string; code?: string | number }) => {
    // 无响应 = 网络中断 / 超时（single-spa 同理）
    if (!error.response) {
      const hint =
        error.code === 'ECONNABORTED'
          ? i18n.global.t('http.timeout')
          : i18n.global.t('http.networkError')
      useApp().message.error(hint)
      return Promise.reject(error)
    }
    const { status } = error.response
    const message = error.response.data?.message || `${i18n.global.t('http.httpError')} ${status}`
    useApp().message.error(message)
    return Promise.reject(error)
  },
)

/** 列表查询：请求后拆出 rows/total（空数据回退，不抛错） */
export async function fetchList<T>(url: string, params: object): Promise<PageResult<T>> {
  // 泛型见 ApiResponse<T>：rows 即「行数组」，故这里 T 直接取行类型
  const { data } = await instance.get<ApiResponse<T>>(url, { params })
  return { rows: data.rows ?? [], total: data.total ?? 0 }
}

/** 新增：返回服务端分配 id 后的完整行 */
export async function postCreate<T>(url: string, payload: Record<string, unknown>): Promise<T> {
  const { data } = await instance.post<ApiResponse<T>>(url, payload)
  if (data.data === undefined) throw new Error(i18n.global.t('http.emptyData'))
  return data.data
}

/** 更新：返回合并后的完整行 */
export async function putUpdate<T>(url: string, payload: Record<string, unknown>): Promise<T> {
  const { data } = await instance.put<ApiResponse<T>>(url, payload)
  if (data.data === undefined) throw new Error(i18n.global.t('http.emptyData'))
  return data.data
}

/** 单删 */
export async function removeOne(url: string): Promise<void> {
  await instance.delete(url)
}

/** 批删：返回实际删除数量 */
export async function removeMany(url: string, ids: Array<string | number>): Promise<number> {
  const { data } = await instance.delete<ApiResponse<{ deleted: number }>>(url, {
    params: { ids: ids.join(',') },
  })
  return data.data?.deleted ?? 0
}

export default instance
