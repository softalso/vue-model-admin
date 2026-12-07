// @vitest-environment jsdom
/**
 * 角色成员抽屉：账号列表加载、锁定账号、改绑角色与只读态。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { Select } from 'antdv-next'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  fetchAccounts: vi.fn(),
  updateAccountRole: vi.fn(),
}))

vi.mock('@/modules/system/roles/api', () => api)

import { i18n } from '@/locales'
import AccountRoleDrawer from '@/modules/system/roles/AccountRoleDrawer.vue'
import type { AccountRow, Role } from '@/modules/system/roles/types'

const roles: Role[] = [
  {
    id: 1,
    code: 'admin',
    name: '管理员',
    system: true,
    menus: ['system.roles'],
    permissions: ['system.roles:edit'],
    memberCount: 1,
  },
  {
    id: 2,
    code: 'editor',
    name: '运营编辑',
    system: false,
    menus: ['model.orders'],
    permissions: ['model.orders:view'],
    memberCount: 1,
  },
]

const accounts: AccountRow[] = [
  {
    id: 1,
    username: 'admin',
    name: '管理员',
    roleCode: 'admin',
    roleName: '管理员',
    locked: true,
  },
  {
    id: 2,
    username: 'editor',
    name: '运营编辑',
    roleCode: 'editor',
    roleName: '运营编辑',
    locked: false,
  },
]

function mountDrawer(canEdit = true) {
  return mount(AccountRoleDrawer, {
    props: { open: true, roles, canEdit },
    global: {
      plugins: [i18n],
      stubs: { teleport: true },
    },
  })
}

beforeEach(() => {
  i18n.global.locale.value = 'zh-CN'
  api.fetchAccounts.mockResolvedValue(accounts)
  api.updateAccountRole.mockResolvedValue({
    ...accounts[1],
    roleCode: 'admin',
    roleName: '管理员',
  })
})

describe('AccountRoleDrawer', () => {
  it('加载账号列表，锁定账号的下拉不可用', async () => {
    const wrapper = mountDrawer()
    await flushPromises()

    expect(wrapper.text()).toContain('admin')
    expect(wrapper.text()).toContain('editor')

    const selects = wrapper.findAllComponents(Select)
    expect(selects).toHaveLength(2)
    expect(selects[0].props('disabled')).toBe(true)
    expect(selects[1].props('disabled')).toBe(false)
  })

  it('改绑角色后调用接口并上抛 changed', async () => {
    const wrapper = mountDrawer()
    await flushPromises()

    const editorSelect = wrapper.findAllComponents(Select)[1]
    editorSelect.vm.$emit('change', 'admin')
    await flushPromises()

    expect(api.updateAccountRole).toHaveBeenCalledWith(2, 'admin')
    expect(wrapper.emitted('changed')?.[0]?.[0]).toMatchObject({
      id: 2,
      roleCode: 'admin',
    })
  })

  it('没有 edit 权限时所有下拉禁用', async () => {
    const wrapper = mountDrawer(false)
    await flushPromises()

    const selects = wrapper.findAllComponents(Select)
    expect(selects.every((select) => select.props('disabled') === true)).toBe(true)
  })
})
