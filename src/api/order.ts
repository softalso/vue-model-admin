/**
 * 订单实体 api（模型风格）：行类型 + 统一 CRUD 实例。
 * 请求/解包/错误归一化由 @/api/http 统一负责，这里只定类型与路径。
 */
import { createModelApi, type ModelApi } from '@/api/model'

/** 订单行（mock/mock/types.ts 的镜像） */
export interface OrderRow {
  id: number
  orderNo: string
  merchant: string
  amount: number
  payAmount: number
  discount: number
  status: 'pending' | 'paid' | 'shipped' | 'completed' | 'cancelled'
  payMethod: 'alipay' | 'wechat' | 'card' | 'cod'
  paidAt: string
  shippedAt: string
  receiver: { name: string; phone: string; address: string }
  items: { sku: string; name: string; qty: number; price: number }[]
  priority: boolean
  rating: number
  tags: string[]
  remark: string
  createdAt: string
}

export const ordersApi: ModelApi<OrderRow> = createModelApi<OrderRow>('/orders')
