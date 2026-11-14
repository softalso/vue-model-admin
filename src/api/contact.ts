/**
 * 客户联系实体 api（模型风格）：行类型 + 统一 CRUD 实例。
 * 请求/解包/错误归一化由 @/api/http 统一负责，这里只定类型与路径。
 */
import { createModelApi, type ModelApi } from '@/api/model'
import type { RowStatus } from '@/api/types'

/** 客户联系行（mock/mock/types.ts 的镜像） */
export interface ContactRow {
  id: number
  name: string
  avatar: string
  gender: 'male' | 'female' | 'unknown'
  company: string
  title: string
  phone: string
  email: string
  wechat: string
  region: string
  level: 'common' | 'important' | 'core'
  status: RowStatus
  hasCooperation: boolean
  visitCount: number
  lastContactAt: string
  note: string
  createdAt: string
}

export const contactsApi: ModelApi<ContactRow> = createModelApi<ContactRow>('/contacts')
