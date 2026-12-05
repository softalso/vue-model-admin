// @vitest-environment jsdom
/**
 * contacts 核心链路（T21）：列表筛选 → 编辑回填 → 提交刷新。
 *
 * 边界：MSW 只承担列表 / 更新回包；权限与拖拽排序由模型声明驱动，断言页面状态。
 * 需要 jsdom：被测行为是页面渲染、表单回填与提交。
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
import ContactsView from '@/modules/contacts/ContactsView.vue'
import { seedContacts } from '../../mock/seed.ts'

import { createAuthPinia } from '../helpers/auth'
import { setupMswServer } from '../helpers/msw'

const server = setupMswServer()
const API_BASE = `${window.location.origin}/api`

type SeedContact = ReturnType<typeof seedContacts>[number]

let store: SeedContact[]
let listQueries: URLSearchParams[]
let updateBodies: Array<Record<string, unknown>>

/** 页面真实 contactsApi 的 baseURL 为 /api，这里按同一路径提供列表 / 更新桩 */
function useContactsHandlers() {
  server.use(
    mswHttp.get(`${API_BASE}/contacts`, ({ request }) => {
      const params = new URL(request.url).searchParams
      listQueries.push(params)

      const region = params.get('region')
      const level = params.get('level')
      const filtered = store.filter(
        (row) =>
          (!region || String(row.region) === region) && (!level || String(row.level) === level),
      )
      const pageIndex = Math.max(1, Number(params.get('pageIndex') ?? 1))
      const pageSize = Math.max(1, Number(params.get('pageSize') ?? 10))
      const start = (pageIndex - 1) * pageSize

      return HttpResponse.json({
        code: 0,
        rows: filtered.slice(start, start + pageSize),
        total: filtered.length,
      })
    }),
    mswHttp.put(`${API_BASE}/contacts/:id`, async ({ params, request }) => {
      const body = (await request.json()) as Record<string, unknown>
      updateBodies.push(body)

      const id = Number(params.id)
      store = store.map((row) => (row.id === id ? ({ ...row, ...body } as SeedContact) : row))
      return HttpResponse.json({ code: 0, data: store.find((row) => row.id === id) })
    }),
  )
}

beforeEach(() => {
  store = seedContacts()
  listQueries = []
  updateBodies = []
  window.localStorage.clear()
  messageError.mockReset()
  messageSuccess.mockReset()
  messageInfo.mockReset()
  modalConfirm.mockReset()
})

async function mountView() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/contacts', name: 'contacts-list-flow', component: { template: '<div />' } }],
  })
  await router.push('/contacts')
  await router.isReady()

  const wrapper = mount(ContactsView, {
    global: { plugins: [i18n, router, createAuthPinia()] },
  })
  const tableCrud = wrapper.getComponent(ProCrudPage).vm.crud
  await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 5000 })
  return { wrapper, tableCrud }
}

it('首屏加载客户列表，批删权限开启勾选列，手柄排序列存在', async () => {
  useContactsHandlers()
  const { wrapper, tableCrud } = await mountView()

  expect(tableCrud.total.value).toBe(22)
  expect(wrapper.findAll('tbody tr[data-row-key]')).toHaveLength(10)

  const page = wrapper.getComponent(ModelCrudPage)
  expect(page.vm.crud.selectable.value).toBe(true)
  expect(page.vm.crud.sortableMode.value).toBe('handle')
  const columnKeys = (page.vm.crud.columns.value as Array<Record<string, unknown>>).map(
    (column) => column.key,
  )
  expect(columnKeys[0]).toBe('dragsort')
  expect(columnKeys).toContain('action')
}, 15_000)

it('区域与客户等级筛选：精确条件下发且结果全部命中', async () => {
  useContactsHandlers()
  const { tableCrud } = await mountView()

  await tableCrud.search({ region: '华东', level: 'core' })
  await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 5000 })

  const query = listQueries[listQueries.length - 1]
  expect(query?.get('region')).toBe('华东')
  expect(query?.get('level')).toBe('core')
  expect(
    tableCrud.dataSource.value.every(
      (row) => String(row.region) === '华东' && String(row.level) === 'core',
    ),
  ).toBe(true)
}, 15_000)

it('编辑回填保持跟进时间与备注原始线值，提交后写回当前页', async () => {
  useContactsHandlers()
  const { wrapper, tableCrud } = await mountView()

  const target = tableCrud.dataSource.value.find((row) => Number(row.id) === 2)!
  const page = wrapper.getComponent(ModelCrudPage)
  page.vm.crud.openEdit(target)

  expect(page.vm.crud.editingId.value).toBe(2)
  expect(page.vm.crud.formModel).toMatchObject({
    id: 2,
    name: target.name,
    gender: target.gender,
    status: target.status,
    hasCooperation: target.hasCooperation,
    visitCount: target.visitCount,
    lastContactAt: target.lastContactAt,
    note: target.note,
  })

  page.vm.crud.formModel.note = '本季度重点跟进'
  page.vm.crud.formModel.level = 'core'
  await page.vm.crud.submitForm()
  await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 5000 })

  expect(updateBodies[0]).toMatchObject({ note: '本季度重点跟进', level: 'core' })
  expect(tableCrud.dataSource.value.find((row) => Number(row.id) === 2)).toMatchObject({
    note: '本季度重点跟进',
    level: 'core',
  })
  expect(messageSuccess).toHaveBeenCalledTimes(1)
}, 15_000)
