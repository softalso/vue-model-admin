// @vitest-environment jsdom
/**
 * users 列表链路交互用例（T13）。
 *
 * 边界：本层只用 MSW 构造 UI 交互状态（loading / 错误提示 / 空态 / 竞态 / 删除确认），
 * 不承担协议正确性；handler 里的 rows/total 只是为交互准备的桩数据，
 * 协议一致性由 tests/integration/contract 用真实 mock/routes.ts 验证（§2.4）。
 *
 * 链路：ModelCrudPage → ProCrudPage(useCrudTable) → createTableApi → core/http
 *       → axios → MSW → 表格渲染 / 分页 / 勾选。
 * 需要 jsdom：被测行为是页面渲染与用户交互。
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

// 只替换提示/确认框边界，保留页面、表格、请求链路与 MSW 真实协作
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

/**
 * 与 jsdom 页面同源：跨域 + 自定义请求头会触发 jsdom 的 CORS 预检（OPTIONS），
 * 而 MSW 只声明了业务请求 handler，预检失败会让业务请求根本发不出去。
 * 同源地址既贴合浏览器真实加载场景，也避免为测试额外伪造 CORS 响应头。
 */
const BASE_URL = window.location.origin

/** 与前端同一条 createHttp 调用链，鉴权关闭（jsdom 无 token，避免受残留影响） */
const http = createTestHttp(BASE_URL)
const api = createTableApi<UserRow>(
  http,
  '/users',
  resolveConfig(defaultConfig, { auth: { type: 'none' } }),
)

/** 等待异步请求与 DOM 更新的一次性控制句柄 */
function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

/** 挂载整页（ModelCrudPage 内含 ProCrudPage + ProTable + ProSearch） */
async function mountPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/users', name: 'users-list', component: { template: '<div />' } }],
  })
  await router.push('/users')
  await router.isReady()

  const wrapper = mount(ModelCrudPage, {
    props: { model: usersModel, api },
    global: { plugins: [i18n, router, createAuthPinia()] },
  })

  return { wrapper, tableCrud: wrapper.getComponent(ProCrudPage).vm.crud }
}

/** 等待列表请求结束（loading 复位） */
async function waitForIdle(tableCrud: { loading: { value: boolean } }) {
  await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 3000 })
}

/** 等一个宏任务，让可能的 unhandledRejection 有机会派发 */
function nextEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve))
}

beforeEach(() => {
  messageError.mockReset()
  messageSuccess.mockReset()
  modalConfirm.mockReset()
})

it('列表加载成功：loading 出现后复位，渲染数据行并回填总数', async () => {
  const gate = deferred()
  const rows = seedUsers().slice(0, 3)
  server.use(
    mswHttp.get(`${BASE_URL}/users`, async () => {
      await gate.promise
      return HttpResponse.json({ code: 0, rows, total: 26 })
    }),
  )

  const { wrapper, tableCrud } = await mountPage()
  expect(tableCrud.loading.value).toBe(true)

  gate.resolve()
  await waitForIdle(tableCrud)

  await vi.waitFor(() => expect(wrapper.findAll('tbody tr[data-row-key]')).toHaveLength(3), {
    timeout: 3000,
  })
  expect(tableCrud.total.value).toBe(26)
})

it('列表加载失败：错误提示只出现一次、loading 复位且无未处理 rejection', async () => {
  const rejections: unknown[] = []
  const onRejection = (reason: unknown) => rejections.push(reason)
  process.on('unhandledRejection', onRejection)

  try {
    server.use(
      mswHttp.get(`${BASE_URL}/users`, () =>
        HttpResponse.json({ code: 500, message: 'boom' }, { status: 500 }),
      ),
    )

    const { wrapper, tableCrud } = await mountPage()
    await waitForIdle(tableCrud)

    expect(messageError).toHaveBeenCalledTimes(1)
    expect(tableCrud.dataSource.value).toEqual([])
    expect(wrapper.findAll('tbody tr[data-row-key]')).toHaveLength(0)

    await nextEventLoop()
    expect(rejections).toEqual([])
  } finally {
    process.off('unhandledRejection', onRejection)
  }
})

it('空结果：展示空态，分页总数归零且页码回 1', async () => {
  server.use(
    mswHttp.get(`${BASE_URL}/users`, () => HttpResponse.json({ code: 0, rows: [], total: 0 })),
  )

  const { wrapper, tableCrud } = await mountPage()
  await waitForIdle(tableCrud)

  expect(tableCrud.total.value).toBe(0)
  expect(tableCrud.pageIndex.value).toBe(1)
  expect(wrapper.find('tr.ant-table-placeholder').exists()).toBe(true)
  expect(wrapper.findAll('tbody tr[data-row-key]')).toHaveLength(0)
})

it('快速翻页：只采用最后一次请求的结果（latest-wins）', async () => {
  const firstGate = deferred()
  const firstRows = seedUsers().slice(0, 2)
  const secondRows = seedUsers().slice(10, 12)

  server.use(
    mswHttp.get(`${BASE_URL}/users`, async ({ request }) => {
      const pageIndex = Number(new URL(request.url).searchParams.get('pageIndex') ?? 1)
      if (pageIndex === 1) {
        await firstGate.promise
        return HttpResponse.json({ code: 0, rows: firstRows, total: 26 })
      }
      return HttpResponse.json({ code: 0, rows: secondRows, total: 26 })
    }),
  )

  const { wrapper, tableCrud } = await mountPage()
  await tableCrud.onPageChange(2)
  await flushPromises()

  expect(tableCrud.dataSource.value.map((row) => row.id)).toEqual([11, 12])

  // 第一次请求迟到返回，结果必须被丢弃
  firstGate.resolve()
  await flushPromises()

  expect(tableCrud.dataSource.value.map((row) => row.id)).toEqual([11, 12])
  expect(tableCrud.pageIndex.value).toBe(2)
  expect(wrapper.findAll('tbody tr[data-row-key]')).toHaveLength(2)
})

it('删除确认：确认后发请求、刷新列表并清空勾选', async () => {
  let listCalls = 0
  let removedId: number | undefined

  server.use(
    mswHttp.get(`${BASE_URL}/users`, () => {
      listCalls += 1
      return HttpResponse.json({ code: 0, rows: seedUsers().slice(0, 10), total: 26 })
    }),
    mswHttp.delete(`${BASE_URL}/users/:id`, ({ params }) => {
      removedId = Number(params.id)
      return HttpResponse.json({ code: 0 })
    }),
  )

  const { wrapper, tableCrud } = await mountPage()
  await waitForIdle(tableCrud)

  const target = tableCrud.dataSource.value[0]
  expect(target).toBeDefined()
  tableCrud.selectedRowKeys.value = [Number(target.id)]
  expect(tableCrud.selectedRowKeys.value).toHaveLength(1)

  wrapper.vm.crud.confirmDelete(target)
  expect(modalConfirm).toHaveBeenCalledTimes(1)
  expect(removedId).toBeUndefined()

  const options = modalConfirm.mock.calls[0][0]
  await options.onOk()

  expect(removedId).toBe(Number(target.id))
  expect(listCalls).toBe(2)
  expect(tableCrud.selectedRowKeys.value).toEqual([])
})
