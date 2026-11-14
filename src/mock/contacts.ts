/**
 * mock 数据源 4：客户联系 —— 包壳形后端（字段名最特殊，白名单探测失效）。
 * 出参：pageNum/pageSize 平铺；回包：{ code, result: { records, totalRecords } }。
 * 需要「解析壳」：页面配 parse-response 取 result.records / result.totalRecords。
 */
import { delay, readPageIndex, slicePage } from './common'

export interface ContactRow {
  id: number
  name: string
  phone: string
  region: string
  status: 'active' | 'inactive'
  createdAt: string
}

export interface ContactsResponse {
  code: number
  msg: string
  result: {
    records: ContactRow[]
    totalRecords: number
  }
}

const REGIONS = ['华东', '华南', '华北', '西南', '西北'] as const
const NAMES = [
  '陈曦',
  '刘敏',
  '杨志',
  '赵倩',
  '黄磊',
  '周颖',
  '吴桐',
  '徐浩',
  '孙悦',
  '马骏',
  '朱婷',
  '胡南',
  '郭晨',
  '何静',
  '高远',
  '林青',
] as const

const ALL_ROWS: ContactRow[] = Array.from({ length: 22 }, (_, i) => ({
  id: i + 1,
  name: NAMES[i % NAMES.length],
  phone: `13${String(700000000 + i * 1371000).slice(0, 9)}`,
  region: REGIONS[i % REGIONS.length],
  status: i % 3 === 1 ? 'active' : 'inactive',
  createdAt: `2025-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
}))

/** 对接该后端的请求函数（回包外包一层 result 壳） */
export async function queryContacts(params: Record<string, unknown>): Promise<ContactsResponse> {
  await delay()
  let rows = ALL_ROWS
  if (params.name) rows = rows.filter((r) => r.name.includes(String(params.name)))
  if (params.status) rows = rows.filter((r) => r.status === String(params.status))
  const { pageNum, pageSize } = readPageIndex(params)
  return {
    code: 0,
    msg: 'ok',
    result: {
      records: slicePage(rows, pageNum, pageSize),
      totalRecords: rows.length,
    },
  }
}
