/**
 * 操作日志实体 api（模型风格）：行类型 + 统一 CRUD 实例。
 * 请求/解包/错误归一化由 @/api/http 统一负责，这里只定类型与路径。
 */
import { createModelApi, type ModelApi } from '@/api/model'

/** 日志行（mock/mock/types.ts 的镜像；只读表，引擎不提供写操作） */
export interface LogRow {
  id: number
  operator: string
  action: string
  module: string
  targetId: number
  ip: string
  success: boolean
  durationMs: number
  device: { ua: string; os: string; browser: string }
  detail: { from: string; to: string }
  occurredAt: string
}

export const logsApi: ModelApi<LogRow> = createModelApi<LogRow>('/logs')
