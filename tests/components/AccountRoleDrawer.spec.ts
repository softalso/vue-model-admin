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
import type { AccountRow, RoleOption } from '@/modules/system/roles/types'

import { createAuthPinia } from '../helpers/auth'

const roleOptions: RoleOption[] = [
  {
    code: 'admin',
    name: '管理员',
    system: true,
    menus: ['system.roles'],
    permissions: ['system.roles:edit'],
  },
  {
    code: 'editor',
    name: '运营编辑',
    system: false,
    menus: ['model.orders'],
    permissions: ['model.orders:view'],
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
    props: { open: true, roleOptions, canEdit },
    global: {
      plugins: [i18n, createAuthPinia()],
      stubs: { teleport: true },
    },
  })
}

/** 账号行内的角色下拉（排除 ProSearch 的角色筛选下拉） */
function rowSelects(wrapper: ReturnType<typeof mountDrawer>) {
  return wrapper.findAll('tbody tr[data-row-key]').map((row) => row.findComponent(Select))
}

beforeEach(() => {
  i18n.global.locale.value = 'zh-CN'
  api.fetchAccounts.mockResolvedValue({ rows: accounts, total: accounts.length })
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

    const selects = rowSelects(wrapper)
    expect(selects).toHaveLength(2)
    expect(selects[0]?.props('disabled')).toBe(true)
    expect(selects[1]?.props('disabled')).toBe(false)
  })

  it('改绑角色后调用接口并上抛 changed', async () => {
    const wrapper = mountDrawer()
    await flushPromises()

    const editorRow = wrapper
      .findAll('tbody tr[data-row-key]')
      .find((row) => row.text().includes('editor'))!
    await editorRow.findComponent(Select).vm.$emit('change', 'admin')
    await flushPromises()

    expect(api.updateAccountRole).toHaveBeenCalledWith(2, 'admin')
    expect(wrapper.emitted('changed')?.[0]?.[0]).toMatchObject({
      id: 2,
      roleCode: 'admin',
    })
  })

  it('没有 edit 权限时所有账号下拉禁用', async () => {
    const wrapper = mountDrawer(false)
    await flushPromises()

    expect(rowSelects(wrapper).every((select) => select.props('disabled') === true)).toBe(true)
  })
})
