// @vitest-environment jsdom
/**
 * 多页签状态（CQ-07）：
 * - 上限 12，首页固定置顶并占 1 个名额，超限淘汰最旧的非首页标签；
 * - 首页不可关闭；关闭激活标签时优先跳右侧，其次左侧；
 * - 同路径重复打开不新增，仅就地更新标题。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { effectScope, nextTick, reactive, type EffectScope } from 'vue'

import { useAppTabs } from '@/components/layout/useTabs'

const mocks = vi.hoisted(() => ({
  route: { path: '/', fullPath: '/', meta: {} as { titleKey?: string } },
  push: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ push: mocks.push }),
}))

let scope: EffectScope

beforeEach(() => {
  mocks.route = reactive({ path: '/', fullPath: '/', meta: { titleKey: 'nav.home' } })
  mocks.push.mockReset()
  scope = effectScope()
})

afterEach(() => {
  scope.stop()
})

/** 在独立 effectScope 中创建实例，用例结束后统一停止 watcher */
function bindTabs() {
  let tabs!: ReturnType<typeof useAppTabs>
  scope.run(() => {
    tabs = useAppTabs()
  })
  return tabs
}

/** 模拟路由跳转：更新 path/fullPath/meta 并等待 watcher 刷新 */
async function open(path: string, titleKey = 'nav.page') {
  mocks.route.path = path
  mocks.route.fullPath = path
  mocks.route.meta = { titleKey }
  await nextTick()
}

describe('useAppTabs 页签上限（CQ-07）', () => {
  it('初始仅首页，且首页不可关闭', () => {
    const { tabs, isClosable } = bindTabs()

    expect(tabs.value.map((tab) => tab.key)).toEqual(['/'])
    expect(isClosable(tabs.value[0])).toBe(false)
    expect(isClosable({ key: '/users', titleKey: 'nav.users' })).toBe(true)
  })

  it('连续打开 13 个页面后首页仍在首位，被淘汰的是最旧的非首页标签', async () => {
    const { tabs } = bindTabs()

    for (let i = 1; i <= 13; i += 1) {
      await open(`/page${i}`)
    }

    expect(tabs.value).toHaveLength(12)
    expect(tabs.value[0].key).toBe('/')
    expect(tabs.value.map((tab) => tab.key)).toEqual([
      '/',
      ...Array.from({ length: 11 }, (_, index) => `/page${index + 3}`),
    ])
  })

  it('打开 20 个页面后标签数稳定为 12，只保留最近 11 个非首页标签', async () => {
    const { tabs } = bindTabs()

    for (let i = 1; i <= 20; i += 1) {
      await open(`/page${i}`)
    }

    expect(tabs.value).toHaveLength(12)
    expect(tabs.value[0].key).toBe('/')
    expect(tabs.value.map((tab) => tab.key)).toEqual([
      '/',
      ...Array.from({ length: 11 }, (_, index) => `/page${index + 10}`),
    ])
  })

  it('重复打开同一路径不新增标签，只更新标题', async () => {
    const { tabs } = bindTabs()

    await open('/a', 'nav.a')
    await open('/b', 'nav.b')
    await open('/a', 'nav.a2')

    expect(tabs.value.map((tab) => tab.key)).toEqual(['/', '/a', '/b'])
    expect(tabs.value.find((tab) => tab.key === '/a')?.titleKey).toBe('nav.a2')
  })

  it('首页不可关闭', async () => {
    const { tabs, closeTab } = bindTabs()
    await open('/a')

    closeTab('/')

    expect(tabs.value.map((tab) => tab.key)).toEqual(['/', '/a'])
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('关闭激活标签时优先跳到右侧邻居', async () => {
    const { tabs, activeKey, closeTab } = bindTabs()
    await open('/a')
    await open('/b')
    await open('/c')
    await open('/b')

    expect(activeKey.value).toBe('/b')

    closeTab('/b')

    expect(tabs.value.map((tab) => tab.key)).toEqual(['/', '/a', '/c'])
    expect(mocks.push).toHaveBeenCalledWith('/c')
  })

  it('右侧无邻居时跳到左侧邻居', async () => {
    const { activeKey, closeTab } = bindTabs()
    await open('/a')
    await open('/b')
    await open('/c')

    expect(activeKey.value).toBe('/c')

    closeTab('/c')

    expect(mocks.push).toHaveBeenCalledWith('/b')
  })

  it('关闭非激活标签不跳转', async () => {
    const { tabs, closeTab } = bindTabs()
    await open('/a')
    await open('/b')

    closeTab('/a')

    expect(tabs.value.map((tab) => tab.key)).toEqual(['/', '/b'])
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('closeWhere 批量关闭匹配页签，首页不受影响且不跳转', async () => {
    const { tabs, closeWhere } = bindTabs()
    await open('/a')
    await open('/b')
    await open('/c')

    closeWhere((key) => key === '/a' || key === '/c')

    expect(tabs.value.map((tab) => tab.key)).toEqual(['/', '/b'])
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('首页被外部移除时按现有顺序补回首位', async () => {
    const { tabs } = bindTabs()
    tabs.value = [{ key: '/a', titleKey: 'nav.a' }]

    await open('/b')

    expect(tabs.value.map((tab) => tab.key)).toEqual(['/', '/a', '/b'])
  })
})
