/**
 * 任务实体 api（模型风格）：行类型 + 统一 CRUD 实例。
 * 请求/解包/错误归一化由 @/api/http 统一负责，这里只定类型与路径。
 */
import { createModelApi, type ModelApi } from '@/api/model'

/** 任务行（mock/mock/types.ts 的镜像） */
export interface TaskRow {
  id: number
  title: string
  owner: string
  project: string
  priority: 'low' | 'medium' | 'high' | 'urgent'
  status: 'todo' | 'doing' | 'done'
  progress: number
  labels: string[]
  isMilestone: boolean
  startDate: string
  dueDate: string
  changes: { at: string; by: string; note: string }[]
  createdAt: string
}

export const tasksApi: ModelApi<TaskRow> = createModelApi<TaskRow>('/tasks')
