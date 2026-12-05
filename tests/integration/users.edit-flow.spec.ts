// @vitest-environment jsdom
/**
 * users 核心链路（T19）：列表筛选 → 分页 → 编辑 → 刷新。
 *
 * 边界：只用 MSW 构造列表/更新回包，断言页面状态与传输参数；
 * 协议正确性由 tests/integration/contract/users.* 用真实 mock/routes.ts 覆盖。
 * 需要 jsdom：被测行为是页面渲染、表单提交与表格刷新。
 */
import { flushPromises, mount } from '@vue/test-utils'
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
import { createTableApi } from '@/api/table'
import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import ProCrudPage from '@/c/pro-crud/ProCrudPage.vue'
import { i18n } from '@/locales'
import type { UserRow } from '@/modules/users/model'
import { usersModel } from '@/modules/users/model'
import { seedUsers } from '../../mock/seed.ts'

import { createTestHttp } from '../helpers/httpClient'
import { createAuthPinia } from '../helpers/auth'
import { setupMswServer } from '../helpers/msw'

const server = setupMswServer()
const BASE_URL = window.location.origin

/** 与前端同一条 createHttp 调用链，鉴权关闭 */
const http = createTestHttp(BASE_URL)
const api = createTableApi<UserRow>(
  http,
  '/users',
  resolveConfig(defaultConfig, { auth: { type: 'none' } }),
)

type SeedUser = ReturnType<typeof seedUsers>[number]

let store: SeedUser[]
let listQueries: URLSearchParams[]
let updateBodies: Array<Record<string, unknown>>

/** 按 username like + pageIndex/pageSize 返回列表，并记录请求参数 */
function useUsersHandlers(options: { failUpdate?: boolean } = {}) {
  server.use(
    mswHttp.get(`${BASE_URL}/users`, ({ request }) => {
      const params = new URL(request.url).searchParams
      listQueries.push(params)

      const username = params.get('username')
      const filtered = username
        ? store.filter((row) => String(row.username).includes(username))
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
    mswHttp.put(`${BASE_URL}/users/:id`, async ({ params, request }) => {
      const body = (await request.json()) as Record<string, unknown>
      updateBodies.push(body)
      if (options.failUpdate) {
        return HttpResponse.json({ code: 500, message: 'boom' }, { status: 500 })
      }

      const id = Number(params.id)
      store = store.map((row) => (row.id === id ? ({ ...row, ...body } as SeedUser) : row))
      return HttpResponse.json({ code: 0, data: store.find((row) => row.id === id) })
    }),
  )
}

beforeEach(() => {
  store = seedUsers()
  listQueries = []
  updateBodies = []
  messageError.mockReset()
  messageSuccess.mockReset()
  modalConfirm.mockReset()
})

/** 挂载整页并等待首屏请求结束 */
async function mountPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/users', name: 'users-edit-flow', component: { template: '<div />' } }],
  })
  await router.push('/users')
  await router.isReady()

  const wrapper = mount(ModelCrudPage, {
    props: { model: usersModel, api },
    global: { plugins: [i18n, router, createAuthPinia()] },
  })
  const tableCrud = wrapper.getComponent(ProCrudPage).vm.crud
  await waitForIdle(tableCrud)
  return { wrapper, tableCrud }
}

async function waitForIdle(tableCrud: { loading: { value: boolean } }) {
  await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 5000 })
}

// 链路用例需串联挂载、筛选、分页、提交与刷新，超过集成层 2s 目标；
// CI 并行 + 覆盖率插桩下会更慢，显式放宽到 15s，避免默认 5s 误报。
it('列表筛选 → 分页 → 编辑 → 刷新：筛选条件与页码保持，新值回到当前页', async () => {
  useUsersHandlers()
  const { wrapper, tableCrud } = await mountPage()

  await tableCrud.search({ username: 'user_' })
  expect(tableCrud.total.value).toBe(26)
  expect(tableCrud.pageIndex.value).toBe(1)

  await tableCrud.onPageChange(2)
  expect(tableCrud.pageIndex.value).toBe(2)
  expect(tableCrud.dataSource.value.map((row) => row.id)).toEqual([
    11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  ])

  const target = tableCrud.dataSource.value[0]
  wrapper.vm.crud.openEdit(target)
  expect(wrapper.vm.crud.formOpen.value).toBe(true)
  expect(wrapper.vm.crud.formModel.name).toBe(target.name)

  wrapper.vm.crud.formModel.name = '链路更新'
  await wrapper.vm.crud.submitForm()

  expect(updateBodies[0]).toMatchObject({ name: '链路更新' })
  expect(tableCrud.pageIndex.value).toBe(2)
  expect(tableCrud.dataSource.value[0]).toMatchObject({ id: target.id, name: '链路更新' })
  expect(messageSuccess).toHaveBeenCalledTimes(1)

  const lastQuery = listQueries[listQueries.length - 1]
  expect(lastQuery?.get('username')).toBe('user_')
  expect(lastQuery?.get('pageIndex')).toBe('2')
  expect(lastQuery?.get('pageSize')).toBe('10')
}, 15_000)

it('CQ-02 回归：编辑清空备注后显式提交空字符串并回读为空', async () => {
  store = store.map((row) => (row.id === 1 ? { ...row, remark: '待清空备注' } : row))
  useUsersHandlers()
  const { wrapper, tableCrud } = await mountPage()

  const target = tableCrud.dataSource.value.find((row) => Number(row.id) === 1)
  wrapper.vm.crud.openEdit(target!)
  wrapper.vm.crud.formModel.remark = '   '
  await wrapper.vm.crud.submitForm()
  await waitForIdle(tableCrud)

  expect(updateBodies[0]).toHaveProperty('remark', '')
  expect(store.find((row) => row.id === 1)?.remark).toBe('')
  expect(tableCrud.dataSource.value.find((row) => row.id === 1)?.remark).toBe('')
})

it('编辑提交失败：错误提示一次、表单保持打开、提交态复位', async () => {
  useUsersHandlers({ failUpdate: true })
  const { wrapper, tableCrud } = await mountPage()

  wrapper.vm.crud.openEdit(tableCrud.dataSource.value[0]!)
  wrapper.vm.crud.formModel.name = '失败分支'

  await expect(wrapper.vm.crud.submitForm()).rejects.toMatchObject({ kind: 'http', status: 500 })
  await flushPromises()

  expect(messageError).toHaveBeenCalledTimes(1)
  expect(wrapper.vm.crud.formOpen.value).toBe(true)
  expect(wrapper.vm.crud.formSubmitting.value).toBe(false)
  expect(tableCrud.dataSource.value[0]).toMatchObject({ id: 1, name: store[0]?.name })
})

it('编辑回填：日期与数字字段按线值进入表单，不丢失原始值', async () => {
  useUsersHandlers()
  const { wrapper, tableCrud } = await mountPage()

  const target = tableCrud.dataSource.value.find((row) => Number(row.id) === 2)!
  wrapper.vm.crud.openEdit(target)

  expect(wrapper.vm.crud.editingId.value).toBe(2)
  expect(wrapper.vm.crud.formModel).toMatchObject({
    id: 2,
    username: target.username,
    name: target.name,
    birthDate: target.birthDate,
    balance: target.balance,
    score: target.score,
  })
})
