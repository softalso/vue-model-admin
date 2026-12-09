// @vitest-environment jsdom
/**
 * 前端资源注册表 ↔ Mock 能力声明契约：
 * 菜单键集合必须完全一致，避免两端漂移；
 * 动作能力由服务端声明，前端不重复维护。
 * 资源注册表会引入图标组件，因此本文件显式使用 jsdom。
 */
import { describe, expect, it } from 'vitest'

import { ALL_RESOURCE_KEYS } from '@/config/resources'
import { ALL_MENU_KEYS } from '../../mock/capabilities.ts'

describe('资源注册表与 Mock 能力声明', () => {
  it('菜单键集合一致', () => {
    expect([...ALL_RESOURCE_KEYS].sort()).toEqual([...ALL_MENU_KEYS].sort())
  })
})
