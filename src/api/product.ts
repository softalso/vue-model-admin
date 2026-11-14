/**
 * 商品实体 api（模型风格）：行类型 + 统一 CRUD 实例。
 * 请求/解包/错误归一化由 @/api/http 统一负责，这里只定类型与路径。
 */
import { createModelApi, type ModelApi } from '@/api/model'

/** 商品行（mock/mock/types.ts 的镜像） */
export interface ProductRow {
  id: number
  name: string
  category: string
  brand: string
  sku: string
  price: number
  cost: number
  stock: number
  safeStock: number
  sales: number
  rating: number
  weight: number
  cover: string
  status: 'on' | 'off'
  tags: string[]
  attributes: { color: string; size: string; battery: string }
  description: string
  publishedAt: string
  createdAt: string
}

export const productsApi: ModelApi<ProductRow> = createModelApi<ProductRow>('/products')
