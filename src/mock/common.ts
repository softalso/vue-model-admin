/**
 * mock 层公共小工具：仅供演示用，模拟「网络延迟 + 从不同分页参数形状中取当前页」。
 * 真实项目里这部分由 axios 之类请求层 + 后端承担，这里只是替后端把活干了。
 */

/** 模拟网络延迟（真实请求由后端耗时，mock 主动等待以贴近体验） */
export function delay(ms = 300): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * 兼容多种分页参数形状的「当前页」读取：
 * - 平铺：params.pageNum / params.pageSize
 * - page 嵌套：params.page.pageIndex / params.page.pageSize
 * - page 嵌套另一套命名：params.page.number / params.page.size
 * 各 mock 的数据源都能用同一 Read 函数分辨自己关心的键。
 */
export function readPageIndex(params: Record<string, unknown>): {
  pageNum: number
  pageSize: number
} {
  const page = (params.page as Record<string, unknown> | undefined) ?? {}
  const pageNum = Number(params.pageNum ?? page.pageIndex ?? page.number ?? 1)
  const pageSize = Number(params.pageSize ?? page.pageSize ?? page.size ?? 10)
  return {
    pageNum: Number.isFinite(pageNum) && pageNum > 0 ? pageNum : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 10,
  }
}

/** 按序号截取当前页（模拟后端 SQL 的 LIMIT/OFFSET，仅存在于 mock） */
export function slicePage<T>(rows: T[], pageNum: number, pageSize: number): T[] {
  const start = (pageNum - 1) * pageSize
  return rows.slice(start, start + pageSize)
}
