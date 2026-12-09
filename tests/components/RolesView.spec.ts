// @vitest-environment jsdom
/**
 * 角色管理页：列表渲染、权限驱动的操作入口、普通角色删除时的成员迁移提示。
 * 接口全部 mock，交互链路由契约用例覆盖。
 */
import { mount } from '@vue/test-utils'
import { Select } from 'antdv-next'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  fetchRoleMeta: vi.fn(),
  fetchRoles: vi.fn(),
  fetchRoleOptions: vi.fn(),
  createRole: vi.fn(),
  updateRole: vi.fn(),
  deleteRole: vi.fn(),
  fetchAccounts: vi.fn(),
  updateAccountRole: vi.fn(),
}))

vi.mock('@/modules/system/roles/api', () => api)

import { i18n } from '@/locales'
import RoleEditorModal from '@/modules/system/roles/RoleEditorModal.vue'
import RolesView from '@/modules/system/roles/RolesView.vue'
import type { Role, RoleMeta } from '@/modules/system/roles/types'
import { useAuthStore } from '@/stores/auth'
import type { MenuKey } from '@/types/menu'

import { createAuthPinia, type AuthFixtureOptions } from '../helpers/auth'

const meta: RoleMeta = {
  menus: [
    { key: 'model.users', actions: ['view', 'add', 'edit', 'delete', 'batchDelete'] },
    { key: 'model.orders', actions: ['view', 'add', 'edit', 'delete', 'batchDelete'] },
    { key: 'system.roles', actions: ['add', 'edit', 'delete'] },
  ],
}

const roles: Role[] = [
  {
    id: 1,
    code: 'admin',
    name: '管理员',
    system: true,
    menus: ['model.users', 'system.roles'],
    permissions: ['model.users:view', 'system.roles:edit'],
    memberCount: 1,
  },
  {
    id: 2,
    code: 'viewer',
    name: '只读用户',
    system: true,
    menus: ['model.users'],
    permissions: ['model.users:view'],
    memberCount: 0,
  },
  {
    id: 3,
    code: 'auditor',
    name: '审计员',
    system: false,
    menus: ['model.orders'],
    permissions: ['model.orders:view'],
    memberCount: 2,
  },
]

beforeEach(() => {
  i18n.global.locale.value = 'zh-CN'
  api.fetchRoles.mockResolvedValue({ rows: roles, total: roles.length })
  api.fetchRoleOptions.mockResolvedValue(
    roles.map((role) => ({
      code: role.code,
      name: role.name,
      system: role.system,
      menus: role.menus,
      permissions: role.permissions,
    })),
  )
  api.fetchRoleMeta.mockResolvedValue(meta)
  api.fetchAccounts.mockResolvedValue({ rows: [], total: 0 })
  vi.clearAllMocks()
})

async function mountView(options: AuthFixtureOptions = {}) {
  const pinia = createAuthPinia(options)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/system/roles', name: 'system-roles', component: { template: '<div />' } }],
  })
  await router.push('/system/roles')
  await router.isReady()

  const wrapper = mount(RolesView, {
    global: {
      plugins: [i18n, router, pinia],
      stubs: { teleport: true },
    },
  })

  await vi.waitFor(() => expect(wrapper.text()).toContain('审计员'))
  return { wrapper, pinia }
}

describe('角色列表', () => {
  it('渲染角色编码、名称与系统 / 自定义标记', async () => {
    const { wrapper } = await mountView()

    expect(wrapper.text()).toContain('admin')
    expect(wrapper.text()).toContain('管理员')
    expect(wrapper.text()).toContain('审计员')
    expect(wrapper.text()).toContain('系统')
    expect(wrapper.text()).toContain('自定义')
  })

  it('系统角色的删除按钮禁用，普通角色可删除', async () => {
    const { wrapper } = await mountView()
    const rows = wrapper.findAll('tbody tr')

    const adminRow = rows.find((row) => row.text().includes('管理员'))!
    const adminDelete = adminRow.findAll('button').find((btn) => btn.text().includes('删除'))!
    expect(adminDelete.attributes('disabled')).toBeDefined()

    const auditorRow = rows.find((row) => row.text().includes('审计员'))!
    const auditorDelete = auditorRow.findAll('button').find((btn) => btn.text().includes('删除'))!
    expect(auditorDelete.attributes('disabled')).toBeUndefined()
  })

  it('缺少 system.roles:add 时不显示新建入口', async () => {
    const { wrapper } = await mountView({ permissions: [] })

    expect(wrapper.findAll('button').some((btn) => btn.text().includes('新建角色'))).toBe(false)
  })

  it('删除有成员的角色时提示选择迁移目标角色', async () => {
    const { wrapper } = await mountView()
    const auditorRow = wrapper.findAll('tbody tr').find((row) => row.text().includes('审计员'))!
    const deleteBtn = auditorRow.findAll('button').find((btn) => btn.text().includes('删除'))!

    await deleteBtn.trigger('click')

    expect(wrapper.text()).toContain('该角色下仍有 2 个账号')
    expect(wrapper.find('.ant-select').exists()).toBe(true)
  })
})

describe('角色变更链路', () => {
  it('新建角色提交后调用创建接口并刷新列表', async () => {
    const { wrapper } = await mountView()
    api.fetchRoles.mockClear()
    api.createRole.mockResolvedValue({
      ...roles[2],
      id: 9,
      code: 'new-role',
      name: '新角色',
    })

    const createButton = wrapper
      .findAll('button')
      .find((button) => button.text().includes('新建角色'))!
    await createButton.trigger('click')

    wrapper.findComponent(RoleEditorModal).vm.$emit('submit', {
      code: 'new-role',
      name: '新角色',
      menus: ['model.users'],
      permissions: ['model.users:view'],
    })

    await vi.waitFor(() => expect(api.createRole).toHaveBeenCalledTimes(1))
    expect(api.createRole).toHaveBeenCalledWith({
      code: 'new-role',
      name: '新角色',
      menus: ['model.users'],
      permissions: ['model.users:view'],
    })
    await vi.waitFor(() => expect(api.fetchRoles).toHaveBeenCalled())
  })

  it('删除有成员角色时按迁移目标调用接口', async () => {
    const { wrapper } = await mountView()
    api.fetchRoles.mockClear()
    api.deleteRole.mockResolvedValue(undefined)

    const auditorRow = wrapper
      .findAll('tbody tr[data-row-key]')
      .find((row) => row.text().includes('审计员'))!
    const deleteButton = auditorRow
      .findAll('button')
      .find((button) => button.text().includes('删除'))!
    await deleteButton.trigger('click')

    // 迁移目标下拉在删除弹窗内，避免命中 ProSearch 的筛选下拉
    const select = wrapper.find('.ant-modal-body').findComponent(Select)
    // v-model:value 监听 update:value（Select 的 change 不会自动更新绑定值）
    select.vm.$emit('update:value', 'viewer')
    await wrapper.vm.$nextTick()

    const okButton = wrapper.get('.ant-modal-footer .ant-btn-primary')
    await okButton.trigger('click')

    await vi.waitFor(() => expect(api.deleteRole).toHaveBeenCalledWith(3, 'viewer'))
    await vi.waitFor(() => expect(api.fetchRoles).toHaveBeenCalled())
  })
})

describe('角色保存后的会话刷新', () => {
  it('当前角色被收权时先 refreshUser，且不再请求注定 403 的角色列表', async () => {
    const { wrapper, pinia } = await mountView({ role: 'viewer' })
    const auth = useAuthStore(pinia)
    const current = auth.user
    if (!current) throw new Error('测试夹具缺少登录用户')

    const refreshed = {
      ...current,
      menus: ['model.users'] as MenuKey[],
      permissions: ['model.users:view'],
    }
    const refreshSpy = vi.spyOn(auth, 'refreshUser').mockImplementation(async () => {
      auth.user = refreshed
      return refreshed
    })
    api.updateRole.mockResolvedValue({
      ...roles[1],
      menus: ['model.users'],
      permissions: ['model.users:view'],
    })
    api.fetchRoles.mockClear()

    const viewerRow = wrapper.findAll('tbody tr').find((row) => row.text().includes('viewer'))!
    const editBtn = viewerRow.findAll('button').find((btn) => btn.text().includes('编辑'))!
    await editBtn.trigger('click')

    wrapper.findComponent(RoleEditorModal).vm.$emit('submit', {
      code: 'viewer',
      name: '只读用户',
      menus: ['model.users'],
      permissions: ['model.users:view'],
    })

    await vi.waitFor(() => expect(refreshSpy).toHaveBeenCalledTimes(1))
    expect(api.updateRole).toHaveBeenCalledTimes(1)
    // 会话刷新后已无 system.roles 菜单，不应再发注定 403 的列表请求
    expect(api.fetchRoles).not.toHaveBeenCalled()
  })
})
