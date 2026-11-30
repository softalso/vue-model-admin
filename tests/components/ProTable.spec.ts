// @vitest-environment jsdom
/**
 * ProTable 最小渲染（T07 示例用例，正式断言随 T14 扩充）。
 *
 * 只验证「组件能否在测试环境挂载 + 受控数据能否渲染成行」，
 * 不涉及列显隐、分页上抛、拖拽等 T14 才覆盖的行为。
 * 需要 jsdom：组件渲染与 a-table DOM 结构。
 */
import { mount } from '@vue/test-utils'
import type { TableColumnsType } from 'antdv-next'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it } from 'vitest'

import ProTable from '@/c/pro-table/ProTable.vue'
import { i18n } from '@/locales'

/** 组件内部 useRoute() 取路由名做列显隐 storageKey，必须给一个真实路由实例 */
async function mountTable(props: Record<string, unknown>) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/orders', name: 'orders-list', component: { template: '<div />' } }],
  })
  await router.push('/orders')
  await router.isReady()

  return mount(ProTable, {
    props,
    global: { plugins: [i18n, router] },
  })
}

describe('ProTable 最小渲染', () => {
  const columns: TableColumnsType = [
    { title: 'ID', dataIndex: 'id', key: 'id' },
    { title: 'Name', dataIndex: 'name', key: 'name' },
  ]

  it('传入 dataSource 后按行 key 渲染出对应行数', async () => {
    const wrapper = await mountTable({
      columns,
      dataSource: [
        { id: 1, name: 'a' },
        { id: 2, name: 'b' },
      ],
      pagination: false,
      showToolbar: false,
    })

    expect(wrapper.findAll('tbody tr[data-row-key]')).toHaveLength(2)

    wrapper.unmount()
  })

  it('空数据时只渲染表头，不产生数据行', async () => {
    const wrapper = await mountTable({
      columns,
      dataSource: [],
      pagination: false,
      showToolbar: false,
    })

    expect(wrapper.findAll('thead th').length).toBeGreaterThan(0)
    expect(wrapper.findAll('tbody tr[data-row-key]')).toHaveLength(0)

    wrapper.unmount()
  })
})
