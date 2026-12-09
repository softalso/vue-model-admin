/**
 * 资源注册表：菜单、路由、组件与文案 key 的单一来源。
 *
 * - 页面组件在本文件内以动态 import 声明，等价于组件白名单；
 * - 路由表、菜单树、`MenuKey` 均从本文件派生；
 * - 动作能力由服务端声明（`mock/capabilities.ts`），前端不重复维护；
 * - 启动时调用 `validateResources` 校验重复 key / 引用 / i18n key。
 */
import {
  AccountBookOutlined,
  CheckCircleOutlined,
  ContactsOutlined,
  FileSearchOutlined,
  MoneyCollectOutlined,
  ProfileOutlined,
  ReadOutlined,
  SettingOutlined,
  ShoppingOutlined,
  TeamOutlined,
} from '@ant-design/icons-vue'
import type { Component } from 'vue'
import type { RouteComponent } from 'vue-router'

/** 菜单图标组件（供 `<component :is>` 渲染） */
export type IconComponent = Component

/** 动态 import 统一收敛为 RouteComponent，避免每个资源重复断言 */
function view(loader: () => Promise<unknown>): RouteComponent {
  return loader as unknown as RouteComponent
}

/** 菜单分组：结构节点，不进入角色配置 */
export interface ResourceGroupDef {
  key: string
  /** 分组文案 i18n key */
  labelKey: string
  icon: IconComponent
  order: number
}

/** 资源定义：一个可被角色授权访问的页面 */
export interface ResourceDef {
  /** 稳定标识，如 `model.orders` / `system.roles` */
  key: string
  routeName: string
  /** 完整路径，如 `/models/orders` */
  path: string
  /** 页面组件：本文件内动态 import，构成组件白名单 */
  component: RouteComponent
  /** 标题文案 i18n key */
  titleKey: string
  icon: IconComponent
  /** 所属菜单分组 key */
  groupKey: string
  /** 同组内排序（同时用于路由注册顺序） */
  order: number
  /** 是否默认出现在菜单中 */
  visible: boolean
}

/** 菜单分组：模型域分组 + 系统管理分组 */
export const RESOURCE_GROUPS = [
  {
    key: 'models-group-trade',
    labelKey: 'nav.trade',
    icon: MoneyCollectOutlined,
    order: 10,
  },
  {
    key: 'models-group-product',
    labelKey: 'nav.product',
    icon: ShoppingOutlined,
    order: 20,
  },
  {
    key: 'models-group-collab',
    labelKey: 'nav.collab',
    icon: TeamOutlined,
    order: 30,
  },
  {
    key: 'models-group-ops',
    labelKey: 'nav.ops',
    icon: FileSearchOutlined,
    order: 40,
  },
  {
    key: 'system-group',
    labelKey: 'nav.system',
    icon: SettingOutlined,
    order: 50,
  },
] as const satisfies readonly ResourceGroupDef[]

/**
 * 资源定义列表（单一来源）。
 * 新增页面：在此补一条资源，组件以动态 import 内联。
 */
export const RESOURCES = [
  {
    key: 'model.users',
    routeName: 'model-users',
    path: '/models/users',
    component: view(() => import('@/modules/users/UsersView.vue')),
    titleKey: 'model.users',
    icon: TeamOutlined,
    groupKey: 'models-group-collab',
    order: 10,
    visible: true,
  },
  {
    key: 'model.orders',
    routeName: 'model-orders',
    path: '/models/orders',
    component: view(() => import('@/modules/orders/OrdersView.vue')),
    titleKey: 'model.orders',
    icon: ProfileOutlined,
    groupKey: 'models-group-trade',
    order: 20,
    visible: true,
  },
  {
    key: 'model.products',
    routeName: 'model-products',
    path: '/models/products',
    component: view(() => import('@/modules/products/ProductsView.vue')),
    titleKey: 'model.products',
    icon: ShoppingOutlined,
    groupKey: 'models-group-product',
    order: 30,
    visible: true,
  },
  {
    key: 'model.contacts',
    routeName: 'model-contacts',
    path: '/models/contacts',
    component: view(() => import('@/modules/contacts/ContactsView.vue')),
    titleKey: 'model.contacts',
    icon: ContactsOutlined,
    groupKey: 'models-group-collab',
    order: 40,
    visible: true,
  },
  {
    key: 'model.articles',
    routeName: 'model-articles',
    path: '/models/articles',
    component: view(() => import('@/modules/articles/ArticlesView.vue')),
    titleKey: 'model.articles',
    icon: ReadOutlined,
    groupKey: 'models-group-product',
    order: 50,
    visible: true,
  },
  {
    key: 'model.invoices',
    routeName: 'model-invoices',
    path: '/models/invoices',
    component: view(() => import('@/modules/invoices/InvoicesView.vue')),
    titleKey: 'model.invoices',
    icon: AccountBookOutlined,
    groupKey: 'models-group-trade',
    order: 60,
    visible: true,
  },
  {
    key: 'model.tasks',
    routeName: 'model-tasks',
    path: '/models/tasks',
    component: view(() => import('@/modules/tasks/TasksView.vue')),
    titleKey: 'model.tasks',
    icon: CheckCircleOutlined,
    groupKey: 'models-group-collab',
    order: 70,
    visible: true,
  },
  {
    key: 'model.logs',
    routeName: 'model-logs',
    path: '/models/logs',
    component: view(() => import('@/modules/logs/LogsView.vue')),
    titleKey: 'model.logs',
    icon: FileSearchOutlined,
    groupKey: 'models-group-ops',
    order: 80,
    visible: true,
  },
  {
    key: 'system.roles',
    routeName: 'system-roles',
    path: '/system/roles',
    component: view(() => import('@/modules/system/roles/RolesView.vue')),
    titleKey: 'system.roles.title',
    icon: SettingOutlined,
    groupKey: 'system-group',
    order: 90,
    visible: true,
  },
] as const satisfies readonly ResourceDef[]

/** 资源键（即 `MenuKey`） */
export type ResourceKey = (typeof RESOURCES)[number]['key']

/** 全部资源键 */
export const ALL_RESOURCE_KEYS: readonly ResourceKey[] = RESOURCES.map((resource) => resource.key)

/** 模型页资源（`/models/*`） */
export const MODEL_RESOURCES: readonly ResourceDef[] = RESOURCES.filter((resource) =>
  resource.groupKey.startsWith('models-group-'),
)

/** 系统管理资源 */
export const SYSTEM_RESOURCES: readonly ResourceDef[] = RESOURCES.filter(
  (resource) => resource.groupKey === 'system-group',
)

/** 资源键对应的定义 */
export function resourceByKey(key: string): ResourceDef | undefined {
  return RESOURCES.find((resource) => resource.key === key) as ResourceDef | undefined
}

/** 分组键对应的定义 */
export function resourceGroupByKey(key: string): ResourceGroupDef | undefined {
  return RESOURCE_GROUPS.find((group) => group.key === key) as ResourceGroupDef | undefined
}

/** i18n 文案 key 是否存在（末级必须是非空字符串） */
function hasI18nKey(messages: Record<string, unknown>, key: string): boolean {
  let cursor: unknown = messages
  for (const part of key.split('.')) {
    if (cursor === null || typeof cursor !== 'object') return false
    cursor = (cursor as Record<string, unknown>)[part]
  }
  return typeof cursor === 'string' && cursor.length > 0
}

/**
 * 启动校验：返回问题清单（空数组表示通过）。
 * 覆盖重复 key / 路由名 / 路径、未知分组、i18n 文案缺失。
 */
export function validateResources(locales: readonly Record<string, unknown>[]): string[] {
  const issues: string[] = []
  const seenKeys = new Set<string>()
  const seenRouteNames = new Set<string>()
  const seenPaths = new Set<string>()
  const groupKeys = new Set<string>()

  for (const group of RESOURCE_GROUPS) {
    if (groupKeys.has(group.key)) issues.push(`菜单分组重复：${group.key}`)
    groupKeys.add(group.key)
  }

  for (const resource of RESOURCES) {
    if (seenKeys.has(resource.key)) issues.push(`资源 key 重复：${resource.key}`)
    seenKeys.add(resource.key)

    if (seenRouteNames.has(resource.routeName)) {
      issues.push(`路由名重复：${resource.routeName}`)
    }
    seenRouteNames.add(resource.routeName)

    if (seenPaths.has(resource.path)) issues.push(`路由路径重复：${resource.path}`)
    seenPaths.add(resource.path)

    if (!groupKeys.has(resource.groupKey)) {
      issues.push(`资源 ${resource.key} 引用了未知分组：${resource.groupKey}`)
    }

    for (const locale of locales) {
      if (!hasI18nKey(locale, resource.titleKey)) {
        issues.push(`资源 ${resource.key} 缺少文案：${resource.titleKey}`)
      }
      const group = resourceGroupByKey(resource.groupKey)
      if (group && !hasI18nKey(locale, group.labelKey)) {
        issues.push(`菜单分组 ${group.key} 缺少文案：${group.labelKey}`)
      }
    }
  }

  return issues
}
