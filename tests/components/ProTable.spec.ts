// @vitest-environment jsdom
/**
 * ProTable 组件用例（T14）。
 *
 * 覆盖：列显隐记忆 / 受控与非受控差异 / 分页与排序事件 / 勾选清空。
 * 需要 jsdom：组件渲染与 a-table DOM 结构。
 * 断言以 props、事件与 localStorage 内容为主，不依赖布局细节。
 */
import { mount } from '@vue/test-utils'
import { Table, type TableColumnsType } from 'antdv-next'
import { nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it } from 'vitest'

import ProTable from '@/c/pro-table/ProTable.vue'
import { i18n } from '@/locales'

const ROUTE_NAME = 'orders-list'
const DEFAULT_STORAGE_KEY = `pro-crud:column:${ROUTE_NAME}`

const columns: TableColumnsType = [
  { title: 'ID', dataIndex: 'id', key: 'id' },
  { title: 'Name', dataIndex: 'name', key: 'name' },
  { title: 'Status', dataIndex: 'status', key: 'status' },
]

/** 组件内部 useRoute() 取路由名做列显隐 storageKey，必须给一个真实路由实例 */
async function mountTable(props: Record<string, unknown>) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/orders', name: ROUTE_NAME, component: { template: '<div />' } }],
  })
  await router.push('/orders')
  await router.isReady()

  return mount(ProTable, {
    props: { columns, pagination: false, showToolbar: false, ...props },
    global: { plugins: [i18n, router] },
  })
}

/** 预置列显隐记忆（写入的是隐藏集） */
function seedHiddenKeys(storageKey: string, hiddenKeys: string[]) {
  window.localStorage.setItem(storageKey, JSON.stringify({ hiddenKeys }))
}

/** 表头列数（隐藏一列后应减一） */
function headerCount(wrapper: ReturnType<typeof mount>) {
  return wrapper.findAll('thead th').length
}

beforeEach(() => {
  window.localStorage.clear()
})

describe('ProTable 列显隐', () => {
  it('localStorage 预置隐藏列后首次挂载即生效', async () => {
    seedHiddenKeys(DEFAULT_STORAGE_KEY, ['name'])

    const wrapper = await mountTable({})
    expect(headerCount(wrapper)).toBe(2)

    wrapper.unmount()
  })

  it('重新挂载仍沿用 localStorage 中的隐藏列', async () => {
    seedHiddenKeys(DEFAULT_STORAGE_KEY, ['name'])

    const first = await mountTable({})
    expect(headerCount(first)).toBe(2)
    first.unmount()

    const second = await mountTable({})
    expect(headerCount(second)).toBe(2)
    expect(window.localStorage.getItem(DEFAULT_STORAGE_KEY)).toContain('name')

    second.unmount()
  })

  it('自定义 storageKey 优先于路由名默认 key', async () => {
    seedHiddenKeys('custom-table-key', ['status'])
    seedHiddenKeys(DEFAULT_STORAGE_KEY, ['name'])

    const wrapper = await mountTable({
      columnVisibilitySettings: { storageKey: 'custom-table-key' },
    })
    expect(headerCount(wrapper)).toBe(2)

    wrapper.unmount()
  })

  it('受控 columnHiddenKeys 隐藏列，reset 只上抛变更而不直接改显示', async () => {
    const wrapper = await mountTable({ columnHiddenKeys: ['name'] })
    expect(headerCount(wrapper)).toBe(2)

    wrapper.vm.resetColumnSettings()
    await nextTick()

    expect(wrapper.emitted('update:columnHiddenKeys')?.at(-1)?.[0]).toEqual([])
    // 受控模式下显示由父级 props 决定，reset 不会自行解除隐藏
    expect(headerCount(wrapper)).toBe(2)

    wrapper.unmount()
  })

  it('非受控模式下 reset 清空隐藏并恢复全部列', async () => {
    seedHiddenKeys(DEFAULT_STORAGE_KEY, ['name'])

    const wrapper = await mountTable({})
    expect(headerCount(wrapper)).toBe(2)

    wrapper.vm.resetColumnSettings()
    await nextTick()

    expect(wrapper.emitted('update:columnHiddenKeys')?.at(-1)?.[0]).toEqual([])
    expect(headerCount(wrapper)).toBe(3)

    wrapper.unmount()
  })
})

describe('ProTable 列显隐种子（T18）', () => {
  /** 无记忆时使用 defaultHiddenKeys 作为初始隐藏集 */
  it('无记忆时 defaultHiddenKeys 生效，且不主动写盘', async () => {
    const wrapper = await mountTable({
      columnVisibilitySettings: { defaultHiddenKeys: ['name'] },
    })

    expect(headerCount(wrapper)).toBe(2)
    expect(window.localStorage.getItem(DEFAULT_STORAGE_KEY)).toBeNull()

    wrapper.unmount()
  })

  it('本地记忆优先于 defaultHiddenKeys', async () => {
    seedHiddenKeys(DEFAULT_STORAGE_KEY, ['status'])

    const wrapper = await mountTable({
      columnVisibilitySettings: { defaultHiddenKeys: ['name'] },
    })
    const titles = wrapper.findAll('thead th').map((th) => th.text())
    expect(titles).toEqual(['ID', 'Name'])

    wrapper.unmount()
  })

  it('固定列即使出现在记忆中也不隐藏', async () => {
    seedHiddenKeys(DEFAULT_STORAGE_KEY, ['name'])

    const wrapper = await mountTable({
      columnVisibilitySettings: { fixedKeys: ['name'] },
    })

    expect(headerCount(wrapper)).toBe(3)

    wrapper.unmount()
  })

  it('记忆中的未知列 key 不影响渲染', async () => {
    seedHiddenKeys(DEFAULT_STORAGE_KEY, ['ghost'])

    const wrapper = await mountTable({})

    expect(headerCount(wrapper)).toBe(3)

    wrapper.unmount()
  })

  it('记忆损坏时回退 defaultHiddenKeys，不抛错', async () => {
    window.localStorage.setItem(DEFAULT_STORAGE_KEY, '{broken-json')

    const wrapper = await mountTable({
      columnVisibilitySettings: { defaultHiddenKeys: ['name'] },
    })

    expect(headerCount(wrapper)).toBe(2)

    wrapper.unmount()
  })

  it('用户切换后写盘，重新挂载仍保持（CQ-04 主链路）', async () => {
    const first = await mountTable({
      columnVisibilitySettings: { defaultHiddenKeys: ['name'] },
    })
    expect(headerCount(first)).toBe(2)

    // 驱动面板同一个 setter：只勾选 ID / Name，即隐藏 status
    ;(first.vm as unknown as { $: { setupState: Record<string, unknown> } }).$.setupState[
      'visibleColumnKeys'
    ] = ['id', 'name']
    await nextTick()
    // 等防抖写盘窗口结束
    await new Promise((resolve) => setTimeout(resolve, 250))

    expect(window.localStorage.getItem(DEFAULT_STORAGE_KEY)).toContain('status')
    first.unmount()

    // 换一个默认集重新挂载，仍应按记忆隐藏 status
    const second = await mountTable({})
    expect(headerCount(second)).toBe(2)
    second.unmount()
  })

  it('reset 回到 defaultHiddenKeys 并清除本地记忆', async () => {
    seedHiddenKeys(DEFAULT_STORAGE_KEY, ['status'])

    const wrapper = await mountTable({
      columnVisibilitySettings: { defaultHiddenKeys: ['name'] },
    })
    expect(headerCount(wrapper)).toBe(2)

    wrapper.vm.resetColumnSettings()
    await nextTick()
    // 等防抖写盘窗口结束，确认重置后不残留记忆
    await new Promise((resolve) => setTimeout(resolve, 250))

    const titles = wrapper.findAll('thead th').map((th) => th.text())
    expect(titles).toEqual(['ID', 'Status'])
    expect(window.localStorage.getItem(DEFAULT_STORAGE_KEY)).toBeNull()

    wrapper.unmount()
  })
})

describe('ProTable 分页与排序事件', () => {
  it('分页变化上抛 current 与 pageSize', async () => {
    const wrapper = await mountTable({ pagination: { current: 1, pageSize: 10, total: 30 } })

    wrapper.findComponent(Table).vm.$emit('change', { current: 2, pageSize: 20 }, {}, undefined)
    await nextTick()

    expect(wrapper.emitted('change')?.at(-1)).toEqual([2, 20, []])

    wrapper.unmount()
  })

  it('列排序归一为 SortInput[]，descend → desc、ascend → asc', async () => {
    const wrapper = await mountTable({})

    wrapper.findComponent(Table).vm.$emit('change', { current: 1 }, {}, [
      { field: 'name', order: 'descend' },
      { field: 'id', order: 'ascend' },
    ])
    await nextTick()

    expect(wrapper.emitted('change')?.at(-1)?.[2]).toEqual([
      { field: 'name', order: 'desc' },
      { field: 'id', order: 'asc' },
    ])

    wrapper.unmount()
  })

  it('取消排序（order 为空）上抛空数组', async () => {
    const wrapper = await mountTable({})

    wrapper
      .findComponent(Table)
      .vm.$emit('change', { current: 1 }, {}, { field: 'name', order: null })
    await nextTick()

    expect(wrapper.emitted('change')?.at(-1)?.[2]).toEqual([])

    wrapper.unmount()
  })
})

describe('ProTable 勾选', () => {
  it('清空勾选后上抛空数组', async () => {
    const wrapper = await mountTable({ selectable: true, selectedRowKeys: [1, 2] })

    wrapper.vm.selectAll([1, 2, 3])
    wrapper.vm.clearSelection()
    await nextTick()

    expect(wrapper.emitted('update:selectedRowKeys')?.at(-1)?.[0]).toEqual([])

    wrapper.unmount()
  })

  it('unselectAll 与 clearSelection 语义一致', async () => {
    const wrapper = await mountTable({ selectable: true, selectedRowKeys: [1] })

    wrapper.vm.unselectAll()
    wrapper.vm.clearSelection()
    await nextTick()

    const emitted = wrapper.emitted('update:selectedRowKeys') ?? []
    expect(emitted).toHaveLength(2)
    expect(emitted[0]?.[0]).toEqual([])
    expect(emitted[1]?.[0]).toEqual([])

    wrapper.unmount()
  })
})
