/**
 * 商品搜索区「远程选项」拉取：对接 mock 的 /api/products/options/* 接口，
 * 供 ProSearch 的 SearchField.request 使用（组件挂载时拉一次）。
 *
 * mock 端点共三个，前端这里导出当前页面用到的两个，覆盖两种控件数据形状：
 * - 扁平 select：categories 品类（brands 端点同形状，mock 侧已备好）
 * - 二级树：category-tree 品类 → 品牌（{ label, value, children }），供 tree-select
 *
 * 选项 value 与业务行字段等值，选中后可直接作为查询参数命中列表精确过滤
 * （如品类 value='食品饮料' 与商品行的 category 等值）。
 * 动态搜索（输入关键词再拉取）目前不在 SearchField 契约内，见 pro-search/types.ts。
 */
import { request } from '@/api/http'
import type { SearchOption } from '@/c/pro-search/types'

async function fetchOptions(name: string): Promise<SearchOption[]> {
  // 走统一传输层：业务码非 0 会抛 ApiError 并提示，空 data 回退空数组
  const options = await request<SearchOption[] | undefined>({
    method: 'GET',
    url: `/products/options/${name}`,
  })
  return options ?? []
}

/** 品类（扁平 select，远程拉取） */
export const fetchProductCategories = (): Promise<SearchOption[]> => fetchOptions('categories')

/** 品类 → 品牌 二级树（tree-select / cascader，远程拉取） */
export const fetchProductCategoryTree = (): Promise<SearchOption[]> => fetchOptions('category-tree')
