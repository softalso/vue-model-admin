/**
 * 防自锁纯函数：角色能力提取与操作前后对比。
 */
import { describe, expect, it } from 'vitest'

import { assessRoleChange, canManageRoles, roleCapabilities } from '@/modules/system/roles/lockout'

const manager = {
  menus: ['system.roles', 'model.users'],
  permissions: ['system.roles:add', 'system.roles:edit', 'system.roles:delete', 'model.users:view'],
}

describe('角色管理能力', () => {
  it('菜单 + 至少一个管理动作才视为可管理角色', () => {
    expect(canManageRoles(manager)).toBe(true)
    expect(canManageRoles({ menus: ['system.roles'], permissions: [] })).toBe(false)
    expect(canManageRoles({ menus: [], permissions: ['system.roles:edit'] })).toBe(false)
  })

  it('只提取角色管理菜单与动作', () => {
    expect(roleCapabilities(manager)).toEqual({
      menu: true,
      actions: ['add', 'edit', 'delete'],
    })
  })
})

describe('操作前后对比', () => {
  it('移除菜单时列出失去的菜单与动作', () => {
    const assessment = assessRoleChange(manager, {
      menus: ['model.users'],
      permissions: ['model.users:view'],
    })

    expect(assessment.canManageAfter).toBe(false)
    expect(assessment.lostMenus).toEqual(['system.roles'])
    expect(assessment.lostActions).toEqual(['add', 'edit', 'delete'])
    expect(assessment.shouldConfirm).toBe(true)
  })

  it('仅移除部分动作时仍提示，但可管理能力保留', () => {
    const assessment = assessRoleChange(manager, {
      menus: ['system.roles', 'model.users'],
      permissions: ['system.roles:edit', 'model.users:view'],
    })

    expect(assessment.canManageAfter).toBe(true)
    expect(assessment.lostMenus).toEqual([])
    expect(assessment.lostActions).toEqual(['add', 'delete'])
    expect(assessment.shouldConfirm).toBe(true)
  })

  it('增加权限或原本就无管理能力时不触发确认', () => {
    expect(
      assessRoleChange(
        { menus: ['model.users'], permissions: [] },
        { menus: ['system.roles', 'model.users'], permissions: ['system.roles:edit'] },
      ).shouldConfirm,
    ).toBe(false)

    expect(
      assessRoleChange({ menus: ['model.users'], permissions: [] }, { menus: [], permissions: [] })
        .shouldConfirm,
    ).toBe(false)
  })
})
