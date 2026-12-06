// @vitest-environment jsdom
/**
 * 菜单过滤单测：菜单叶子按当前角色的 MenuKey 过滤，空分组与空 /models 自动隐藏。
 * 需要 jsdom：useAppMenu 依赖 useRoute / useI18n，通过挂载探针组件验证。
 */
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it } from 'vitest'

import { useAppMenu, type AppMenuNode } from '@/c/layout/useMenu'
import { i18n } from '@/locales'
import type { MenuKey } from '@/types/menu'

import { createAuthPinia, type AuthFixtureOptions } from '../helpers/auth'

/** 挂载一个只暴露 useAppMenu 返回值的最小组件 */
async function mountMenu(options: AuthFixtureOptions = {}) {
  const pinia = createAuthPinia(options)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', name: 'menu-probe', component: { template: '<div />' } }],
  })
  await router.push('/')
  await router.isReady()

  const Probe = defineComponent({
    setup(_, { expose }) {
      expose({ menu: useAppMenu() })
      return () => h('div')
    },
  })

  const wrapper = mount(Probe, { global: { plugins: [i18n, router, pinia] } })
  return (wrapper.vm as unknown as { menu: ReturnType<typeof useAppMenu> }).menu
}

/** 展平菜单树节点 key（含分组与父节点） */
function keysOf(nodes: AppMenuNode[]): string[] {
  return nodes.flatMap((node) => [node.key, ...(node.children ? keysOf(node.children) : [])])
}

const ALL_MODEL_PATHS = [
  '/models/users',
  '/models/orders',
  '/models/products',
  '/models/contacts',
  '/models/articles',
  '/models/invoices',
  '/models/tasks',
  '/models/logs',
]

describe('useAppMenu 菜单过滤', () => {
  it('拥有全部菜单键时展示全部模型入口与分组', async () => {
    const { menuTree } = await mountMenu()
    const keys = keysOf(menuTree.value)

    expect(keys).toEqual(expect.arrayContaining(['/', '/about', '/models', ...ALL_MODEL_PATHS]))
    expect(keys).toEqual(
      expect.arrayContaining([
        'models-group-trade',
        'models-group-product',
        'models-group-collab',
        'models-group-ops',
      ]),
    )
    // 系统角色管理入口跟随 MenuKey 出现
    expect(keys).toEqual(expect.arrayContaining(['system-group', '/system/roles']))
  })

  it('缺少菜单键时隐藏对应叶子，空分组随之消失', async () => {
    const menus: MenuKey[] = ['model.users', 'model.orders']
    const { menuTree } = await mountMenu({ menus })
    const keys = keysOf(menuTree.value)

    expect(keys).toEqual(expect.arrayContaining(['/', '/about', '/models']))
    expect(keys).toEqual(expect.arrayContaining(['/models/users', '/models/orders']))
    expect(keys).not.toContain('/models/products')
    expect(keys).not.toContain('/models/logs')
    // 商品域 / 运营域分组内没有可见叶子 → 整组隐藏
    expect(keys).not.toContain('models-group-product')
    expect(keys).not.toContain('models-group-ops')
    // 未授予 system.roles 时系统分组整体隐藏
    expect(keys).not.toContain('system-group')
    expect(keys).not.toContain('/system/roles')
  })

  it('没有任何模型菜单键时 /models 节点整体隐藏，系统页保留', async () => {
    const { menuTree } = await mountMenu({ menus: [] })
    const keys = keysOf(menuTree.value)

    expect(keys).toEqual(['/', '/about'])
  })
})
