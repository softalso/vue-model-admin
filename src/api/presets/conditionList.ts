/**
 * 示例查询方言：过滤条件以「条件数组」形式下发。
 *
 * 结构仅作示范，接入真实后端时按契约调整下面的 map 即可（core 无需改动）：
 *   { conditions: [{ name, condition, value | valueList }] }
 *
 * 说明：
 * - 这里只定制「条件结构」，分页 / 排序 / keyword 仍由默认编译产出，
 *   与 conditions 平铺在同一个请求体里；
 * - 必须配合 POST + 显式 listPath 使用（查询与新增分属不同 URL），例如：
 *     createModelApi<Row>(
 *       '/orders',
 *       { method: 'POST', listPath: '/orders/search', placement: 'body' },
 *       conditionListConfig,
 *     )
 * - 不要通过 VITE_API_PRESET 全局启用：该 preset 只改变参数结构，不改变请求方法与路径，
 *   全局启用会让仍走 GET 的模块把条件数组编码进 URL。
 */
import type { ApiConfigOverride, QueryConfig } from '../core/types'

export const conditionListFilters: QueryConfig['filters'] = (filters) => ({
  conditions: filters.map((filter) => {
    switch (filter.op) {
      case 'in':
        return { name: filter.field, condition: 'in', valueList: filter.value }
      case 'between':
        return { name: filter.field, condition: 'between', value: filter.value }
      case 'like':
        return { name: filter.field, condition: 'like', value: filter.value }
      case 'eq':
      case 'ne':
      case 'gt':
      case 'gte':
      case 'lt':
      case 'lte':
        return { name: filter.field, condition: filter.op, value: filter.value }
    }
  }),
})

export const conditionListConfig: ApiConfigOverride = {
  query: { filters: conditionListFilters },
  body: { type: 'json', empty: 'omit' },
}

/*
 * ===== 自定义整体结构（query.compile 总逃生口）示例 =====
 *
 * 与上面的 filters 钩子不同：compile 接管「整个请求体」，以下四样必须自己处理，
 * 漏一个就废一个功能：
 *   keyword → 全文搜索；filters → 筛选条件；page → 分页；sort → 列排序。
 *
 * 使用方式：取消注释后，把 createModelApi 的第三个参数换成 customCompileConfig，
 * 第二个参数保持 { method: 'POST', listPath: '/orders/search', placement: 'body' }，
 * 并按真实后端契约调整 body 结构。
 *
 * export const customCompileConfig: ApiConfigOverride = {
 *   query: {
 *     compile: (query) => ({
 *       params: {},
 *       body: {
 *         keyword: query.keyword ?? '',
 *         query: {
 *           logic: 'and',
 *           conditions: (query.filters ?? []).map((filter) => {
 *             switch (filter.op) {
 *               case 'in':
 *                 return { field: filter.field, op: 'in', values: filter.value }
 *               case 'between':
 *                 return {
 *                   field: filter.field,
 *                   op: 'between',
 *                   from: filter.value[0],
 *                   to: filter.value[1],
 *                 }
 *               case 'like':
 *               case 'eq':
 *               case 'ne':
 *               case 'gt':
 *               case 'gte':
 *               case 'lt':
 *               case 'lte':
 *                 return { field: filter.field, op: filter.op, value: filter.value }
 *             }
 *           }),
 *         },
 *         page: { page: query.page?.index ?? 1, size: query.page?.size ?? 20 },
 *         sort: (query.sort ?? []).map((item) => ({ field: item.field, order: item.order })),
 *       },
 *     }),
 *   },
 *   body: { type: 'json', empty: 'omit' },
 * }
 */
