/**
 * 用户实体 api（模型风格）：行类型 + 统一 CRUD 实例。
 * 请求/解包/错误归一化由 @/api/http 统一负责，这里只定类型与路径。
 */
import { createModelApi, type ModelApi } from '@/api/model'
import type { RowStatus } from '@/api/types'

/** 用户行（mock/mock/types.ts 的镜像，字段以种子为准） */
export interface UserRow {
  id: number
  username: string
  name: string
  avatar: string
  gender: 'male' | 'female' | 'unknown'
  email: string
  phone: string
  dept: string
  role: 'admin' | 'editor' | 'viewer'
  tags: string[]
  balance: number
  score: number
  status: RowStatus
  isVip: boolean
  birthDate: string
  lastLoginAt: string
  remark: string
  createdAt: string
}

export const usersApi: ModelApi<UserRow> = createModelApi<UserRow>('/users')
