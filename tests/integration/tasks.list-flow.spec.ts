// @vitest-environment jsdom
/**
 * tasks 核心链路（T20）：分页 → 编辑 → 刷新。
 *
 * 边界：MSW 只承担列表 / 更新回包，断言页面状态与传输参数；
 * 需要 jsdom：被测行为是页面渲染、分页切换与编辑提交。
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
import type { TaskRow } from '@/modules/tasks/model'
import { tasksModel } from '@/modules/tasks/model'
import { seedTasks } from '../../mock/seed.ts'

import { createTestHttp } from '../helpers/httpClient'
import { createAuthPinia } from '../helpers/auth'
import { setupMswServer } from '../helpers/msw'

const server = setupMswServer()
const BASE_URL = window.location.origin

const http = createTestHttp(BASE_URL)
const api = createTableApi<TaskRow>(
  http,
  '/tasks',
  resolveConfig(defaultConfig, { auth: { type: 'none' } }),
)

type SeedTask = ReturnType<typeof seedTasks>[number]

let store: SeedTask[]
let listQueries: URLSearchParams[]
let updateBodies: Array<Record<string, unknown>>

function useTasksHandlers() {
  server.use(
    mswHttp.get(`${BASE_URL}/tasks`, ({ request }) => {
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
    mswHttp.put(`${BASE_URL}/tasks/:id`, async ({ params, request }) => {
      const body = (await request.json()) as Record<string, unknown>
      updateBodies.push(body)

      const id = Number(params.id)
      store = store.map((row) => (row.id === id ? ({ ...row, ...body } as SeedTask) : row))
      return HttpResponse.json({ code: 0, data: store.find((row) => row.id === id) })
    }),
  )
}

beforeEach(() => {
  store = seedTasks()
  listQueries = []
  updateBodies = []
  messageError.mockReset()
  messageSuccess.mockReset()
  messageInfo.mockReset()
  modalConfirm.mockReset()
})

async function mountPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/tasks', name: 'tasks-list-flow', component: { template: '<div />' } }],
  })
  await router.push('/tasks')
  await router.isReady()

  const wrapper = mount(ModelCrudPage, {
    props: { model: tasksModel, api },
    global: { plugins: [i18n, router, createAuthPinia()] },
  })
  const tableCrud = wrapper.getComponent(ProCrudPage).vm.crud
  await waitForIdle(tableCrud)
  return { wrapper, tableCrud }
}

async function waitForIdle(tableCrud: { loading: { value: boolean } }) {
  await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 5000 })
}

it('分页 → 编辑 → 刷新：页码保持，修改写回当前页且请求参数一致', async () => {
  useTasksHandlers()
  const { wrapper, tableCrud } = await mountPage()

  expect(tableCrud.total.value).toBe(24)

  await tableCrud.onPageChange(2)
  await waitForIdle(tableCrud)
  expect(tableCrud.pageIndex.value).toBe(2)
  expect(tableCrud.dataSource.value.map((row) => row.id)).toEqual([
    11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  ])

  const target = tableCrud.dataSource.value[0]!
  wrapper.vm.crud.openEdit(target)
  wrapper.vm.crud.formModel.progress = 66
  await wrapper.vm.crud.submitForm()
  await waitForIdle(tableCrud)

  expect(updateBodies[0]).toMatchObject({ progress: 66 })
  expect(tableCrud.pageIndex.value).toBe(2)
  expect(tableCrud.dataSource.value[0]).toMatchObject({ id: target.id, progress: 66 })
  expect(messageSuccess).toHaveBeenCalledTimes(1)

  const lastQuery = listQueries[listQueries.length - 1]
  expect(lastQuery?.get('pageIndex')).toBe('2')
}, 15_000)

it('编辑进度 0 显式提交，不被当作空值省略（联动 T04）', async () => {
  useTasksHandlers()
  const { wrapper, tableCrud } = await mountPage()

  const target = tableCrud.dataSource.value.find((row) => Number(row.progress) !== 0)!
  wrapper.vm.crud.openEdit(target)
  wrapper.vm.crud.formModel.progress = 0
  await wrapper.vm.crud.submitForm()

  expect(updateBodies[0]).toHaveProperty('progress', 0)
  expect(store.find((row) => row.id === target.id)?.progress).toBe(0)
}, 15_000)

it('编辑回填：日期与标签保持原始线值，进度不丢失', async () => {
  useTasksHandlers()
  const { wrapper, tableCrud } = await mountPage()

  const target = tableCrud.dataSource.value.find((row) => Number(row.id) === 2)!
  wrapper.vm.crud.openEdit(target)

  expect(wrapper.vm.crud.editingId.value).toBe(2)
  expect(wrapper.vm.crud.formModel).toMatchObject({
    id: 2,
    title: target.title,
    progress: target.progress,
    startDate: target.startDate,
    dueDate: target.dueDate,
    labels: target.labels,
  })
}, 15_000)
