/**
 * 服务端能力声明的纯数据模块（无 Node 依赖，可被测试夹具安全导入）。
 *
 * 菜单 × 支持动作是资源级权限的唯一来源；角色解析与路由授权都从这里派生。
 */

const ORDERS_ACTIONS = ['add', 'edit', 'delete', 'batchDelete', 'view'] as const

/** 业务表能力声明：每张表允许哪些动作 */
export const TABLE_ACTIONS: Record<string, readonly string[]> = {
  'model.users': ['add', 'edit', 'delete', 'view', 'batchDelete'],
  'model.orders': ORDERS_ACTIONS,
  'model.products': ['add', 'edit', 'delete', 'batchDelete', 'view'],
  'model.contacts': ['add', 'edit', 'delete', 'batchDelete'],
  'model.articles': ['add', 'edit', 'delete'],
  'model.invoices': ['view', 'export'],
  'model.tasks': ['add', 'edit', 'delete', 'import'],
  'model.logs': [],
}

/**
 * 系统菜单支持的动作（角色管理页自身的增删改）。
 * 页面 / 列表读取由 `system.roles` 菜单键控制；`view` 只表示「查看详情」，
 * 角色页暂无详情弹窗，因此不声明 view（详见 docs/rbac/rbac-completeness-review-2026-12-06.md）。
 */
export const SYSTEM_ACTIONS = ['add', 'edit', 'delete'] as const

/** 全部菜单 → 支持动作（含系统菜单），权限矩阵元数据来源 */
export const MENU_ACTIONS: Record<string, readonly string[]> = {
  ...TABLE_ACTIONS,
  'system.roles': SYSTEM_ACTIONS,
}

/** 业务表菜单键（不含系统菜单） */
export const MODEL_MENU_KEYS = Object.keys(TABLE_ACTIONS)

/** 全部菜单键（与 src/types/menu.ts 的 MenuKey 保持一致） */
export const ALL_MENU_KEYS = Object.keys(MENU_ACTIONS)

/** 资源级动作码：菜单键 + 动作 */
export function scoped(menuKey: string, codes: readonly string[]): string[] {
  return codes.map((code) => `${menuKey}:${code}`)
}

/** 全部声明的资源级动作码（admin 恒为全量） */
export const ALL_SCOPED_PERMISSIONS = Object.entries(MENU_ACTIONS).flatMap(([menuKey, codes]) =>
  scoped(menuKey, codes),
)

/** 权限是否为「菜单 + 已声明动作」的合法组合 */
export function isKnownMenu(menu: string): boolean {
  return Object.prototype.hasOwnProperty.call(MENU_ACTIONS, menu)
}

/** 某菜单是否支持指定动作 */
export function menuSupports(menu: string, action: string): boolean {
  return MENU_ACTIONS[menu]?.includes(action) ?? false
}

/** 校验资源级动作码：菜单存在、动作被声明且属于提交的 menus 集合 */
export function isValidScopedPermission(code: string, menus: readonly string[]): boolean {
  const index = code.lastIndexOf(':')
  if (index <= 0) return false
  const menu = code.slice(0, index)
  const action = code.slice(index + 1)
  return menus.includes(menu) && menuSupports(menu, action)
}
