// @vitest-environment jsdom
/**
 * UsersView 页面用例（T19）。
 *
 * 边界：挂载真实页面与真实 usersApi（指向 MSW），验证模型接线、首屏列表与行内操作入口；
 * 协议与编辑链路分别由 contract / integration 用例承担。
 * 需要 jsdom：页面渲染与表格交互入口。
 */
import { mount } from '@vue/test-utils'
import { http as mswHttp, HttpResponse } from 'msw'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import ProCrudPage from '@/c/pro-crud/ProCrudPage.vue'
import { i18n } from '@/locales'
import { usersModel } from '@/modules/users/model'
import UsersView from '@/modules/users/UsersView.vue'
import { seedUsers } from '../../mock/seed.ts'

import { createAuthPinia } from '../helpers/auth'
import { setupMswServer } from '../helpers/msw'

const server = setupMswServer()
const API_BASE = `${window.location.origin}/api`

/** 页面真实 usersApi 的 baseURL 为 /api，这里按同一路径提供分页桩 */
function useUsersApi() {
  server.use(
    mswHttp.get(`${API_BASE}/users`, ({ request }) => {
      const params = new URL(request.url).searchParams
      const pageIndex = Math.max(1, Number(params.get('pageIndex') ?? 1))
      const pageSize = Math.max(1, Number(params.get('pageSize') ?? 10))
      const start = (pageIndex - 1) * pageSize
      const rows = seedUsers()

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
  useUsersApi()
})

async function mountView() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/models/users', name: 'users-view-t19', component: { template: '<div />' } }],
  })
  await router.push('/models/users')
  await router.isReady()

  const wrapper = mount(UsersView, {
    global: { plugins: [i18n, router, createAuthPinia()] },
  })
  const tableCrud = wrapper.getComponent(ProCrudPage).vm.crud
  await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 3000 })
  return { wrapper, tableCrud }
}

describe('UsersView 模型接线', () => {
  it('首屏加载用户列表并回填总数，渲染登录名数据行', async () => {
    const { wrapper, tableCrud } = await mountView()

    expect(tableCrud.total.value).toBe(26)
    expect(tableCrud.pageSize.value).toBe(10)
    expect(wrapper.findAll('tbody tr[data-row-key]')).toHaveLength(10)
    expect(wrapper.text()).toContain('user_001')
  })

  it('模型权限驱动工具栏与行内操作入口，拖拽手柄按 sortable.mode 出现', async () => {
    const { wrapper } = await mountView()

    // add 权限 → 工具栏新增按钮
    expect(wrapper.find('.pro-table .ant-btn-primary').exists()).toBe(true)
    // view / edit / delete 权限 → 每行 3 个行内操作
    expect(wrapper.findAll('tbody .ant-btn-link').length).toBeGreaterThanOrEqual(3)
    // sortable.mode = handle → 拖拽手柄列
    expect(wrapper.findAll('.drag-handle').length).toBe(10)
  })

  it('页面使用 users 模型：折叠列初始值来自 schema hidden', async () => {
    const { wrapper } = await mountView()
    const page = wrapper.getComponent(ModelCrudPage)
    const expected = usersModel.fields.filter((field) => field.hidden).map((field) => field.prop)

    expect(page.vm.crud.hiddenKeys.value).toEqual(expected)
  })
})
