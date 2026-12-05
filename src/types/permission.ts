/**
 * 动作权限码单一来源：跨模型共享，由 `ModelDef.permissions` 决定在哪些页面生效。
 *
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

/** 全部动作码：Mock 管理员账号与测试夹具共用 */
export const ALL_PERMISSION_CODES: readonly PermissionCode[] = [
  'view',
  'add',
  'edit',
  'delete',
  'batchDelete',
  'import',
  'export',
]
