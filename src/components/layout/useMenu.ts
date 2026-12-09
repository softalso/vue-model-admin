import { HomeOutlined, InfoCircleOutlined, TableOutlined } from '@ant-design/icons-vue'

import {
  RESOURCES,
  RESOURCE_GROUPS,
  resourceGroupByKey,
  type IconComponent,
  type ResourceDef,
} from '@/config/resources'
import { usePermission } from '@/composables/usePermission'

/** 菜单节点：key 即路由路径或分组 key，label 走 t()，icon 仅叶子/分组/一级 */
export interface AppMenuNode {
  key: string
  label: string
  icon?: IconComponent
  children?: AppMenuNode[]
}

/** 去掉图标字段，产出纯 key/label/children（喂给 antd Menu 的 items） */
type PlainMenuNode = Omit<AppMenuNode, 'icon'>
function toPlain(nodes: AppMenuNode[]): PlainMenuNode[] {
  return nodes.map(({ key, label, children }) => ({
    key,
    label,
    children: children ? toPlain(children) : undefined,
  }))
}

/** 按 order 稳定排序（不修改入参） */
function sortByOrder<T extends { order: number }>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => a.order - b.order)
}

/** 系统管理分组（注册表常量） */
const systemGroup = resourceGroupByKey('system-group')

/**
 * 后台菜单树（单一数据源）：antd 菜单、面包屑、页签标题都以此为准。
 * 分组与叶子均来自 `src/config/resources.ts`，不再硬编码。
 * - menuTree：含图标（供 #iconRender 与面包屑查找）
 * - menuItems：纯 key/label 结构（喂 antd，避免 parseItems 误读 icon 字段）
 * - activeChain(path)：从首页到目标节点的祖先链（含分组）
 * - iconFor(key)：查某节点图标渲染函数
 */
export function useAppMenu() {
  const { t } = useI18n()
  const route = useRoute()
  const { canMenu } = usePermission()

  /** 可见模型资源：按角色菜单键过滤，空分组整体隐藏 */
  const visibleModelGroups = computed(() =>
    sortByOrder(RESOURCE_GROUPS.filter((group) => group.key.startsWith('models-group-')))
      .map((group) => ({
        ...group,
        members: sortByOrder(
          RESOURCES.filter((resource) => resource.groupKey === group.key && resource.visible),
        ).filter((resource) => canMenu(resource.key)),
      }))
      .filter((group) => group.members.length > 0),
  )

  /** 可见系统资源：默认只有 admin / 被授予 system.* 的角色可见 */
  const visibleSystemResources = computed<ResourceDef[]>(() =>
    sortByOrder(
      RESOURCES.filter((resource) => resource.groupKey === 'system-group' && resource.visible),
    ).filter((resource) => canMenu(resource.key)),
  )

  /** 含图标的完整菜单树 */
  const menuTree = computed<AppMenuNode[]>(() => {
    const nodes: AppMenuNode[] = [
      { key: '/', label: t('nav.home'), icon: HomeOutlined },
      { key: '/about', label: t('nav.about'), icon: InfoCircleOutlined },
    ]
    if (visibleModelGroups.value.length > 0) {
      nodes.push({
        key: '/models',
        label: t('nav.models'),
        icon: TableOutlined,
        children: visibleModelGroups.value.map((group) => ({
          key: group.key,
          label: t(group.labelKey),
          icon: group.icon,
          children: group.members.map((resource) => ({
            key: resource.path,
            // 标题与路由 meta.titleKey 同源，供菜单/面包屑/多页签共用
            label: t(resource.titleKey),
            icon: resource.icon,
          })),
        })),
      })
    }
    if (visibleSystemResources.value.length > 0) {
      nodes.push({
        key: 'system-group',
        label: t(systemGroup?.labelKey ?? 'nav.system'),
        icon: systemGroup?.icon,
        children: visibleSystemResources.value.map((resource) => ({
          key: resource.path,
          label: t(resource.titleKey),
          icon: resource.icon,
        })),
      })
    }
    return nodes
  })

  /** 供 antd Menu 渲染的纯数据（无 icon 字段） */
  const menuItems = computed<PlainMenuNode[]>(() => toPlain(menuTree.value))

  function findByPath(nodes: AppMenuNode[], path: string): AppMenuNode | null {
    for (const node of nodes) {
      if (node.key === path) return node
      if (node.children) {
        const found = findByPath(node.children, path)
        if (found) return found
      }
    }
    return null
  }

  /** 从根到目标节点的祖先链（含目标本身）；未命中返回空数组 */
  function matchChain(path: string): AppMenuNode[] {
    const result: AppMenuNode[] = []
    const walk = (nodes: AppMenuNode[], target: string): boolean => {
      for (const node of nodes) {
        result.push(node)
        if (node.key === target) return true
        if (node.children && walk(node.children, target)) return true
        result.pop()
      }
      return false
    }
    walk(menuTree.value, path)
    return result
  }

  /** 当前路由在菜单树中的祖先链（含当前项） */
  const activeChain = computed(() => matchChain(route.path))

  /** 按 key 查图标（供 #iconRender 插槽） */
  function iconFor(key: string): IconComponent | null {
    return findByPath(menuTree.value, key)?.icon ?? null
  }

  return { menuTree, menuItems, matchChain, activeChain, iconFor }
}
