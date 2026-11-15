import type { DarkMode } from './theme'
import { useDarkMode } from './theme'

/**
 * 圆形主题扩散切换：以最近一次点击位置为圆心，用 View Transitions API 捕获
 * 主题切换前后两帧，新帧以 clip-path: circle() 从 0 半径扩到覆盖整个视口。
 *
 * - 不支持 startViewTransition 的浏览器：直接切换，无动画。
 * - prefers-reduced-motion 开启：直接切换，尊重系统减少动效偏好。
 * - 主题变量（--theme-reveal-*）挂在 <html> 上，style.css 的 theme-reveal 动画读取。
 */
export function useSpotlight() {
  const { darkMode } = useDarkMode()

  /** 最近一次主题切换入口处的点击坐标（Segmented 容器 pointerdown 捕获） */
  const origin = ref<{ x: number; y: number } | null>(null)

  /** 捕获点击坐标，供下一次切换作为扩散圆心 */
  function captureOrigin(clientX: number, clientY: number) {
    origin.value = { x: clientX, y: clientY }
  }

  /** 以点击点为圆心、覆盖整个视口所需的最小圆半径 */
  function coverRadius(x: number, y: number) {
    const { innerWidth: w, innerHeight: h } = window
    return Math.ceil(Math.hypot(Math.max(x, w - x), Math.max(y, h - y)))
  }

  /** 以点击点为中心圆形扩散切换主题；能力不足或目标未变时直接切换 */
  function switchThemeWithSpotlight(next: DarkMode) {
    const point = origin.value
    origin.value = null

    // 目标与当前一致：无需动画
    if (darkMode.value === next) return

    const supportsVta = typeof document !== 'undefined' && 'startViewTransition' in document
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // 降级：无 VTA / 用户偏好减弱动效 / 没拿到点击坐标 → 直接切换
    if (!supportsVta || reduceMotion || !point) {
      darkMode.value = next
      return
    }

    const { x, y } = point
    document.documentElement.style.setProperty('--theme-reveal-x', `${x}px`)
    document.documentElement.style.setProperty('--theme-reveal-y', `${y}px`)
    document.documentElement.style.setProperty('--theme-reveal-r', `${coverRadius(x, y)}px`)

    // 切换落在 new 帧里：antd token 与 <html> 的 class 变化都在此兑现，
    // await nextTick 确保 DOM 更新后 VTA 才捕获新旧两帧
    const transition = document.startViewTransition(async () => {
      darkMode.value = next
      await nextTick()
    })

    return transition
  }

  return { origin, captureOrigin, switchThemeWithSpotlight }
}
