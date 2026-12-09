/**
 * 权限封装：usePermission 读取登录态并按资源级动作码判定。
 */
import { describe, expect, it } from 'vitest'

import { usePermission } from '@/composables/usePermission'

import { createAuthPinia } from '../helpers/auth'

describe('usePermission', () => {
  it('默认管理员可访问菜单并拥有动作', () => {
    createAuthPinia()
    const { can, canMenu, canAny, canAll } = usePermission()

    expect(canMenu('system.roles')).toBe(true)
    expect(can('edit', 'system.roles')).toBe(true)
    expect(canAny(['import', 'export'], 'model.users')).toBe(false)
    expect(canAll(['view', 'add'], 'system.roles')).toBe(false)
  })

  it('只读权限下动作判定为 false，菜单仍可访问', () => {
    createAuthPinia({ permissions: ['model.users:view'] })
    const { can, canMenu } = usePermission()

    expect(canMenu('model.users')).toBe(true)
    expect(can('view', 'model.users')).toBe(true)
    expect(can('edit', 'model.users')).toBe(false)
  })
})
