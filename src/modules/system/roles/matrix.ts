/**
 * 权限矩阵纯函数：矩阵勾选 ↔ 资源级动作码的一致性。
 *
 * 组件只负责渲染与交互，所有「菜单 + 动作 → 权限码」的拼装/过滤都集中在这里，
 * 便于单测覆盖（矩阵与 `menus` / `permissions` 永不脱节）。
 */
import type { ScopedPermission } from '@/types/permission'

import type { RoleMeta } from './types'

/** 角色编码格式：与服务端校验保持一致 */
export const ROLE_CODE_PATTERN = /^[a-z][a-z0-9_-]{1,31}$/

/** 角色名称上限：与服务端校验保持一致（按 JS 字符串长度计） */
export const ROLE_NAME_MAX_LENGTH = 50

/** 矩阵动作列的稳定顺序：先展示常用动作，再展示占位动作 */
const ACTION_ORDER = ['view', 'add', 'edit', 'delete', 'batchDelete', 'import', 'export'] as const

/** 矩阵行：一个菜单及其支持的动作 */
export interface MatrixRow {
  key: string
  actions: string[]
}

/** 资源级动作码 */
export function permissionCode(menuKey: string, action: string): ScopedPermission {
  return `${menuKey}:${action}` as ScopedPermission
}

/** 拆解资源级动作码；非法形状返回 null */
export function parsePermissionCode(code: string): { menuKey: string; action: string } | null {
  const index = code.lastIndexOf(':')
  if (index <= 0 || index === code.length - 1) return null
  return { menuKey: code.slice(0, index), action: code.slice(index + 1) }
}

/** 矩阵行（按服务端 meta 顺序） */
export function matrixRows(meta: RoleMeta | null): MatrixRow[] {
  return (meta?.menus ?? []).map((menu) => ({ key: menu.key, actions: [...menu.actions] }))
}

/** 矩阵动作列：meta 中出现过的动作并集，按稳定顺序排列 */
export function matrixActionColumns(meta: RoleMeta | null): string[] {
  const seen = new Set<string>()
  for (const menu of meta?.menus ?? []) {
    for (const action of menu.actions) seen.add(action)
  }
  const ordered = ACTION_ORDER.filter((action) => seen.has(action))
  const extras = [...seen].filter((action) => !(ACTION_ORDER as readonly string[]).includes(action))
  return [...ordered, ...extras.sort()]
}

/** 是否已勾选某菜单下的某动作 */
export function hasPermissionCode(
  permissions: readonly string[],
  menuKey: string,
  action: string,
): boolean {
  return permissions.includes(permissionCode(menuKey, action))
}

/** 勾选/取消勾选某动作，返回新的权限数组（不修改入参） */
export function withPermission(
  permissions: readonly string[],
  menuKey: string,
  action: string,
  checked: boolean,
): string[] {
  const code = permissionCode(menuKey, action)
  if (checked) return permissions.includes(code) ? [...permissions] : [...permissions, code]
  return permissions.filter((item) => item !== code)
}

/** 取消菜单时同步移除该菜单下的全部动作码 */
export function withoutMenuPermissions(permissions: readonly string[], menuKey: string): string[] {
  return permissions.filter((code) => parsePermissionCode(code)?.menuKey !== menuKey)
}

/**
 * 按名称建议角色编码：
 * - ASCII 名称转 kebab-case；中文等无法转写的名称回退为随机 `role-xxxx`；
 * - 保证以字母开头且长度满足 2-32，用户仍可手填覆盖。
 */
export function suggestRoleCode(name: string): string {
  let slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)

  if (!slug) return `role-${Date.now().toString(36).slice(-6)}`
  if (!/^[a-z]/.test(slug)) slug = `role-${slug}`
  if (slug.length < 2) slug = `${slug}-role`
  return slug.slice(0, 32)
}
