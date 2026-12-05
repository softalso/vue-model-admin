// @vitest-environment jsdom
/**
 * OrdersView 页面用例（T19）。
 *
 * 覆盖：POST /orders/search 首屏加载、formLayout 促销插槽、订单录入工作台实时联动、
 * 只读 JSON 预览。协议由 contract 用例承担，本层只断言页面输出。
 * 需要 jsdom：页面渲染、弹窗 Teleport 与表单布局。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { http as mswHttp, HttpResponse } from 'msw'
import { createMemoryHistory, createRouter } from 'vue-router'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import ProCrudPage from '@/c/pro-crud/ProCrudPage.vue'
import { i18n } from '@/locales'
import OrdersView from '@/modules/orders/OrdersView.vue'
import { seedOrders } from '../../mock/seed.ts'

import { createAuthPinia } from '../helpers/auth'
import { setupMswServer } from '../helpers/msw'

const server = setupMswServer()
const API_BASE = `${window.location.origin}/api`

/** 页面真实 ordersApi 走 POST /api/orders/search + 条件数组，这里按相同路径提供分页桩 */
function useOrdersApi() {
  server.use(
    mswHttp.post(`${API_BASE}/orders/search`, async ({ request }) => {
      const body = (await request.json()) as { pageIndex?: number; pageSize?: number }
      const pageIndex = Math.max(1, Number(body.pageIndex ?? 1))
      const pageSize = Math.max(1, Number(body.pageSize ?? 10))
      const start = (pageIndex - 1) * pageSize
      const rows = seedOrders()

      return HttpResponse.json({
        code: 0,
        rows: rows.slice(start, start + pageSize),
        total: rows.length,
      })
    }),
  )
}

beforeEach(() => {
  window.localStorage.clear()
  useOrdersApi()
})

async function mountView() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/models/orders', name: 'orders-view-t19', component: { template: '<div />' } },
    ],
  })
  await router.push('/models/orders')
  await router.isReady()

  const wrapper = mount(OrdersView, {
    global: { plugins: [i18n, router, createAuthPinia()] },
  })
  const page = wrapper.getComponent(ModelCrudPage)
  const tableCrud = wrapper.getComponent(ProCrudPage).vm.crud
  await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 3000 })
  return { wrapper, page, tableCrud }
}

describe('OrdersView 模型接线', () => {
  it('首屏通过 POST 查询加载订单列表并回填总数', async () => {
    const { wrapper, tableCrud } = await mountView()

    expect(tableCrud.total.value).toBe(30)
    expect(wrapper.findAll('tbody tr[data-row-key]')).toHaveLength(10)
    expect(wrapper.text()).toContain('D000001')
  })

  it('formLayout 促销插槽注入到新增弹窗，营销文案来自 i18n', async () => {
    const { page } = await mountView()

    page.vm.crud.openCreate()
    await flushPromises()
    await nextTick()

    const promo = i18n.global.t('orders.promoTitle') as string
    expect(promo).not.toBe('orders.promoTitle')
    expect(document.body.textContent).toContain(promo)
  })

  it('订单录入工作台随表单值实时联动，JSON 预览展示只读结构', async () => {
    const { page } = await mountView()

    page.vm.crud.openCreate()
    await flushPromises()
    await nextTick()

    expect(document.body.textContent).toContain('开始输入订单号')

    page.vm.crud.formModel.orderNo = 'D000009'
    page.vm.crud.formModel.amount = '1000'
    page.vm.crud.formModel.payAmount = '800'
    page.vm.crud.formModel.receiver = { name: '张三' }
    page.vm.crud.formModel.items = [{ sku: 'SKU-1' }]
    await nextTick()

    const text = document.body.textContent ?? ''
    expect(text).toContain('D000009')
    expect(text).toContain('¥1,000')
    expect(text).toContain('¥800')
    expect(text).toContain('¥200')
    expect(text).toContain('"name":"张三"')
    expect(text).toContain('"sku":"SKU-1"')
  })
})
