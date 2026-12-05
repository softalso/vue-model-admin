// @vitest-environment jsdom
/**
 * orders 核心链路（T19）：列表筛选 → 排序 → 单删 → 勾选清理。
 *
 * 边界：MSW 只承担交互桩，按 conditions/sortTag/pageIndex 返回数据；
 * 协议一致性由 tests/integration/contract/orders.search.spec.ts 用真实 mock/routes.ts 覆盖。
 * 需要 jsdom：被测行为是页面渲染、排序事件、删除确认与勾选联动。
 */
import { mount } from '@vue/test-utils'
import { http as mswHttp, HttpResponse } from 'msw'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, expect, it, vi } from 'vitest'

const { messageError, messageSuccess, modalConfirm } = vi.hoisted(() => ({
  messageError: vi.fn(),
  messageSuccess: vi.fn(),
  modalConfirm: vi.fn(),
}))

vi.mock('@/composables/app', () => ({
  useApp: () => ({
    message: { error: messageError, success: messageSuccess, info: vi.fn() },
    notification: { error: vi.fn(), success: vi.fn() },
    modal: { confirm: modalConfirm },
  }),
}))

import { defaultConfig, resolveConfig } from '@/api/config'
import { conditionListConfig } from '@/api/presets/conditionList'
import { createTableApi } from '@/api/table'
import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import ProCrudPage from '@/c/pro-crud/ProCrudPage.vue'
import { i18n } from '@/locales'
import type { OrderRow } from '@/modules/orders/model'
import { ordersModel } from '@/modules/orders/model'
import { seedOrders } from '../../mock/seed.ts'

import { createTestHttp } from '../helpers/httpClient'
import { createAuthPinia } from '../helpers/auth'
import { setupMswServer } from '../helpers/msw'

interface SearchCondition {
  name: string
  condition: string
  value?: unknown
  valueList?: unknown[]
}

interface SearchBody {
  conditions?: SearchCondition[]
  pageIndex?: number
  pageSize?: number
  sortTag?: string
  sortDir?: 'asc' | 'desc'
}

const server = setupMswServer()
const BASE_URL = window.location.origin

/** orders 走 POST /orders/search + 条件数组方言，与生产 createModelApi 一致 */
const http = createTestHttp(BASE_URL)
const api = createTableApi<OrderRow>(
  http,
  '/orders',
  resolveConfig(defaultConfig, conditionListConfig),
  { method: 'POST', listPath: '/orders/search', placement: 'body' },
)

type SeedOrder = ReturnType<typeof seedOrders>[number]

let store: SeedOrder[]
let searchBodies: SearchBody[]
let deletedIds: number[]

/** 单值匹配：布尔按 true/false，数组任意命中，其余字符串等值 */
function matchValue(actual: unknown, candidate: unknown): boolean {
  if (typeof actual === 'boolean') return (candidate === 'true' || candidate === true) === actual
  if (Array.isArray(actual)) return actual.some((item) => String(item) === String(candidate))
  return String(actual) === String(candidate)
}

/** 条件数组求值：覆盖状态/标签/商户/金额比较 */
function matches(condition: SearchCondition, row: SeedOrder): boolean {
  const actual = (row as unknown as Record<string, unknown>)[condition.name]
  const values = (
    condition.valueList ?? (Array.isArray(condition.value) ? condition.value : [condition.value])
  )
    .filter((value) => value !== undefined && value !== null && value !== '')
    .map(String)

  switch (condition.condition) {
    case 'eq':
    case 'in':
      return values.some((value) => matchValue(actual, value))
    case 'like':
      return String(actual ?? '')
        .toLowerCase()
        .includes(String(values[0] ?? '').toLowerCase())
    case 'between':
      return (
        values.length === 2 &&
        Number(actual) >= Number(values[0]) &&
        Number(actual) <= Number(values[1])
      )
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const left = Number(actual)
      const right = Number(values[0])
      if (condition.condition === 'gt') return left > right
      if (condition.condition === 'gte') return left >= right
      if (condition.condition === 'lt') return left < right
      return left <= right
    }
    default:
      return true
  }
}

/** 服务端排序：数字优先，其余字典序 */
function sortRows(
  rows: SeedOrder[],
  sortTag?: string,
  sortDir: 'asc' | 'desc' = 'asc',
): SeedOrder[] {
  if (!sortTag) return rows
  const direction = sortDir === 'desc' ? -1 : 1
  return [...rows].sort((a, b) => {
    const left = (a as unknown as Record<string, unknown>)[sortTag]
    const right = (b as unknown as Record<string, unknown>)[sortTag]
    const leftNum = Number(left)
    const rightNum = Number(right)
    const diff =
      Number.isFinite(leftNum) && Number.isFinite(rightNum)
        ? leftNum - rightNum
        : String(left).localeCompare(String(right))
    return diff * direction
  })
}

function useOrdersHandlers() {
  server.use(
    mswHttp.post(`${BASE_URL}/orders/search`, async ({ request }) => {
      const body = (await request.json()) as SearchBody
      searchBodies.push(body)

      const conditions = body.conditions ?? []
      const filtered = store.filter((row) =>
        conditions.every((condition) => matches(condition, row)),
      )
      const sorted = sortRows(filtered, body.sortTag, body.sortDir)
      const pageIndex = Math.max(1, Number(body.pageIndex ?? 1))
      const pageSize = Math.max(1, Number(body.pageSize ?? 10))
      const start = (pageIndex - 1) * pageSize

      return HttpResponse.json({
        code: 0,
        rows: sorted.slice(start, start + pageSize),
        total: sorted.length,
      })
    }),
    mswHttp.delete(`${BASE_URL}/orders/:id`, ({ params }) => {
      const id = Number(params.id)
      deletedIds.push(id)
      store = store.filter((row) => row.id !== id)
      return HttpResponse.json({ code: 0 })
    }),
  )
}

beforeEach(() => {
  store = seedOrders()
  searchBodies = []
  deletedIds = []
  messageError.mockReset()
  messageSuccess.mockReset()
  modalConfirm.mockReset()
})

async function mountPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/orders', name: 'orders-crud-flow', component: { template: '<div />' } }],
  })
  await router.push('/orders')
  await router.isReady()

  const wrapper = mount(ModelCrudPage, {
    props: { model: ordersModel, api },
    global: { plugins: [i18n, router, createAuthPinia()] },
  })
  const tableCrud = wrapper.getComponent(ProCrudPage).vm.crud
  await waitForIdle(tableCrud)
  return { wrapper, tableCrud }
}

async function waitForIdle(tableCrud: { loading: { value: boolean } }) {
  await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 3000 })
}

it('列表筛选 → 排序 → 单删 → 勾选清理：条件数组、排序与刷新链路一致', async () => {
  useOrdersHandlers()
  const { wrapper, tableCrud } = await mountPage()

  // 1) 筛选：状态条件编译为条件数组
  await tableCrud.search({ status: 'pending' })
  await waitForIdle(tableCrud)
  expect(searchBodies[searchBodies.length - 1]?.conditions).toEqual([
    { name: 'status', condition: 'eq', value: 'pending' },
  ])
  expect(tableCrud.total.value).toBe(6)
  expect(tableCrud.dataSource.value.every((row) => String(row.status) === 'pending')).toBe(true)

  // 2) 排序：金额降序由服务端返回，页面只渲染结果
  await tableCrud.onSortChange([{ field: 'amount', order: 'desc' }])
  await waitForIdle(tableCrud)
  const sortBody = searchBodies[searchBodies.length - 1]
  expect(sortBody).toMatchObject({ sortTag: 'amount', sortDir: 'desc', pageIndex: 1 })
  const amounts = tableCrud.dataSource.value.map((row) => Number(row.amount))
  expect(amounts).toEqual([...amounts].sort((a, b) => b - a))

  // 3) 勾选后单删：确认框 → DELETE → 刷新 → 清空勾选（CQ-08）
  const target = tableCrud.dataSource.value[0]!
  const targetId = Number(target.id)
  tableCrud.selectedRowKeys.value = [targetId, Number(tableCrud.dataSource.value[1]?.id)]

  wrapper.vm.crud.confirmDelete(target)
  expect(modalConfirm).toHaveBeenCalledTimes(1)
  expect(deletedIds).toEqual([])

  await modalConfirm.mock.calls[0][0].onOk()
  await waitForIdle(tableCrud)

  expect(deletedIds).toEqual([targetId])
  expect(tableCrud.selectedRowKeys.value).toEqual([])
  expect(tableCrud.dataSource.value.some((row) => Number(row.id) === targetId)).toBe(false)
  expect(messageSuccess).toHaveBeenCalledTimes(1)
})

it('CQ-05 回归：排序参数跨页生效，先排序再分页', async () => {
  useOrdersHandlers()
  const { tableCrud } = await mountPage()

  await tableCrud.onSortChange([{ field: 'id', order: 'desc' }])
  await waitForIdle(tableCrud)
  expect(tableCrud.dataSource.value.map((row) => row.id)).toEqual([
    30, 29, 28, 27, 26, 25, 24, 23, 22, 21,
  ])

  await tableCrud.onPageChange(2)
  await waitForIdle(tableCrud)
  expect(tableCrud.dataSource.value.map((row) => row.id)).toEqual([
    20, 19, 18, 17, 16, 15, 14, 13, 12, 11,
  ])

  const lastBody = searchBodies[searchBodies.length - 1]
  expect(lastBody).toMatchObject({ sortTag: 'id', sortDir: 'desc', pageIndex: 2, pageSize: 10 })
})

it('CQ-08 回归：切换搜索条件时清空上一批勾选', async () => {
  useOrdersHandlers()
  const { tableCrud } = await mountPage()

  tableCrud.selectedRowKeys.value = [1, 2, 3]
  await tableCrud.search({ status: 'paid' })
  await waitForIdle(tableCrud)

  expect(tableCrud.selectedRowKeys.value).toEqual([])
  expect(tableCrud.dataSource.value.every((row) => String(row.status) === 'paid')).toBe(true)
})

it('条件数组支持多选状态与商户模糊匹配', async () => {
  useOrdersHandlers()
  const { tableCrud } = await mountPage()

  await tableCrud.search({ status: ['pending', 'paid'], merchant: '星巴克' })
  await waitForIdle(tableCrud)

  const lastBody = searchBodies[searchBodies.length - 1]
  expect(lastBody?.conditions).toEqual([
    { name: 'merchant', condition: 'like', value: '星巴克' },
    { name: 'status', condition: 'in', valueList: ['pending', 'paid'] },
  ])
  expect(tableCrud.dataSource.value.every((row) => String(row.merchant).includes('星巴克'))).toBe(
    true,
  )
})
