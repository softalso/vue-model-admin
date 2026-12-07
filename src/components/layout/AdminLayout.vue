<template>
  <a-layout class="relative min-h-screen">
    <!-- 左栏：fixed 锚定视口高，滚动不露底、背景不断层 -->
    <a-layout-sider
      v-model:collapsed="collapsed"
      :width="SIDER_WIDTH"
      :collapsed-width="SIDER_COLLAPSED_WIDTH"
      collapsible
      breakpoint="lg"
      :trigger="null"
      class="!fixed inset-y-0 left-0 z-20 overflow-y-auto !bg-ant-container"
    >
      <AppLogo :collapsed="collapsed" />
      <a-menu
        mode="inline"
        :selected-keys="[route.path]"
        :items="menuItems"
        class="!border-e-0 !bg-transparent"
        @click="onMenuClick"
      >
        <!-- 图标统一经 iconRender 渲染：items 里只放 key/label，图标按 key 映射；
             收起态（inline-collapsed）antd 据此只保留图标、不显示标题首字 -->
        <template #iconRender="renderCtx">
          <component :is="renderMenuIcon(renderCtx)" />
        </template>
      </a-menu>
    </a-layout-sider>

    <!-- 右侧：整体右移给 fixed 左栏腾位，自身作为滚动容器（独立 h-screen） -->
    <a-layout
      class="h-screen min-h-0 min-w-0 overflow-y-auto transition-[margin] duration-200"
      :style="{ marginLeft: `${collapsed ? SIDER_COLLAPSED_WIDTH : SIDER_WIDTH}px` }"
    >
      <a-layout-header
        class="sticky top-0 z-10 flex h-16 items-center justify-between gap-3 border-b border-ant-border !bg-ant-container !px-4"
      >
        <div class="flex min-w-0 items-center gap-2">
          <a-button
            type="text"
            class="!h-8 !w-8"
            :aria-label="t('common.collapseMenu')"
            @click="collapsed = !collapsed"
          >
            <template #icon>
              <svg
                viewBox="0 0 16 16"
                class="h-4 w-4 text-ant-text"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
              >
                <line x1="2" y1="3.5" x2="14" y2="3.5" />
                <line x1="2" y1="8" x2="14" y2="8" />
                <line x1="2" y1="12.5" x2="14" y2="12.5" />
              </svg>
            </template>
          </a-button>
          <AppBreadcrumb />
        </div>
        <div class="flex shrink-0 items-center gap-3">
          <!-- pointerdown 记录点击坐标，change 触发圆形扩散切换 -->
          <div @pointerdown="onThemePointerDown">
            <a-segmented
              :value="darkMode"
              :options="themeModeOptions"
              size="medium"
              :aria-label="t('common.themeLabel')"
              @change="onThemeChange"
            />
          </div>
          <a-select
            :value="locale"
            :options="localeOptions"
            size="medium"
            class="w-24"
            :aria-label="t('common.langLabel')"
            @change="onLocaleChange"
          />
          <AppUserMenu />
        </div>
      </a-layout-header>
      <AppTabs />
      <a-layout-content class="min-h-0 p-6">
        <RouterView />
      </a-layout-content>
    </a-layout>
  </a-layout>
</template>

<script setup lang="ts">
// useRoute / useRouter / computed / storeToRefs / h 由 unplugin-auto-import 自动导入
import { RouterView, useRoute, useRouter } from 'vue-router'

import { useAuthSync } from '@/composables/useAuthSync'
import { useSpotlight } from '@/composables/spotlight'
import { useDarkMode, type DarkMode } from '@/composables/theme'
import { useAppStore, type AppLocale } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import type { MenuKey } from '@/types/menu'

import { useI18n } from 'vue-i18n'

import AppBreadcrumb from './AppBreadcrumb.vue'
import AppLogo from './AppLogo.vue'
import AppTabs from './AppTabs.vue'
import AppUserMenu from './AppUserMenu.vue'
import { useAppMenu } from './useMenu'
import { SunOutlined, MoonOutlined, SettingOutlined } from '@antdv-next/icons'

defineOptions({
  name: 'AdminLayout',
})

/** 左栏展开/收起宽度（与右侧 marginLeft 偏移共用，避免两处漂移） */
const SIDER_WIDTH = 216
const SIDER_COLLAPSED_WIDTH = 64

const appStore = useAppStore()
const { locale } = storeToRefs(appStore)

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { darkMode } = useDarkMode()
const { captureOrigin, switchThemeWithSpotlight } = useSpotlight()

/** 左栏折叠状态：Header 折叠按钮、Sider（含 breakpoint="lg" 自动收起）双向同步 */
const collapsed = ref(false)

/** 菜单树（含图标）+ antd 纯数据版本 + 图标查询 */
const { menuItems, iconFor } = useAppMenu()

const auth = useAuthStore()

/** 跨标签页 / 聚焦时同步权限（角色被其他会话修改后收敛菜单与按钮） */
useAuthSync()

/** 角色权限变化后：当前路由若已失去菜单权限，立即跳 403 */
watch(
  () => auth.menuSet,
  (menuSet) => {
    if (!auth.isAuthenticated) return
    const menuKey = route.meta.menuKey as MenuKey | undefined
    if (menuKey && !menuSet.has(menuKey) && route.name !== 'forbidden') {
      router.replace({ name: 'forbidden', query: { from: route.fullPath } })
    }
  },
)

/** 图标经 #iconRender 插槽统一渲染：按 key 从菜单树取图标组件（收起态只留图标、不再出首字） */
function renderMenuIcon(ctx: { key?: string | number }) {
  const key = typeof ctx.key === 'string' ? ctx.key : ''
  return iconFor(key)
}

const localeOptions = [
  { label: '中文', value: 'zh-CN' },
  { label: 'English', value: 'en-US' },
]

const themeModeOptions = computed(() => [
  { label: t('common.light'), value: 'light', icon: h(SunOutlined) },
  { label: t('common.dark'), value: 'dark', icon: h(MoonOutlined) },
  { label: t('common.auto'), value: 'auto', icon: h(SettingOutlined) },
])

/** 统一在 Menu 上处理点击，仅对路由路径 key 跳转（分组/子菜单 key 不会进入） */
function onMenuClick({ key }: { key: string | number }) {
  if (typeof key === 'string' && key.startsWith('/')) router.push(key)
}

/** 主题切换：先记点击坐标（作为扩散圆心），change 后由 spotlight 圆形扩散 */
function onThemePointerDown(event: PointerEvent) {
  captureOrigin(event.clientX, event.clientY)
}

function onThemeChange(value: string | number) {
  switchThemeWithSpotlight(value as DarkMode)
}

// 走 store 的 setLocale，而非直接写 store.locale：
// 切换语言要同步 i18n、localStorage 与 <html lang>
function onLocaleChange(value: string | number) {
  appStore.setLocale(value as AppLocale)
}
</script>
