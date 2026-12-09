/**
 * 动作权限码单一来源（无任何依赖，供权限判定与角色矩阵类型安全引用）。
 *
 * - `PermissionCode`：原子动作（view/add/edit/...）；
 * - 真正的资源级动作码由 `MenuKey + PermissionCode` 拼成，见 `src/types/permission.ts`。
 *
 * 按钮显隐只消费后端下发的资源级动作码；模型定义（`ModelDef`）不再声明权限。
 * 注意：`view` 表示「查看详情」按钮，不参与菜单 / 页面访问授权；
 * 页面与菜单可见性由 `src/types/menu.ts` 的 `MenuKey` 独立表达。
 */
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
