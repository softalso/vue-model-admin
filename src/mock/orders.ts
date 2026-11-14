/**
 * mock 数据源 2：订单列表 —— 平铺分页形后端。
 * 出参：pageNum/pageSize 平铺；回包：{ rows, total }。
 * 业务字段与用户列表完全不同（订单号 / 商户 / 金额）。
 */
import { delay, readPageIndex, slicePage } from './common'

export interface OrderRow {
  id: number
  orderNo: string
  merchant: string
  amount: number
  status: 'active' | 'inactive'
  createdAt: string
}

export interface OrdersResponse {
  rows: OrderRow[]
  total: number
}

const MERCHANTS = [
  '星巴克',
  '盒马鲜生',
  '美团买菜',
  '瑞幸咖啡',
  '山姆会员店',
  '永辉超市',
  '大润发',
  '每日优鲜',
] as const

const ALL_ROWS: OrderRow[] = Array.from({ length: 30 }, (_, i) => ({
  id: i + 1,
  orderNo: `D${String(i + 1).padStart(6, '0')}`,
  merchant: MERCHANTS[i % MERCHANTS.length],
  amount: 50 + ((i * 137) % 950),
  status: i % 4 === 0 ? 'active' : 'inactive',
  createdAt: `2025-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
}))

/** 对接该后端的请求函数（回包容器为 rows/total） */
export async function queryOrders(params: Record<string, unknown>): Promise<OrdersResponse> {
  await delay()
  let rows = ALL_ROWS
  if (params.orderNo) rows = rows.filter((r) => r.orderNo.includes(String(params.orderNo)))
  if (params.status) rows = rows.filter((r) => r.status === String(params.status))
  const { pageNum, pageSize } = readPageIndex(params)
  return {
    rows: slicePage(rows, pageNum, pageSize),
    total: rows.length,
  }
}
