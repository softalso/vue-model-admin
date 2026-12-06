// @vitest-environment jsdom
/**
 * ModelCrudPage 组件用例（T15）。
 *
 * 覆盖：权限对工具栏按钮 / 插槽参数的开关、工具栏插槽、单删后勾选清理（联动 T11）。
 * 需要 jsdom：整页组件渲染与弹窗交互。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { h } from 'vue'
import type { VNode } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { modalConfirm } = vi.hoisted(() => ({ modalConfirm: vi.fn() }))

// 只替换确认框边界，页面、表格与 useModelCrud 流程保持真实
vi.mock('@/composables/app', () => ({
  useApp: () => ({
    message: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
    notification: { success: vi.fn(), error: vi.fn() },
    modal: { confirm: modalConfirm },
  }),
}))

import ProCrudPage from '@/c/pro-crud/ProCrudPage.vue'
import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import { i18n } from '@/locales'
import { invoicesModel } from '@/modules/invoices/model'
import { tasksModel } from '@/modules/tasks/model'
import type { ModelApi } from '@/api/model'
import type { ModelDef } from '@/models/types'
import type { ScopedPermission } from '@/types/permission'
import { createAuthPinia, viewerPermissions, type AuthFixtureOptions } from '../helpers/auth'
import { createModelApi, createModelDef } from '../fixtures/model'

let routeSeq = 0

type ToolbarSlot = (scope: { canCreate?: boolean; canBatchDelete?: boolean }) => VNode[]

/** 挂载整页模型 CRUD；route name 唯一，避免列显隐 storage 串扰 */
async function mountPage(
  model: ModelDef,
  api: ModelApi<{ id: number }>,
  slots: { toolbar?: ToolbarSlot } = {},
  auth: AuthFixtureOptions = {},
) {
  routeSeq += 1
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/users', name: `users-page-${routeSeq}`, component: { template: '<div />' } },
    ],
  })
  await router.push('/users')
  await router.isReady()

  const wrapper = mount(ModelCrudPage, {
    props: { model, api },
    slots,
    global: { plugins: [i18n, router, createAuthPinia(auth)] },
  })
  await flushPromises()
  await flushPromises()

  return wrapper
}

/** 工具栏插槽探针：把权限作用域参数落到 DOM 属性上 */
function toolbarProbe(): ToolbarSlot {
  return (scope) => [
    h('div', {
      class: 'toolbar-probe',
      'data-can-create': String(scope.canCreate),
      'data-can-batch-delete': String(scope.canBatchDelete),
    }),
  ]
}

beforeEach(() => {
  modalConfirm.mockReset()
})

describe('ModelCrudPage 权限开关', () => {
  it('后端未下发 add 时默认工具栏不渲染新增按钮', async () => {
    const wrapper = await mountPage(createModelDef(), createModelApi(), {}, { permissions: [] })

    expect(wrapper.find('.pro-table .ant-btn-primary').exists()).toBe(false)

    wrapper.unmount()
  })

  it('后端下发 model.users:add 时渲染新增按钮', async () => {
    const wrapper = await mountPage(
      createModelDef(),
      createModelApi(),
      {},
      {
        permissions: ['model.users:add'],
      },
    )

    expect(wrapper.find('.pro-table .ant-btn-primary').exists()).toBe(true)

    wrapper.unmount()
  })

  it('工具栏插槽收到 canCreate 与 canBatchDelete 作用域参数', async () => {
    const wrapper = await mountPage(
      createModelDef(),
      createModelApi(),
      { toolbar: toolbarProbe() },
      {
        permissions: ['model.users:add', 'model.users:batchDelete'],
      },
    )

    const probe = wrapper.find('.toolbar-probe')
    expect(probe.attributes('data-can-create')).toBe('true')
    expect(probe.attributes('data-can-batch-delete')).toBe('true')

    wrapper.unmount()
  })

  it('工具栏插槽内容替换默认按钮', async () => {
    const wrapper = await mountPage(
      createModelDef(),
      createModelApi(),
      { toolbar: toolbarProbe() },
      { permissions: ['model.users:add'] },
    )

    expect(wrapper.find('.toolbar-probe').exists()).toBe(true)
    expect(wrapper.find('.pro-table .ant-btn-primary').exists()).toBe(false)

    wrapper.unmount()
  })
})

describe('ModelCrudPage 列显隐记忆（T18）', () => {
  const storageKeyOf = (routeName: string) => `pro-crud:column:${routeName}`

  /** 带 hidden 字段的模型：secret 为 schema 默认隐藏列 */
  function modelWithHidden() {
    return createModelDef({
      fields: [
        { prop: 'id', label: 'ID', kind: 'number' },
        { prop: 'name', label: 'Name', kind: 'text' },
        { prop: 'status', label: 'Status', kind: 'select', options: [] },
        { prop: 'secret', label: 'Secret', kind: 'text', hidden: true },
      ],
    })
  }

  /** 指定 route name 挂载，便于验证同一页面的记忆持久化与跨路由隔离 */
  async function mountOnRoute(model: ModelDef, api: ModelApi<{ id: number }>, routeName: string) {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/page', name: routeName, component: { template: '<div />' } }],
    })
    await router.push('/page')
    await router.isReady()

    const wrapper = mount(ModelCrudPage, {
      props: { model, api },
      // 列显隐用例只关心数据列，不注入动作权限，避免操作列/勾选列干扰表头断言
      global: { plugins: [i18n, router, createAuthPinia({ permissions: [] })] },
    })
    await flushPromises()
    await flushPromises()
    return wrapper
  }

  /** 表头文本（用于断言哪些列真实渲染） */
  function headers(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('thead th').map((th) => th.text())
  }

  beforeEach(() => {
    window.localStorage.clear()
  })

  it('首次访问按 schema hidden 默认隐藏', async () => {
    const wrapper = await mountOnRoute(modelWithHidden(), createModelApi(), 'cq04-default')

    expect(headers(wrapper)).toEqual(['ID', 'Name', 'Status'])

    wrapper.unmount()
  })

  it('本地记忆优先于 schema 默认隐藏', async () => {
    window.localStorage.setItem(
      storageKeyOf('cq04-remember'),
      JSON.stringify({ hiddenKeys: ['status'] }),
    )

    const wrapper = await mountOnRoute(modelWithHidden(), createModelApi(), 'cq04-remember')

    const titles = headers(wrapper)
    expect(titles).toContain('Name')
    expect(titles).not.toContain('Status')

    wrapper.unmount()
  })

  it('不同路由的列记忆互不影响', async () => {
    window.localStorage.setItem(
      storageKeyOf('cq04-route-a'),
      JSON.stringify({ hiddenKeys: ['name'] }),
    )

    const wrapper = await mountOnRoute(modelWithHidden(), createModelApi(), 'cq04-route-b')

    expect(headers(wrapper)).toContain('Name')
    expect(window.localStorage.getItem(storageKeyOf('cq04-route-b'))).toBeNull()

    wrapper.unmount()
  })
})

describe('ModelCrudPage 用户动作权限收敛', () => {
  /** 只读用户：所有菜单仅 view 动作码 */
  const viewer = { role: 'viewer' as const, permissions: viewerPermissions() }

  /** 返回一行数据的列表桩，保证操作列真实渲染 */
  function rowsApi() {
    return createModelApi({
      list: vi.fn(async () => ({ rows: [{ id: 1, name: 'a' }], total: 1 })),
    })
  }

  /** 页面内按钮文案（去空白） */
  function labelsOf(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('.pro-table button').map((button) => button.text().replace(/\s/g, ''))
  }

  it('viewer 在 users 页只剩「查看」，无新增 / 批删 / 编辑 / 删除', async () => {
    const wrapper = await mountPage(createModelDef(), rowsApi(), {}, viewer)

    // 无新增主按钮、无批删（后端未下发 write 动作码）
    expect(wrapper.find('.pro-table .ant-btn-primary').exists()).toBe(false)
    // 操作列只剩查看
    const links = wrapper.findAll('tbody .ant-btn-link')
    expect(links.map((button) => button.text().replace(/\s/g, ''))).toEqual([
      i18n.global.t('modelCrud.view'),
    ])

    wrapper.unmount()
  })

  it('viewer 在 tasks 页无新增 / 导入按钮', async () => {
    const wrapper = await mountPage(tasksModel, createModelApi(), {}, viewer)
    const labels = labelsOf(wrapper)

    expect(labels).not.toContain(i18n.global.t('modelCrud.add'))
    expect(labels).not.toContain(i18n.global.t('modelCrud.import'))

    wrapper.unmount()
  })

  it('viewer 在 invoices 页无导出按钮，保留查看', async () => {
    const wrapper = await mountPage(invoicesModel, rowsApi(), {}, viewer)
    const labels = labelsOf(wrapper)

    expect(labels).not.toContain(i18n.global.t('modelCrud.export'))
    expect(labels).toContain(i18n.global.t('modelCrud.view'))

    wrapper.unmount()
  })

  it('资源级权限：同一账号 orders 可写、users 只读', async () => {
    const permissions: ScopedPermission[] = [
      'model.users:view',
      'model.orders:view',
      'model.orders:add',
      'model.orders:edit',
      'model.orders:delete',
      'model.orders:batchDelete',
    ]
    const fixture = { role: 'editor' as const, permissions }

    const usersPage = await mountPage(createModelDef({ key: 'users' }), rowsApi(), {}, fixture)
    expect(usersPage.find('.pro-table .ant-btn-primary').exists()).toBe(false)
    expect(
      usersPage.findAll('tbody .ant-btn-link').map((button) => button.text().replace(/\s/g, '')),
    ).toEqual([i18n.global.t('modelCrud.view')])
    usersPage.unmount()

    const ordersPage = await mountPage(createModelDef({ key: 'orders' }), rowsApi(), {}, fixture)
    expect(ordersPage.find('.pro-table .ant-btn-primary').exists()).toBe(true)
    const labels = ordersPage
      .findAll('tbody .ant-btn-link')
      .map((button) => button.text().replace(/\s/g, ''))
    expect(labels).toEqual([
      i18n.global.t('modelCrud.view'),
      i18n.global.t('modelCrud.edit'),
      i18n.global.t('modelCrud.delete'),
    ])
    ordersPage.unmount()
  })
})

describe('ModelCrudPage 单删清理', () => {
  it('确认删除后刷新列表并清空勾选', async () => {
    const rows = [
      { id: 1, name: 'a' },
      { id: 2, name: 'b' },
    ]
    const list = vi.fn(async () => ({ rows, total: rows.length }))
    const remove = vi.fn(async () => undefined)
    const api = createModelApi({ list, remove })
    const model = createModelDef()

    const wrapper = await mountPage(model, api)
    const tableCrud = wrapper.getComponent(ProCrudPage).vm.crud
    expect(tableCrud.dataSource.value).toHaveLength(2)

    tableCrud.selectedRowKeys.value = [1]
    wrapper.vm.crud.confirmDelete(rows[0])
    expect(modalConfirm).toHaveBeenCalledTimes(1)

    await modalConfirm.mock.calls[0][0].onOk()

    expect(remove).toHaveBeenCalledWith(1)
    expect(list).toHaveBeenCalledTimes(2)
    expect(tableCrud.selectedRowKeys.value).toEqual([])

    wrapper.unmount()
  })
})
