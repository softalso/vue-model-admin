/**
 * 发票实体 api（模型风格）：行类型 + 统一 CRUD 实例。
 * 请求/解包/错误归一化由 @/api/http 统一负责，这里只定类型与路径。
 */
import { createModelApi, type ModelApi } from '@/api/model'

/** 发票行（mock/mock/types.ts 的镜像） */
export interface InvoiceRow {
  id: number
  invoiceNo: string
  type: '专用' | '普通' | '电子'
  company: string
  buyer: string
  taxNo: string
  amount: number
  taxRate: number
  taxAmount: number
  status: 'pending' | 'approved' | 'void'
  issueDate: string
  operator: string
  remark: string
  createdAt: string
}

export const invoicesApi: ModelApi<InvoiceRow> = createModelApi<InvoiceRow>('/invoices')
