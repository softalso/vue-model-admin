// @vitest-environment jsdom
/**
 * ProductsView 页面用例（T20）。
 *
 * 边界：挂载真实页面与真实 productsApi（指向 MSW），验证模型接线与工具栏导出占位；
 * 列表排序 / 远程选项链路由 tests/integration/products.list-flow.spec.ts 承担。
 * 需要 jsdom：页面渲染与工具栏点击。
 */
import { mount } from '@vue/test-utils'
import { http as mswHttp, HttpResponse } from 'msw'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { messageInfo } = vi.hoisted(() => ({ messageInfo: vi.fn() }))

vi.mock('@/composables/app', () => ({
  useApp: () => ({
    message: { error: vi.fn(), success: vi.fn(), info: messageInfo },
    notification: { error: vi.fn(), success: vi.fn() },
    modal: { confirm: vi.fn() },
  }),
}))

import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import ProCrudPage from '@/c/pro-crud/ProCrudPage.vue'
import { i18n } from '@/locales'
import { productsModel } from '@/modules/products/model'
import ProductsView from '@/modules/products/ProductsView.vue'
import { seedProducts } from '../../mock/seed.ts'

import { createAuthPinia } from '../helpers/auth'
import { setupMswServer } from '../helpers/msw'

const server = setupMswServer()
const API_BASE = `${window.location.origin}/api`

/** 页面真实 productsApi 的 baseURL 为 /api，这里按同一路径提供列表与选项桩 */
function useProductsApi() {
  server.use(
    mswHttp.get(`${API_BASE}/products`, ({ request }) => {
      const params = new URL(request.url).searchParams
      const pageIndex = Math.max(1, Number(params.get('pageIndex') ?? 1))
      const pageSize = Math.max(1, Number(params.get('pageSize') ?? 10))
      const start = (pageIndex - 1) * pageSize
      const rows = seedProducts()

      return HttpResponse.json({
        code: 0,
        rows: rows.slice(start, start + pageSize),
        total: rows.length,
      })
    }),
    mswHttp.get(`${API_BASE}/products/options/categories`, () =>
      HttpResponse.json({
        code: 0,
        data: ['食品饮料', '家用电器', '数码配件', '美妆个护', '图书文娱'].map((value) => ({
          label: value,
          value,
        })),
      }),
    ),
    mswHttp.get(`${API_BASE}/products/options/category-tree`, () =>
      HttpResponse.json({
        code: 0,
        data: [
          { label: '食品饮料', value: '食品饮料', children: [{ label: '果丰', value: '果丰' }] },
        ],
      }),
    ),
  )
}

beforeEach(() => {
  window.localStorage.clear()
  messageInfo.mockReset()
  useProductsApi()
})

async function mountView() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/models/products', name: 'products-view-t20', component: { template: '<div />' } },
    ],
  })
  await router.push('/models/products')
  await router.isReady()

  const wrapper = mount(ProductsView, {
    global: { plugins: [i18n, router, createAuthPinia()] },
  })
  const tableCrud = wrapper.getComponent(ProCrudPage).vm.crud
  await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 5000 })
  return { wrapper, tableCrud }
}

describe('ProductsView 模型接线', () => {
  it('首屏加载商品列表并回填总数，渲染商品名称数据行', async () => {
    const { wrapper, tableCrud } = await mountView()

    expect(tableCrud.total.value).toBe(24)
    expect(tableCrud.pageSize.value).toBe(10)
    expect(wrapper.findAll('tbody tr[data-row-key]')).toHaveLength(10)
    expect(wrapper.text()).toContain('果丰1号')
  })

  it('页面使用 products 模型：折叠列初始值来自 schema hidden', async () => {
    const { wrapper } = await mountView()
    const page = wrapper.getComponent(ModelCrudPage)
    const expected = productsModel.fields.filter((field) => field.hidden).map((field) => field.prop)

    expect(page.vm.crud.hiddenKeys.value).toEqual(expected)
  })

  it('工具栏导出按钮触发占位提示，不改变列表状态', async () => {
    const { wrapper, tableCrud } = await mountView()

    const exportLabel = i18n.global.t('modelCrud.export')
    const exportButton = wrapper
      .findAll('button')
      .find((button) => button.text().replace(/\s/g, '') === exportLabel)
    expect(exportButton).toBeDefined()

    await exportButton!.trigger('click')

    expect(messageInfo).toHaveBeenCalledTimes(1)
    expect(tableCrud.total.value).toBe(24)
  })
})
