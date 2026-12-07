/**
 * mock server 侧类型与统一契约（仅 Node 侧被 vite 插件消费，不进前端 bundle）。
 *
 * 行接口在此声明为「字段图谱」的落地形态；前端 src/api/*.ts 各有镜像行类型，
 * 真实项目里由 OpenAPI 对齐——这里同样各维护一份、只保证形状一致。
 */
export type RowStatus = 'active' | 'inactive'

// ---- 用户（字符串/枚举/布尔/日期/金额/标签/长文本/头像 全覆盖）----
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

// ---- 订单（金额/百分比/嵌套对象/嵌套数组/日期时间/枚举）----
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

// ---- 商品（金额/库存数字/图片/百分比/嵌套对象/长文本/上下架）----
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

// ---- 客户联系（头像/多文本/枚举等级/布尔/日期时间）----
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

// ---- 文章（长文本正文/封面图/数字/布尔/多状态）----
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

// ---- 发票（金额/税号字符串/枚举/日期）----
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

// ---- 任务（百分比进度/日期区间/优先级枚举/多标签/嵌套变更）----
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

// ---- 操作日志（只读：布尔/数字耗时/嵌套设备/日期时间）----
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

/** 远程下拉/树的选项形状：与前端 src/components/pro-search/types.ts 的 SearchOption 镜像 */
export interface SearchOption {
  label: string
  value: string
  children?: SearchOption[]
}

/** JSON 文件即「一张表」：rows 为全部记录，_meta.nextId 为自增游标 */
export interface StoreFile<T> {
  rows: T[]
  _meta: { nextId: number; seedVersion?: number }
}

/** 统一响应壳：code=0 成功，非 0 携带 message（列表另含 rows/total） */
export interface ApiResponse<T = unknown> {
  code: number
  message: string
  data?: T
  rows?: T[]
  total?: number
}
