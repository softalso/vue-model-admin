/**
 * 测试环境补桩。
 *
 * jsdom 不实现以下几种浏览器 API，而 antdv-next（表格 / 下拉 / 弹层）会直接调用，
 * 缺一个就抛错。集中在这里补，避免每个用例各写一遍。
 *
 * node 环境（默认）下没有 window，整段跳过，不影响纯逻辑用例。
 */
import { enableAutoUnmount } from '@vue/test-utils'
import { afterEach } from 'vitest'

// 组件测试自动卸载（当前无组件用例时为空操作），避免 wrapper/DOM 跨用例残留
enableAutoUnmount(afterEach)

// 清理主题扩散用例写入 <html> 的临时变量，避免跨用例串联
afterEach(() => {
  if (typeof document === 'undefined') return
  const style = document.documentElement.style
  style.removeProperty('--theme-reveal-x')
  style.removeProperty('--theme-reveal-y')
  style.removeProperty('--theme-reveal-r')
})

if (typeof window !== 'undefined') {
  if (!('ResizeObserver' in globalThis)) {
    class ResizeObserverStub {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver
  }

  if (!('IntersectionObserver' in globalThis)) {
    class IntersectionObserverStub {
      readonly root = null
      readonly rootMargin = ''
      readonly thresholds = []
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }
    globalThis.IntersectionObserver =
      IntersectionObserverStub as unknown as typeof IntersectionObserver
  }

  if (!window.matchMedia) {
    window.matchMedia = ((query: string) => ({
      matches: false,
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

  window.scrollTo = (() => {}) as typeof window.scrollTo
}
