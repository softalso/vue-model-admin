/**
 * 动作权限码单一来源。
 *
 * 两层语义：
 * - `PermissionCode`：原子动作（view/add/edit/...）；
 * - `ScopedPermission`：`<MenuKey>:<PermissionCode>`，后端下发给角色的资源级动作码，
 *   解决「能编辑订单、不能编辑用户」。
 *
 * 按钮显隐只消费后端下发的资源级动作码；模型定义（`ModelDef`）不再声明权限。
 * 注意：`view` 表示「查看详情」按钮，不参与菜单 / 页面访问授权；
 * 页面与菜单可见性由 `src/types/menu.ts` 的 `MenuKey` 独立表达。
 */
import type { MenuKey } from './menu'

export type PermissionCode =
  /** 查看详情（操作列「查看」按钮） */
  | 'view'
  /** 新增（工具栏「新增」按钮 + 写接口） */
  | 'add'
  /** 编辑（操作列「编辑」按钮 + 写接口） */
  | 'edit'
  /** 删除（操作列「删除」按钮 + 单删接口） */
  | 'delete'
  /** 批量删除（工具栏 + 批删接口） */
  | 'batchDelete'
  /** 导入（工具栏占位按钮） */
  | 'import'
  /** 导出（工具栏占位按钮） */
  | 'export'

/** 全部动作码：用于按后端权限集合派生页面按钮 */
export const ALL_PERMISSION_CODES: readonly PermissionCode[] = [
  'view',
  'add',
  'edit',
  'delete',
  'batchDelete',
  'import',
  'export',
]

/**
 * 资源级动作码：菜单键 + 动作，例如 `model.orders:edit`。
 * 这是后端 `user.permissions` 的实际形状，也是 Mock 授权与前端按钮判定的唯一依据。
 */
export type ScopedPermission = `${MenuKey}:${PermissionCode}`
