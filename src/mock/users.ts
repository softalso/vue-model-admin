/**
 * mock 数据源 1：用户列表 —— 默认契约形后端。
 * 出参：page 内嵌 { pageIndex, pageSize }；回包：{ data, limit }。
 */
import { delay, readPageIndex, slicePage } from './common'

export interface UserRow {
  id: number
  name: string
  dept: string
  status: 'active' | 'inactive'
  createdAt: string
}

export interface UsersResponse {
  data: UserRow[]
  limit: number
}

const DEPTS = ['研发部', '产品部', '市场部', '财务部', '行政部'] as const
const NAMES = [
  '张伟',
  '王芳',
  '李娜',
  '刘洋',
  '陈静',
  '杨帆',
  '赵磊',
  '黄敏',
  '周涛',
  '吴茜',
  '徐鹏',
  '孙丽',
  '马超',
  '朱琳',
  '胡军',
  '郭雪',
  '何平',
  '高翔',
  '林燕',
  '罗勇',
  '郑爽',
  '梁蕾',
  '谢伟',
  '宋琳',
] as const

const ALL_ROWS: UserRow[] = Array.from({ length: 26 }, (_, i) => ({
  id: i + 1,
  name: NAMES[i % NAMES.length],
  dept: DEPTS[i % DEPTS.length],
  status: i % 3 === 0 ? 'active' : 'inactive',
  createdAt: `2025-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
}))

/** 对接该后端的请求函数（真实项目即 axios 调用，这里返回 mock 数据） */
export async function queryUsers(params: Record<string, unknown>): Promise<UsersResponse> {
  await delay()
  let rows = ALL_ROWS
  if (params.name) rows = rows.filter((r) => r.name.includes(String(params.name)))
  if (params.status) rows = rows.filter((r) => r.status === String(params.status))
  const { pageNum, pageSize } = readPageIndex(params)
  return {
    data: slicePage(rows, pageNum, pageSize),
    limit: rows.length,
  }
}
