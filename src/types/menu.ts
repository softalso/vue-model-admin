/**
 * 菜单键单一来源：表达「能否进入某个模型页」，与动作权限码 `PermissionCode` 分离。
 *
 * - 覆盖需要角色控制的模型页与系统管理页；首页、关于等系统页登录即可见，不参与角色配置。
 * - 菜单分组与 `/models` 父节点是结构节点，由可见子节点自动带出，不进入角色配置。
 * - Mock 侧沿用 `model.<table>` 命名约定，避免反向依赖前端 `src/` 类型。
 */
export type MenuKey =
  | 'model.users'
  | 'model.orders'
  | 'model.products'
  | 'model.contacts'
  | 'model.articles'
  | 'model.invoices'
  | 'model.tasks'
  | 'model.logs'
  | 'system.roles'

/** 全部菜单键：Mock 管理员账号与测试夹具共用 */
export const ALL_MENU_KEYS: readonly MenuKey[] = [
  'model.users',
  'model.orders',
  'model.products',
  'model.contacts',
  'model.articles',
  'model.invoices',
  'model.tasks',
  'model.logs',
  'system.roles',
]
