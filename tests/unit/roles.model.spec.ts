/**
 * 权限矩阵纯函数单测：矩阵勾选与资源级动作码必须始终一致。
 */
import { describe, expect, it } from 'vitest'

import {
  hasPermissionCode,
  matrixActionColumns,
  matrixRows,
  parsePermissionCode,
  permissionCode,
  ROLE_CODE_PATTERN,
  suggestRoleCode,
  withPermission,
  withoutMenuPermissions,
} from '@/modules/system/roles/matrix'
import type { RoleMeta } from '@/modules/system/roles/types'

const meta: RoleMeta = {
  menus: [
    { key: 'model.users', actions: ['add', 'edit', 'delete', 'view', 'batchDelete'] },
    { key: 'model.orders', actions: ['add', 'edit', 'view'] },
    { key: 'system.roles', actions: ['view', 'add', 'edit', 'delete'] },
  ],
}

describe('权限码拼装', () => {
  it('菜单 + 动作拼成资源级动作码并可反解', () => {
    expect(permissionCode('model.users', 'edit')).toBe('model.users:edit')
    expect(parsePermissionCode('model.users:edit')).toEqual({
      menuKey: 'model.users',
      action: 'edit',
    })
    expect(parsePermissionCode('invalid')).toBeNull()
    expect(parsePermissionCode(':edit')).toBeNull()
  })

  it('勾选 / 取消动作不修改入参', () => {
    const original = ['model.users:view']

    expect(withPermission(original, 'model.users', 'edit', true)).toEqual([
      'model.users:view',
      'model.users:edit',
    ])
    expect(withPermission(original, 'model.users', 'view', false)).toEqual([])
    expect(original).toEqual(['model.users:view'])
  })

  it('取消菜单时同步移除该菜单的所有动作', () => {
    const permissions = ['model.users:view', 'model.orders:view', 'system.roles:view']

    expect(withoutMenuPermissions(permissions, 'model.orders')).toEqual([
      'model.users:view',
      'system.roles:view',
    ])
    expect(hasPermissionCode(permissions, 'model.orders', 'view')).toBe(true)
    expect(hasPermissionCode(permissions, 'model.orders', 'edit')).toBe(false)
  })
})

describe('矩阵元数据', () => {
  it('矩阵行按 meta 顺序展开，动作列取并集并按稳定顺序排列', () => {
    expect(matrixRows(meta).map((row) => row.key)).toEqual([
      'model.users',
      'model.orders',
      'system.roles',
    ])
    // view/add/edit/delete 优先，batchDelete 靠后
    expect(matrixActionColumns(meta)).toEqual(['view', 'add', 'edit', 'delete', 'batchDelete'])
  })

  it('meta 为空时返回空矩阵', () => {
    expect(matrixRows(null)).toEqual([])
    expect(matrixActionColumns(null)).toEqual([])
  })
})

describe('角色编码建议', () => {
  it('ASCII 名称转 kebab-case', () => {
    expect(suggestRoleCode('Finance Manager')).toBe('finance-manager')
    expect(suggestRoleCode('Ops_Lead')).toBe('ops-lead')
  })

  it('数字开头补 role- 前缀，中文回退随机编码，长度不超过 32', () => {
    expect(suggestRoleCode('123')).toBe('role-123')
    expect(suggestRoleCode('权限管理员')).toMatch(/^role-[a-z0-9]{6}$/)
    expect(suggestRoleCode('a'.repeat(40))).toHaveLength(32)
  })

  it('编码格式与服务端一致', () => {
    expect(ROLE_CODE_PATTERN.test('finance-manager')).toBe(true)
    expect(ROLE_CODE_PATTERN.test('a')).toBe(false)
    expect(ROLE_CODE_PATTERN.test('1abc')).toBe(false)
    expect(ROLE_CODE_PATTERN.test('Upper')).toBe(false)
  })
})
