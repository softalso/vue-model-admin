// @vitest-environment jsdom
/**
 * invoices 核心链路（T20）：状态筛选 → 分页保持 → 只读权限门槛。
 *
 * 批量删除的协议链路见 tests/integration/invoices.batch-flow.spec.ts（真实 mock 路由）；
 * 本文件只断言页面的筛选 / 分页与权限表现，不重复协议层。
 * 需要 jsdom：被测行为是页面渲染与表格状态。
 */
import { mount } from '@vue/test-utils'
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
import type { InvoiceRow } from '@/modules/invoices/model'
import { invoicesModel } from '@/modules/invoices/model'
import { seedInvoices } from '../../mock/seed.ts'

import { createTestHttp } from '../helpers/httpClient'
import { createAuthPinia } from '../helpers/auth'
import { setupMswServer } from '../helpers/msw'

const server = setupMswServer()
const BASE_URL = window.location.origin

const http = createTestHttp(BASE_URL)
const api = createTableApi<InvoiceRow>(
  http,
  '/invoices',
  resolveConfig(defaultConfig, { auth: { type: 'none' } }),
)

type SeedInvoice = ReturnType<typeof seedInvoices>[number]

let store: SeedInvoice[]
let listQueries: URLSearchParams[]

function useInvoicesHandlers() {
  server.use(
    mswHttp.get(`${BASE_URL}/invoices`, ({ request }) => {
      const params = new URL(request.url).searchParams
      listQueries.push(params)

      const statuses = params.getAll('status')
      const filtered = statuses.length
        ? store.filter((row) => statuses.includes(String(row.status)))
        : store
      const pageIndex = Math.max(1, Number(params.get('pageIndex') ?? 1))
      const pageSize = Math.max(1, Number(params.get('pageSize') ?? 10))
      const start = (pageIndex - 1) * pageSize

      return HttpResponse.json({
        code: 0,
        rows: filtered.slice(start, start + pageSize),
        total: filtered.length,
      })
    }),
  )
}

beforeEach(() => {
  store = seedInvoices()
  listQueries = []
  messageError.mockReset()
  messageSuccess.mockReset()
  messageInfo.mockReset()
  modalConfirm.mockReset()
})

async function mountPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/invoices', name: 'invoices-list-flow', component: { template: '<div />' } }],
  })
  await router.push('/invoices')
  await router.isReady()

  const wrapper = mount(ModelCrudPage, {
    props: { model: invoicesModel, api },
    global: { plugins: [i18n, router, createAuthPinia()] },
  })
  const tableCrud = wrapper.getComponent(ProCrudPage).vm.crud
  await waitForIdle(tableCrud)
  return { wrapper, tableCrud }
}

async function waitForIdle(tableCrud: { loading: { value: boolean } }) {
  await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 5000 })
}

it('状态筛选 → 分页：单选与多选条件都能命中并保持', async () => {
  useInvoicesHandlers()
  const { tableCrud } = await mountPage()

  await tableCrud.search({ status: 'approved' })
  await waitForIdle(tableCrud)
  expect(listQueries[listQueries.length - 1]?.getAll('status')).toEqual(['approved'])
  expect(tableCrud.dataSource.value.every((row) => String(row.status) === 'approved')).toBe(true)

  await tableCrud.onPageSizeChange(10)
  await waitForIdle(tableCrud)
  await tableCrud.onPageChange(2)
  await waitForIdle(tableCrud)

  const query = listQueries[listQueries.length - 1]
  expect(query?.getAll('status')).toEqual(['approved'])
  expect(query?.get('pageIndex')).toBe('2')
  expect(query?.get('pageSize')).toBe('10')
}, 15_000)

it('多选审核状态编译为重复参数，数据取并集', async () => {
  useInvoicesHandlers()
  const { tableCrud } = await mountPage()

  await tableCrud.search({ status: ['pending', 'void'] })
  await waitForIdle(tableCrud)

  const query = listQueries[listQueries.length - 1]
  expect(query?.getAll('status')).toEqual(['pending', 'void'])
  expect(
    tableCrud.dataSource.value.every((row) => ['pending', 'void'].includes(String(row.status))),
  ).toBe(true)
}, 15_000)

it('只读权限门槛：未声明批删时不开勾选列与批量操作', async () => {
  useInvoicesHandlers()
  const { wrapper } = await mountPage()

  expect(wrapper.vm.crud.canBatchDelete.value).toBe(false)
  expect(wrapper.vm.crud.selectable.value).toBe(false)
  expect(wrapper.vm.crud.canEdit.value).toBe(false)
  expect(wrapper.vm.crud.canDelete.value).toBe(false)
}, 15_000)
