/**
 * mock 数据源 3：商品列表 —— 嵌套分页（不同字段名）形后端。
 * 出参：page.number/page.size 嵌套；回包：{ list, count }。
 * 业务字段：品类 / 价格 / 库存。
 */
import { delay, readPageIndex, slicePage } from './common'

export interface ProductRow {
  id: number
  name: string
  category: string
  price: number
  stock: number
  status: 'active' | 'inactive'
  createdAt: string
}

export interface ProductsResponse {
  list: ProductRow[]
  count: number
}

const CATEGORIES = ['食品饮料', '家用电器', '数码配件', '美妆个护', '图书文娱'] as const
const BRANDS = ['果丰', '青禾', '极数', '云裳', '阅享', '能量'] as const

const ALL_ROWS: ProductRow[] = Array.from({ length: 24 }, (_, i) => ({
  id: i + 1,
  name: `${BRANDS[i % BRANDS.length]}${(i % 5) + 1}号`,
  category: CATEGORIES[i % CATEGORIES.length],
  price: 9.9 + ((i * 61) % 990) / 10,
  stock: (i * 37) % 500,
  status: i % 2 === 0 ? 'active' : 'inactive',
  createdAt: `2025-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
}))

/** 对接该后端的请求函数（回包容器为 list/count） */
export async function queryProducts(params: Record<string, unknown>): Promise<ProductsResponse> {
  await delay()
  let rows = ALL_ROWS
  if (params.name) rows = rows.filter((r) => r.name.includes(String(params.name)))
  if (params.status) rows = rows.filter((r) => r.status === String(params.status))
  const { pageNum, pageSize } = readPageIndex(params)
  return {
    list: slicePage(rows, pageNum, pageSize),
    count: rows.length,
  }
}
