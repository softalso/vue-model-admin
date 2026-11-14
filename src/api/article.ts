/**
 * 文章实体 api（模型风格）：行类型 + 统一 CRUD 实例。
 * 请求/解包/错误归一化由 @/api/http 统一负责，这里只定类型与路径。
 */
import { createModelApi, type ModelApi } from '@/api/model'

/** 文章行（mock/mock/types.ts 的镜像） */
export interface ArticleRow {
  id: number
  title: string
  author: string
  category: string
  summary: string
  content: string
  cover: string
  tags: string[]
  viewCount: number
  likeCount: number
  isTop: boolean
  status: 'draft' | 'published' | 'archived'
  publishedAt: string
  createdAt: string
}

export const articlesApi: ModelApi<ArticleRow> = createModelApi<ArticleRow>('/articles')
