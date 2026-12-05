// @vitest-environment jsdom
/**
 * logs 核心链路（T21）：只读列表 → 分页 → 时间字段格式化 → 空态 / 错误态。
 *
 * 边界：logs 无写权限，页面只断言只读表现与列表数据面；错误提示由传输层统一负责。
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

import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import ProCrudPage from '@/c/pro-crud/ProCrudPage.vue'
import { i18n } from '@/locales'
import { logsModel } from '@/modules/logs/model'
import LogsView from '@/modules/logs/LogsView.vue'
import { seedLogs } from '../../mock/seed.ts'

import { createAuthPinia } from '../helpers/auth'
import { setupMswServer } from '../helpers/msw'

const server = setupMswServer()
const API_BASE = `${window.location.origin}/api`

type SeedLog = ReturnType<typeof seedLogs>[number]

let store: SeedLog[]
let listQueries: URLSearchParams[]

/** 页面真实 logsApi 的 baseURL 为 /api，这里提供默认列表桩 */
function useLogsHandlers() {
  server.use(
    mswHttp.get(`${API_BASE}/logs`, ({ request }) => {
      const params = new URL(request.url).searchParams
      listQueries.push(params)

      const pageIndex = Math.max(1, Number(params.get('pageIndex') ?? 1))
      const pageSize = Math.max(1, Number(params.get('pageSize') ?? 10))
      const start = (pageIndex - 1) * pageSize

      return HttpResponse.json({
        code: 0,
        rows: store.slice(start, start + pageSize),
        total: store.length,
      })
    }),
  )
}

beforeEach(() => {
  store = seedLogs()
  listQueries = []
  window.localStorage.clear()
  messageError.mockReset()
  messageSuccess.mockReset()
  messageInfo.mockReset()
  modalConfirm.mockReset()
})

async function mountView() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/logs', name: 'logs-list-flow', component: { template: '<div />' } }],
  })
  await router.push('/logs')
  await router.isReady()

  const wrapper = mount(LogsView, {
    global: { plugins: [i18n, router, createAuthPinia()] },
  })
  const tableCrud = wrapper.getComponent(ProCrudPage).vm.crud
  await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 5000 })
  return { wrapper, tableCrud }
}

it('只读首屏：加载日志列表，但不开放勾选列、操作列与写按钮', async () => {
  useLogsHandlers()
  const { wrapper, tableCrud } = await mountView()

  expect(tableCrud.total.value).toBe(40)
  expect(wrapper.findAll('tbody tr[data-row-key]')).toHaveLength(10)

  const page = wrapper.getComponent(ModelCrudPage)
  expect(page.vm.crud.selectable.value).toBe(false)
  expect(page.vm.crud.canCreate.value).toBe(false)
  expect(page.vm.crud.canEdit.value).toBe(false)
  expect(page.vm.crud.canDelete.value).toBe(false)
  expect(page.vm.crud.canBatchDelete.value).toBe(false)

  expect(page.vm.crud.hasRowActions.value).toBe(false)
  const columnKeys = (page.vm.crud.columns.value as Array<Record<string, unknown>>).map(
    (column) => column.key,
  )
  // 只读模型不追加操作列 / 拖拽列，列集合与 schema 字段一一对应
  expect(columnKeys).toEqual(logsModel.fields.map((field) => field.prop))
  expect(wrapper.find('thead input[type="checkbox"]').exists()).toBe(false)
}, 15_000)

it('分页：第 2 页取第 11-20 条，请求参数保持 pageIndex / pageSize', async () => {
  useLogsHandlers()
  const { tableCrud } = await mountView()

  await tableCrud.onPageChange(2)
  await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 5000 })

  expect(tableCrud.dataSource.value.map((row) => row.id)).toEqual([
    11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  ])
  const query = listQueries[listQueries.length - 1]
  expect(query?.get('pageIndex')).toBe('2')
  expect(query?.get('pageSize')).toBe('10')
}, 15_000)

it('发生时间按 YYYY-MM-DD HH:mm:ss 原样渲染，不丢时分秒', async () => {
  useLogsHandlers()
  const { wrapper } = await mountView()

  const firstRow = wrapper.findAll('tbody tr[data-row-key]')[0]!
  const cells = firstRow.findAll('td').map((cell) => cell.text())
  const occurredAt = store[0]!.occurredAt

  expect(occurredAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
  expect(cells).toContain(occurredAt)
}, 15_000)

it('空态：接口返回空页时展示零条数据，不触发错误提示', async () => {
  server.use(
    mswHttp.get(`${API_BASE}/logs`, () => HttpResponse.json({ code: 0, rows: [], total: 0 })),
  )
  const { wrapper, tableCrud } = await mountView()

  expect(tableCrud.total.value).toBe(0)
  expect(tableCrud.dataSource.value).toEqual([])
  expect(wrapper.findAll('tbody tr[data-row-key]')).toHaveLength(0)
  expect(messageError).not.toHaveBeenCalled()
}, 15_000)

it('错误态：列表请求失败时提示一次并复位加载态，不残留脏数据', async () => {
  server.use(
    mswHttp.get(`${API_BASE}/logs`, () =>
      HttpResponse.json({ code: 500, message: '日志服务不可用' }, { status: 500 }),
    ),
  )
  const { tableCrud } = await mountView()

  expect(messageError).toHaveBeenCalledTimes(1)
  expect(messageError).toHaveBeenCalledWith('日志服务不可用')
  expect(tableCrud.loading.value).toBe(false)
  expect(tableCrud.dataSource.value).toEqual([])
  expect(tableCrud.total.value).toBe(0)
}, 15_000)
