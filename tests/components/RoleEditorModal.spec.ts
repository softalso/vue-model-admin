// @vitest-environment jsdom
/**
 * 角色编辑弹窗：矩阵勾选、批量操作、复制预填、只读态与名称边界。
 */
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'

import { i18n } from '@/locales'
import RoleEditorModal from '@/modules/system/roles/RoleEditorModal.vue'
import type { Role, RoleMeta } from '@/modules/system/roles/types'

const meta: RoleMeta = {
  menus: [
    { key: 'model.users', actions: ['view', 'add', 'edit', 'delete', 'batchDelete'] },
    { key: 'model.orders', actions: ['view', 'add', 'edit', 'delete', 'batchDelete'] },
    { key: 'system.roles', actions: ['add', 'edit', 'delete'] },
  ],
}

const viewerRole: Role = {
  id: 2,
  code: 'viewer',
  name: '只读用户',
  system: true,
  menus: ['model.users'],
  permissions: ['model.users:view'],
  memberCount: 0,
}

const adminRole: Role = {
  id: 1,
  code: 'admin',
  name: '管理员',
  system: true,
  menus: ['model.users', 'model.orders', 'system.roles'],
  permissions: [
    'model.users:view',
    'model.orders:view',
    'system.roles:add',
    'system.roles:edit',
    'system.roles:delete',
  ],
  memberCount: 1,
}

function mountModal(props: Record<string, unknown> = {}) {
  return mount(RoleEditorModal, {
    props: {
      open: true,
      mode: 'create',
      role: null,
      meta,
      ...props,
    },
    global: {
      plugins: [i18n],
      stubs: { teleport: true },
    },
  })
}

function saveButton(wrapper: ReturnType<typeof mountModal>) {
  // antd Button 会在两个中文字之间自动插空格（保 存）
  return wrapper.findAll('button').find((button) => /保\s*存/.test(button.text()))
}

beforeEach(() => {
  i18n.global.locale.value = 'zh-CN'
})

describe('RoleEditorModal 表单', () => {
  it('名称联动编码，勾选菜单/动作后提交完整 payload', async () => {
    const wrapper = mountModal()
    await wrapper.findAll('.ant-input')[1].setValue('Finance Manager')
    await wrapper.vm.$nextTick()

    expect((wrapper.findAll('.ant-input')[0].element as HTMLInputElement).value).toBe(
      'finance-manager',
    )

    const usersRow = wrapper
      .findAll('tbody tr[data-row-key]')
      .find((row) => row.text().includes('用户管理'))!
    // 先勾选菜单，动作复选框才可用；动作列顺序 view / add / edit / delete / batchDelete
    await usersRow.findAll('input[type="checkbox"]')[0].setValue(true)
    await usersRow.findAll('input[type="checkbox"]')[3].setValue(true)
    await wrapper.vm.$nextTick()

    await saveButton(wrapper)!.trigger('click')

    const payload = wrapper.emitted('submit')?.[0]?.[0] as {
      code: string
      name: string
      menus: string[]
      permissions: string[]
    }
    expect(payload).toMatchObject({
      code: 'finance-manager',
      name: 'Finance Manager',
      menus: ['model.users'],
      permissions: ['model.users:edit'],
    })
  })

  it('admin 只读：输入禁用且没有保存按钮', () => {
    const wrapper = mountModal({ mode: 'edit', role: adminRole, readonly: true })

    const inputs = wrapper.findAll('.ant-input')
    expect(inputs[0].attributes('disabled')).toBeDefined()
    expect(inputs[1].attributes('disabled')).toBeDefined()
    expect(saveButton(wrapper)).toBeUndefined()
  })

  it('复制模式重新生成编码，不沿用 source-copy', async () => {
    const wrapper = mountModal({ mode: 'copy', role: viewerRole })
    await wrapper.vm.$nextTick()

    const code = (wrapper.findAll('.ant-input')[0].element as HTMLInputElement).value
    const name = (wrapper.findAll('.ant-input')[1].element as HTMLInputElement).value

    expect(name).toBe('只读用户（副本）')
    expect(code).not.toBe('viewer-copy')
    expect(code).toMatch(/^role-[a-z0-9]{6}$/)
  })

  it('名称超过 50 字符时不提交', async () => {
    const wrapper = mountModal()
    await wrapper.findAll('.ant-input')[1].setValue('a'.repeat(51))
    await saveButton(wrapper)!.trigger('click')

    expect(wrapper.emitted('submit')).toBeUndefined()
  })
})

describe('RoleEditorModal 矩阵批量操作', () => {
  it('菜单列头全选 / 取消全选、清空全部', async () => {
    const wrapper = mountModal()
    const headerChecks = wrapper.findAll('thead input[type="checkbox"]')
    const menuHeader = headerChecks[0]

    await menuHeader.setValue(true)
    await wrapper.vm.$nextTick()

    const rowMenuChecks = wrapper
      .findAll('tbody tr[data-row-key]')
      .map((row) => row.findAll('input[type="checkbox"]')[0])
    expect(rowMenuChecks.every((input) => (input.element as HTMLInputElement).checked)).toBe(true)

    await menuHeader.setValue(false)
    await wrapper.vm.$nextTick()
    expect(rowMenuChecks.every((input) => !(input.element as HTMLInputElement).checked)).toBe(true)
  })

  it('动作列头批量勾选支持该动作的菜单，反选与清空生效', async () => {
    const wrapper = mountModal()
    const actionHeaders = wrapper.findAll('thead input[type="checkbox"]')
    // 第 0 个是菜单列头，第 1 个是 view 动作列头
    await actionHeaders[1].setValue(true)
    await wrapper.vm.$nextTick()

    const usersRow = wrapper.findAll('tbody tr').find((row) => row.text().includes('用户管理'))!
    const usersChecks = usersRow.findAll('input[type="checkbox"]')
    expect((usersChecks[0].element as HTMLInputElement).checked).toBe(true)
    expect((usersChecks[1].element as HTMLInputElement).checked).toBe(true)

    const invert = wrapper.findAll('button').find((button) => button.text().includes('反选菜单'))!
    await invert.trigger('click')
    await wrapper.vm.$nextTick()
    expect((usersChecks[0].element as HTMLInputElement).checked).toBe(false)

    const clear = wrapper.findAll('button').find((button) => button.text().includes('清空全部'))!
    await clear.trigger('click')
    await wrapper.vm.$nextTick()
    expect(
      wrapper
        .findAll('tbody input[type="checkbox"]')
        .every((input) => !(input.element as HTMLInputElement).checked),
    ).toBe(true)
  })

  it('动作复选框带 aria-label，禁用时给出原因', async () => {
    const wrapper = mountModal()
    const usersRow = wrapper.findAll('tbody tr').find((row) => row.text().includes('用户管理'))!
    const actionCheckbox = usersRow.findAll('.ant-checkbox-wrapper')[3]

    expect(actionCheckbox.attributes('aria-label')).toContain('用户管理')
    // 第 3 个动作是 edit（view / add / edit / delete / batchDelete）
    expect(usersRow.findAll('span[title]')[2].attributes('title')).toBe('请先勾选该菜单')
    // 菜单不支持的动作（system.roles 没有 view）给出不支持提示
    const systemRow = wrapper.findAll('tbody tr').find((row) => row.text().includes('角色管理'))!
    expect(systemRow.findAll('span[title]')[0].attributes('title')).toBe('该菜单不支持此动作')
  })
})
