// @vitest-environment jsdom
/**
 * 圆形主题扩散：坐标捕获、降级路径、VTA 分支。
 *
 * jsdom 默认没有 startViewTransition，需要在用例里按需注入，
 * 用来分别验证「支持」与「不支持」两条路径。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const originalMatchMedia = window.matchMedia
const VTA = 'startViewTransition'

/** 注入一个可观察的 View Transitions API，返回它的 spy */
function installVta() {
  const start = vi.fn((callback: () => void | Promise<void>) => {
    void callback()
    return {
      finished: Promise.resolve(),
      ready: Promise.resolve(),
      updateCallbackDone: Promise.resolve(),
      skipTransition() {},
    }
  })
  Object.defineProperty(document, VTA, { configurable: true, value: start })
  return start
}

/** 移除注入的 API，回到「不支持」状态 */
function removeVta() {
  Reflect.deleteProperty(document, VTA)
}

/** 让 matchMedia 对「减少动效」查询返回 true */
function mockReduceMotion() {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('reduce'),
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return false
    },
  })) as unknown as typeof window.matchMedia
}

async function loadSpotlight() {
  vi.resetModules()
  return import('@/composables/spotlight')
}

beforeEach(() => {
  localStorage.clear()
  window.matchMedia = originalMatchMedia
  removeVta()
})

describe('useSpotlight', () => {
  it('captureOrigin 记录点击坐标', async () => {
    const { useSpotlight } = await loadSpotlight()
    const spotlight = useSpotlight()

    spotlight.captureOrigin(300, 200)

    expect(spotlight.origin.value).toEqual({ x: 300, y: 200 })
  })

  it('目标与当前一致时直接返回，不清空状态之外的任何东西', async () => {
    const { useSpotlight } = await loadSpotlight()
    const { useDarkMode } = await import('@/composables/theme')
    const spotlight = useSpotlight()
    const mode = useDarkMode()

    spotlight.captureOrigin(10, 10)
    const transition = spotlight.switchThemeWithSpotlight('light')

    expect(transition).toBeUndefined()
    expect(spotlight.origin.value).toBeNull()
    expect(mode.darkMode.value).toBe('light')
  })

  it('不支持 View Transitions 时直接切换', async () => {
    const { useSpotlight } = await loadSpotlight()
    const { useDarkMode } = await import('@/composables/theme')
    const spotlight = useSpotlight()
    const mode = useDarkMode()

    spotlight.captureOrigin(10, 10)
    spotlight.switchThemeWithSpotlight('dark')

    expect(mode.darkMode.value).toBe('dark')
    expect(spotlight.origin.value).toBeNull()
  })

  it('没有点击坐标时直接切换，不调用动画', async () => {
    const start = installVta()
    const { useSpotlight } = await loadSpotlight()
    const { useDarkMode } = await import('@/composables/theme')
    const spotlight = useSpotlight()

    spotlight.switchThemeWithSpotlight('dark')

    expect(start).not.toHaveBeenCalled()
    expect(useDarkMode().darkMode.value).toBe('dark')
  })

  it('支持 VTA 且有坐标时写入扩散参数并启动过渡', async () => {
    const start = installVta()
    const { useSpotlight } = await loadSpotlight()
    const spotlight = useSpotlight()

    spotlight.captureOrigin(300, 200)
    spotlight.switchThemeWithSpotlight('dark')

    const style = document.documentElement.style

    expect(style.getPropertyValue('--theme-reveal-x')).toBe('300px')
    expect(style.getPropertyValue('--theme-reveal-y')).toBe('200px')
    // 半径按视口对角计算，只需确认是合法的大于 0 的 px 值
    expect(Number.parseInt(style.getPropertyValue('--theme-reveal-r'), 10)).toBeGreaterThan(0)
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('用户偏好减少动效时降级为直接切换', async () => {
    const start = installVta()
    mockReduceMotion()
    const { useSpotlight } = await loadSpotlight()
    const { useDarkMode } = await import('@/composables/theme')
    const spotlight = useSpotlight()

    spotlight.captureOrigin(10, 10)
    spotlight.switchThemeWithSpotlight('dark')

    expect(start).not.toHaveBeenCalled()
    expect(useDarkMode().darkMode.value).toBe('dark')
  })
})
