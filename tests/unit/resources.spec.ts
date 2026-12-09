/**
 * 资源注册表：派生结果与启动校验。
 */
import { describe, expect, it } from 'vitest'

import {
  ALL_RESOURCE_KEYS,
  MODEL_RESOURCES,
  RESOURCES,
  RESOURCE_GROUPS,
  resourceByKey,
  resourceGroupByKey,
  validateResources,
} from '@/config/resources'
import { messages as enUS } from '@/locales/en-US'
import { messages as zhCN } from '@/locales/zh-CN'
import { ALL_MENU_KEYS } from '@/types/menu'

describe('资源注册表派生', () => {
  it('MenuKey 完全来自注册表', () => {
    expect(ALL_MENU_KEYS).toEqual(ALL_RESOURCE_KEYS)
    expect(ALL_MENU_KEYS).toEqual(RESOURCES.map((resource) => resource.key))
  })

  it('模型资源路径与菜单分组引用有效', () => {
    expect(MODEL_RESOURCES.map((resource) => resource.path)).toEqual([
      '/models/users',
      '/models/orders',
      '/models/products',
      '/models/contacts',
      '/models/articles',
      '/models/invoices',
      '/models/tasks',
      '/models/logs',
    ])
    for (const resource of RESOURCES) {
      expect(resourceGroupByKey(resource.groupKey)).toBeTruthy()
    }
    expect(resourceByKey('system.roles')?.titleKey).toBe('system.roles.title')
  })

  it('分组 key 稳定（菜单测试依赖）', () => {
    expect(RESOURCE_GROUPS.map((group) => group.key)).toEqual([
      'models-group-trade',
      'models-group-product',
      'models-group-collab',
      'models-group-ops',
      'system-group',
    ])
  })
})

describe('启动校验', () => {
  it('中英文文案齐全时无问题', () => {
    expect(validateResources([zhCN, enUS])).toEqual([])
  })
})
