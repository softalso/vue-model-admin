import { useAuthStore } from '@/stores/auth'
import type { MenuKey } from '@/types/menu'
import {
  AccountBookOutlined,
  CheckCircleOutlined,
  ContactsOutlined,
  FileSearchOutlined,
  HomeOutlined,
  InfoCircleOutlined,
  MoneyCollectOutlined,
  ProfileOutlined,
  ReadOutlined,
  SettingOutlined,
  ShoppingOutlined,
  TableOutlined,
  TeamOutlined,
} from '@ant-design/icons-vue'

/** 图标组件引用：给 <component :is> 渲染（菜单/收起态/面包屑共用） */
export type IconComponent = typeof HomeOutlined

/** 每张表对应的菜单图标 */
const MODEL_ICONS: Record<string, IconComponent> = {
  orders: ProfileOutlined,
  invoices: AccountBookOutlined,
  products: ShoppingOutlined,
  articles: ReadOutlined,
  users: TeamOutlined,
  contacts: ContactsOutlined,
  tasks: CheckCircleOutlined,
  logs: FileSearchOutlined,
}

/** 数据表按业务域分组的顺序（数组保证 submenu 排列稳定），二级组 → 三级叶子 */
const MODEL_GROUPS: { key: string; labelKey: string; icon: IconComponent; members: string[] }[] = [
  {
    key: 'models-group-trade',
    labelKey: 'nav.trade',
    icon: MoneyCollectOutlined,
    members: ['orders', 'invoices'],
  },
  {
    key: 'models-group-product',
    labelKey: 'nav.product',
    icon: ShoppingOutlined,
    members: ['products', 'articles'],
  },
  {
    key: 'models-group-collab',
    labelKey: 'nav.collab',
    icon: TeamOutlined,
    members: ['users', 'contacts', 'tasks'],
  },
  { key: 'models-group-ops', labelKey: 'nav.ops', icon: FileSearchOutlined, members: ['logs'] },
]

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

/**
 * 后台菜单树（单一数据源）：antd 菜单、面包屑、页签标题都以此为准。
 * - menuTree：含图标（供 #iconRender 与面包屑查找）
 * - menuItems：纯 key/label 结构（喂 antd，避免 parseItems 误读 icon 字段）
 * - activeChain(path)：从首页到目标节点的祖先链（含分组）
 * - iconFor(key)：查某节点图标渲染函数
 */
export function useAppMenu() {
  const { t } = useI18n()
  const route = useRoute()
  const auth = useAuthStore()

  /** 按角色菜单键过滤叶子；空分组整体隐藏，分组全空时 /models 节点也隐藏 */
  const visibleGroups = computed(() =>
    MODEL_GROUPS.map((group) => ({
      ...group,
      members: group.members.filter((modelKey) => auth.hasMenu(`model.${modelKey}` as MenuKey)),
    })).filter((group) => group.members.length > 0),
  )

  /** 含图标的完整菜单树 */
  const menuTree = computed<AppMenuNode[]>(() => {
    const nodes: AppMenuNode[] = [
      { key: '/', label: t('nav.home'), icon: HomeOutlined },
      { key: '/about', label: t('nav.about'), icon: InfoCircleOutlined },
    ]
    if (visibleGroups.value.length > 0) {
      nodes.push({
        key: '/models',
        label: t('nav.models'),
        icon: TableOutlined,
        children: visibleGroups.value.map((group) => ({
          key: group.key,
          label: t(group.labelKey),
          icon: group.icon,
          children: group.members.map((modelKey) => ({
            key: `/models/${modelKey}`,
            // 表名统一走 t('model.<key>')，与路由 meta.titleKey 同源，供菜单/面包屑/多页签共用
            label: t(`model.${modelKey}`),
            icon: MODEL_ICONS[modelKey],
          })),
        })),
      })
    }
    // 系统管理：默认只有 admin 角色可见；自定义角色可由权限矩阵授予 system.roles
    if (auth.hasMenu('system.roles')) {
      nodes.push({
        key: 'system-group',
        label: t('nav.system'),
        icon: SettingOutlined,
        children: [
          {
            key: '/system/roles',
            label: t('system.roles.title'),
            icon: SettingOutlined,
          },
        ],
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
