// @vitest-environment jsdom
/**
 * 主题与 design token：
 * - useDarkMode：light / dark / auto 三态、系统跟随、持久化
 * - useGlobalToken：跨组件共享的 token 容器
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const originalMatchMedia = window.matchMedia

/** 让 useColorMode 感知到系统深色（query 含 dark 时返回 matches） */
function mockSystemDark(dark: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: dark && query.includes('dark'),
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

beforeEach(() => {
  localStorage.clear()
  window.matchMedia = originalMatchMedia
})

describe('useDarkMode', () => {
  it('默认浅色', async () => {
    vi.resetModules()
    const { useDarkMode } = await import('@/composables/theme')
    const mode = useDarkMode()

    expect(mode.darkMode.value).toBe('light')
    expect(mode.isDark.value).toBe(false)
  })

  it('toggleDark 无参时在明暗之间切换', async () => {
    vi.resetModules()
    const { useDarkMode } = await import('@/composables/theme')
    const mode = useDarkMode()

    mode.toggleDark()
    expect(mode.darkMode.value).toBe('dark')
    expect(mode.isDark.value).toBe(true)

    mode.toggleDark()
    expect(mode.darkMode.value).toBe('light')
    expect(mode.isDark.value).toBe(false)
  })

  it('toggleDark(value) 显式指定目标', async () => {
    vi.resetModules()
    const { useDarkMode } = await import('@/composables/theme')
    const mode = useDarkMode()

    mode.toggleDark(true)
    expect(mode.darkMode.value).toBe('dark')

    mode.toggleDark(true)
    expect(mode.darkMode.value).toBe('dark')

    mode.toggleDark(false)
    expect(mode.darkMode.value).toBe('light')
  })

  it('auto 时跟随系统深色', async () => {
    mockSystemDark(true)
    vi.resetModules()
    const { useDarkMode } = await import('@/composables/theme')
    const mode = useDarkMode()

    mode.darkMode.value = 'auto'

    expect(mode.isDark.value).toBe(true)
  })

  it('auto 时跟随系统浅色', async () => {
    mockSystemDark(false)
    vi.resetModules()
    const { useDarkMode } = await import('@/composables/theme')
    const mode = useDarkMode()

    mode.darkMode.value = 'auto'

    expect(mode.isDark.value).toBe(false)
  })

  it('切换结果持久化到 localStorage', async () => {
    vi.resetModules()
    const { useDarkMode } = await import('@/composables/theme')

    useDarkMode().toggleDark(true)

    // useStorage 的写入经过 watcher，落在下一个 tick，需等待而非同步断言
    await vi.waitFor(() => {
      expect(localStorage.getItem('app-color-scheme')).toContain('dark')
    })
  })

  it('多次调用共享同一份状态（createGlobalState）', async () => {
    vi.resetModules()
    const { useDarkMode } = await import('@/composables/theme')

    useDarkMode().toggleDark(true)

    expect(useDarkMode().darkMode.value).toBe('dark')
  })
})

describe('useGlobalToken', () => {
  it('返回共享容器，初始为空，写入后其它引用可见', async () => {
    vi.resetModules()
    const { useGlobalToken } = await import('@/composables/token')
    const a = useGlobalToken()
    const b = useGlobalToken()

    expect(a).toBe(b)
    expect(a.token.value).toBeUndefined()

    a.token.value = { colorPrimary: '#000' } as never

    expect(b.token.value).toEqual({ colorPrimary: '#000' })
  })
})
