/**
 * 动作权限码与资源级动作码类型。
 *
 * - `PermissionCode` 的唯一来源见 `src/config/actions.ts`；
 * - `ScopedPermission`：`<MenuKey>:<PermissionCode>`，后端下发给角色的资源级动作码，
 *   解决「能编辑订单、不能编辑用户」。
 *
 * 按钮显隐只消费后端下发的资源级动作码；模型定义（`ModelDef`）不再声明权限。
 * 页面与菜单可见性由 `src/types/menu.ts` 的 `MenuKey` 独立表达。
 */
import type { PermissionCode } from '@/config/actions'

import type { MenuKey } from './menu'

export type { PermissionCode } from '@/config/actions'
export { ALL_PERMISSION_CODES } from '@/config/actions'

/**
 * 资源级动作码：菜单键 + 动作，例如 `model.orders:edit`。
 * 这是后端 `user.permissions` 的实际形状，也是 Mock 授权与前端按钮判定的唯一依据。
 */
export type ScopedPermission = `${MenuKey}:${PermissionCode}`
