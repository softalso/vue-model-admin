// @vitest-environment jsdom
/**
 * products 核心链路（T20）：远程品类选项 → 状态筛选 → 售价排序 → 跨页保持。
 *
 * 边界：MSW 只承担交互桩，按查询参数返回数据；远程选项接口与搜索区统一源联动是
 * 本模块特有的交互面。协议一致性由真实 mock/routes.ts 在契约层覆盖。
 * 需要 jsdom：被测行为是页面渲染、搜索区选项加载与排序事件。
 */
import { mount } from '@vue/test-utils'
import { Select } from 'antdv-next'
import { http as mswHttp, HttpResponse } from 'msw'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, expect, it, vi } from 'vitest'

const { messageError, messageSuccess, messageInfo, modalConfirm } = vi.hoisted(() => ({
  messageError: vi.fn(),
  messageSuccess: vi.fn(),
  messageInfo: vi.fn(),
  modalConfirm: vi.fn(),
}))

vi.mock('@/composables/app', () => ({
  useApp: () => ({
    message: { error: messageError, success: messageSuccess, info: messageInfo },
    notification: { error: vi.fn(), success: vi.fn() },
    modal: { confirm: modalConfirm },
  }),
}))

import { defaultConfig, resolveConfig } from '@/api/config'
import { createTableApi } from '@/api/table'
import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import ProCrudPage from '@/c/pro-crud/ProCrudPage.vue'
import { i18n } from '@/locales'
import { optionStore } from '@/models/options'
import type { ProductRow } from '@/modules/products/model'
import { productsModel } from '@/modules/products/model'
import { seedProducts } from '../../mock/seed.ts'

import { createTestHttp } from '../helpers/httpClient'
import { createAuthPinia } from '../helpers/auth'
import { setupMswServer } from '../helpers/msw'

const server = setupMswServer()
const BASE_URL = window.location.origin

/** products 走 GET + 扁平参数，与生产 createModelApi 默认配置一致 */
const http = createTestHttp(BASE_URL)
const api = createTableApi<ProductRow>(
  http,
  '/products',
  resolveConfig(defaultConfig, { auth: { type: 'none' } }),
)

const CATEGORIES = ['食品饮料', '家用电器', '数码配件', '美妆个护', '图书文娱']
/** 远程标签刻意与静态选项不同，用于证明搜索区读的是统一源而不是 schema 静态兜底 */
const remoteCategories = CATEGORIES.map((value) => ({ label: `远程-${value}`, value }))

type SeedProduct = ReturnType<typeof seedProducts>[number]

let store: SeedProduct[]
let listQueries: URLSearchParams[]

function useProductsHandlers() {
  server.use(
    // 远程选项统一源：只覆盖页面用到的两个端点（全局 httpClient 的 baseURL 为 /api）
    mswHttp.get(`${BASE_URL}/api/products/options/categories`, () =>
      HttpResponse.json({ code: 0, message: 'ok', data: remoteCategories }),
    ),
    mswHttp.get(`${BASE_URL}/api/products/options/category-tree`, () =>
      HttpResponse.json({
        code: 0,
        message: 'ok',
        data: [
          {
            label: '食品饮料',
            value: '食品饮料',
            children: [{ label: '果丰', value: '果丰' }],
          },
        ],
      }),
    ),
    mswHttp.get(`${BASE_URL}/products`, ({ request }) => {
      const params = new URL(request.url).searchParams
      listQueries.push(params)

      const category = params.get('category')
      const status = params.get('status')
      const filtered = store.filter(
        (row) =>
          (!category || String(row.category) === category) &&
          (!status || String(row.status) === status),
      )
      const sorted = sortBy(filtered, params.get('sortTag'), params.get('sortDir'))
      const pageIndex = Math.max(1, Number(params.get('pageIndex') ?? 1))
      const pageSize = Math.max(1, Number(params.get('pageSize') ?? 10))
      const start = (pageIndex - 1) * pageSize

      return HttpResponse.json({
        code: 0,
        rows: sorted.slice(start, start + pageSize),
        total: sorted.length,
      })
    }),
  )
}

/** 服务端排序：数字优先，其余字典序 */
function sortBy(rows: SeedProduct[], sortTag: string | null, sortDir: string | null) {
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

beforeEach(() => {
  store = seedProducts()
  listQueries = []
  optionStore.clear()
  messageError.mockReset()
  messageSuccess.mockReset()
  messageInfo.mockReset()
  modalConfirm.mockReset()
})

async function mountPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/products', name: 'products-list-flow', component: { template: '<div />' } }],
  })
  await router.push('/products')
  await router.isReady()

  const wrapper = mount(ModelCrudPage, {
    props: { model: productsModel, api },
    global: { plugins: [i18n, router, createAuthPinia()] },
  })
  const tableCrud = wrapper.getComponent(ProCrudPage).vm.crud
  await waitForIdle(tableCrud)
  return { wrapper, tableCrud }
}

async function waitForIdle(tableCrud: { loading: { value: boolean } }) {
  await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 5000 })
}

it('CQ-06 回归：品类远程选项进入搜索区，覆盖 schema 静态 options', async () => {
  useProductsHandlers()
  const { wrapper } = await mountPage()

  // 搜索区 ProSearch 持有自己的选项表，加载完成后控件 props.options 应来自远程结果
  const hasRemoteOptions = () =>
    wrapper.findAllComponents(Select).some((component) => {
      const options = component.props('options') as
        Array<{ label?: string; value?: string }> | undefined
      return (
        Array.isArray(options) &&
        options.length === remoteCategories.length &&
        options[0]?.label === '远程-食品饮料'
      )
    })

  await vi.waitFor(() => expect(hasRemoteOptions()).toBe(true), { timeout: 5000 })
}, 15_000)

it('分类筛选 → 售价排序 → 跨页保持：排序由服务端返回且先排序再分页', async () => {
  useProductsHandlers()
  const { tableCrud } = await mountPage()

  // 1) 品类筛选：扁平参数 category=食品饮料
  await tableCrud.search({ category: '食品饮料' })
  await waitForIdle(tableCrud)
  expect(listQueries[listQueries.length - 1]?.get('category')).toBe('食品饮料')
  expect(tableCrud.dataSource.value.every((row) => String(row.category) === '食品饮料')).toBe(true)

  // 2) 售价降序：sortTag/sortDir 下发，页码回到 1
  await tableCrud.onSortChange([{ field: 'price', order: 'desc' }])
  await waitForIdle(tableCrud)
  const sortQuery = listQueries[listQueries.length - 1]
  expect(sortQuery?.get('sortTag')).toBe('price')
  expect(sortQuery?.get('sortDir')).toBe('desc')
  expect(sortQuery?.get('pageIndex')).toBe('1')

  const firstPage = tableCrud.dataSource.value.map((row) => Number(row.price))
  expect(firstPage).toEqual([...firstPage].sort((a, b) => b - a))

  // 3) 翻到第 2 页仍带排序参数，且第 2 页价格不超过第 1 页最小值
  await tableCrud.onPageChange(2)
  await waitForIdle(tableCrud)
  const secondQuery = listQueries[listQueries.length - 1]
  expect(secondQuery?.get('sortTag')).toBe('price')
  expect(secondQuery?.get('pageIndex')).toBe('2')

  const secondPage = tableCrud.dataSource.value.map((row) => Number(row.price))
  expect(Math.max(...secondPage)).toBeLessThanOrEqual(Math.min(...firstPage))
}, 15_000)

it('状态筛选与分页并行：筛选条件在翻页后保持', async () => {
  useProductsHandlers()
  const { tableCrud } = await mountPage()

  await tableCrud.search({ status: 'on' })
  await waitForIdle(tableCrud)
  expect(tableCrud.dataSource.value.every((row) => String(row.status) === 'on')).toBe(true)

  await tableCrud.onPageSizeChange(10)
  await waitForIdle(tableCrud)
  const params = listQueries[listQueries.length - 1]
  expect(params?.get('status')).toBe('on')
  expect(params?.get('pageIndex')).toBe('1')
  expect(params?.get('pageSize')).toBe('10')
}, 15_000)
