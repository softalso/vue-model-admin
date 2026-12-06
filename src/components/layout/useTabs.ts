// 手动引入 vue-router composable（与 AppLogo/Home 等文件风格一致）；
// ref/computed/watch 走 unplugin-auto-import（types/auto-imports.d.ts），此处不重复导入
import { useRoute, useRouter, type Router } from 'vue-router'

/** 一个打开的页面标签：key 即路由路径（菜单/面包屑/标签三处同源） */
export interface AppTab {
  key: string
  titleKey: string
}

/** 首页固定置顶，不可关闭 */
const HOME_TAB: AppTab = { key: '/', titleKey: 'nav.home' }

/** 防标签无限堆积：超过上限淘汰最旧（首页除外） */
const MAX_TABS = 12

/**
 * 多页签状态：打开过的路由按 TITLE_KEY 去重入栈。
 * - 首页固定显示，其余标签可关闭；
 * - 关闭当前激活标签时跳到相邻（优先右边，其次前一个）；
 * - 路由变化自动同步激活态与标题。
 */
export function useAppTabs() {
  const route = useRoute()
  const router: Router = useRouter()

  const tabs = ref<AppTab[]>([{ ...HOME_TAB }])
  /** 当前激活路径（= route.path，与菜单 selectedKeys 一致） */
  const activeKey = computed(() => route.path)

  watch(
    () => route.fullPath,
    () => {
      const titleKey = (route.meta as { titleKey?: string } | undefined)?.titleKey
      if (!titleKey) return
      const key = route.path
      const existing = tabs.value.find((tab) => tab.key === key)
      if (existing) {
        // 同一路径标题 key 变了（理论上不会），就地更新
        if (existing.titleKey !== titleKey) existing.titleKey = titleKey
      } else {
        // 首页固定置顶并占 1 个名额，其余只保留最近 MAX_TABS - 1 个（CQ-07）；
        // 首页缺失时（如外部直接改写 tabs）按现有顺序补回首位。
        const home = tabs.value.find((tab) => tab.key === HOME_TAB.key) ?? { ...HOME_TAB }
        const rest = [
          ...tabs.value.filter((tab) => tab.key !== HOME_TAB.key),
          { key, titleKey },
        ].slice(-(MAX_TABS - 1))
        tabs.value = [home, ...rest]
      }
    },
    { immediate: true },
  )

  /** 关闭指定标签；首页不可关。关闭激活标签时跳到相邻标签 */
  function closeTab(key: string) {
    if (key === HOME_TAB.key) return
    const idx = tabs.value.findIndex((tab) => tab.key === key)
    if (idx < 0) return
    const closingActive = key === activeKey.value
    const next = tabs.value.filter((tab) => tab.key !== key)
    tabs.value = next
    if (closingActive && next.length) {
      const fallback = next[idx] ?? next[idx - 1]
      router.push(fallback.key)
    }
  }

  /** 标签是否可关闭（首页固定） */
  function isClosable(tab: AppTab) {
    return tab.key !== HOME_TAB.key
  }

  /**
   * 批量关闭满足条件的页签（权限收窄后清理无权页签）。
   * 不主动跳转：当前路由失效由布局层统一 replace 到 /forbidden，避免与守卫竞争。
   */
  function closeWhere(predicate: (key: string) => boolean): void {
    const next = tabs.value.filter((tab) => tab.key === HOME_TAB.key || !predicate(tab.key))
    if (next.length !== tabs.value.length) tabs.value = next
  }

  return { tabs, activeKey, closeTab, isClosable, closeWhere }
}
