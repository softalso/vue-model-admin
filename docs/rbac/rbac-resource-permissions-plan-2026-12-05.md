# RBAC 资源级动作权限实施计划

- 制定日期：2026-12-05
- 目标分支：`feature/rbac-resource-permissions`
- 前置依赖：基础 RBAC 闭环已合入（`feature/rbac-permission`，`2826ae2`）
- 范围：把全局动作码升级为「按菜单/数据表收敛」的资源级动作码，解决「能编辑订单、不能编辑用户」

## 一、问题

基础版动作码是跨模型共享的 `view/add/edit/delete/batchDelete/import/export`：

- 角色拥有 `edit` 就等价于「所有声明了 edit 的模型都能编辑」；
- 无法表达「运营可编辑订单，但对用户只读」；
- 后续角色管理界面也无法按菜单逐项勾选按钮。

## 二、契约变更

资源级动作码 = `<MenuKey>:<PermissionCode>`，例如：

```ts
type ScopedPermission = `${MenuKey}:${PermissionCode}`
// 'model.orders:edit' | 'model.users:view' | ...
```

- `MenuKey` 仍表示页面访问；`PermissionCode` 表示动作；两者组合后才是「某个页面上的某个动作」。
- 权限集合仍以 `string[]` 下发，对后端未知码宽容。
- **`ModelDef` 不再声明 `permissions`**：模型只描述字段与布局，按钮显隐完全由后端下发的资源级动作码决定。
- 按钮有效权限 = 当前用户在该菜单下的资源级动作码（不再做「模型声明 ∩ 用户权限」的二次收敛）。
- 服务端能力声明集中到 `mock/auth.ts` 的 `TABLE_ACTIONS`：只从这里生成各角色的资源级权限，未声明的动作不会下发给任何角色。
- Mock 写接口校验 `<model.<table>>:<action>`；GET/查询仍只校验菜单键。
- 兼容：前端 `hasPermission(code, menuKey?)` 不传菜单键时按裸动作码判定，供引擎独立测试。

## 三、角色与账号

| 账号               | 角色     | menus           | permissions                                       | 预期表现                                               |
| ------------------ | -------- | --------------- | ------------------------------------------------- | ------------------------------------------------------ |
| `admin/admin123`   | `admin`  | 全部 8 个菜单键 | 全部 28 个资源级码（各表能力声明并集）            | 菜单全量、按钮按服务端能力全量、已声明写动作的接口 200 |
| `editor/editor123` | `editor` | 全部 8 个菜单键 | 4 个 `:view` + 订单 `add/edit/delete/batchDelete` | 所有页可浏览；仅订单可写；其它写接口 403               |
| `viewer/viewer123` | `viewer` | 全部 8 个菜单键 | 4 个 `:view`（仅支持查看的表）                    | 可浏览所有模型页；仅「查看」按钮；所有写接口 403       |

> `TABLE_ACTIONS` 即“哪些表支持哪些动作”的唯一来源；例如 invoices 不声明 `add`，因此 admin 也不会获得 `model.invoices:add`，前端自然不会出现新增按钮。

> 新增 `editor` 演示账号用于验证资源级差异；不需要再模拟“无菜单”场景。

## 四、Mock 授权矩阵

| 请求                          | 所需条件                    |
| ----------------------------- | --------------------------- |
| `GET /api/<table>`            | `menuKey = model.<table>`   |
| `POST /api/<table>/search`    | `menuKey = model.<table>`   |
| `GET /api/<table>/options/*`  | `menuKey = model.<table>`   |
| `POST /api/<table>`           | `model.<table>:add`         |
| `PUT /api/<table>/:id`        | `model.<table>:edit`        |
| `DELETE /api/<table>/:id`     | `model.<table>:delete`      |
| `DELETE /api/<table>?ids=...` | `model.<table>:batchDelete` |
| `POST /api/files`             | 仅登录                      |

无权限仍统一 403 `{ code: 403, message: '无权限执行该操作' }`。

## 五、变更清单

### 5.1 修改

| 文件                                          | 内容                                                                |
| --------------------------------------------- | ------------------------------------------------------------------- |
| `src/types/permission.ts`                     | 新增 `ScopedPermission`；移除模型侧权限类型                         |
| `src/models/types.ts` + 8 个 `model.ts`       | **移除 `ModelDef.permissions`**，模型只描述字段与布局               |
| `src/stores/auth.ts`                          | `hasPermission` / 批量判定支持可选 `menuKey`，按资源级码匹配        |
| `src/components/model-crud/ModelCrudPage.vue` | 从 auth store 的资源级码派生按钮，不再读取模型声明                  |
| `src/components/model-crud/useModelCrud.ts`   | 权限改为必由页面注入，缺省空数组；移除模型权限兜底                  |
| `mock/auth.ts`                                | 新增 `TABLE_ACTIONS` 服务端能力声明；派生角色权限；新增 editor 账号 |
| `mock/routes.ts`                              | 写接口校验 `<model.<table>>:<action>`                               |
| `src/locales/zh-CN.ts` / `en-US.ts`           | 登录页补充 editor 演示账号提示                                      |
| `README.md`                                   | 更新角色、权限码、授权矩阵与示例                                    |
| `tests/helpers/auth.ts`                       | 默认夹具改为资源级全量；提供 viewer 权限构造；支持 editor 角色      |
| `tests/unit/authStore.spec.ts`                | 资源级判定用例                                                      |
| `tests/components/ModelCrudPage.spec.ts`      | 资源级差异断言（orders 可写、users 只读）                           |
| `tests/integration/auth.contract.spec.ts`     | 权限集合改为资源级断言                                              |
| `tests/integration/authz.contract.spec.ts`    | editor 的 orders 200 / users 403                                    |
| `tests/e2e/rbac.spec.ts`                      | editor 端到端：订单可写、用户只读                                   |

## 六、验收

- `ModelDef` 与 8 个 `model.ts` 不再包含 `permissions`；按钮仅由后端资源级码驱动。
- reader（viewer）与 editor 在 users 页都只剩「查看」；editor 在 orders 页有新增/编辑/删除/批删。
- editor 直接 `PUT /api/users/1` → 403，`PUT /api/orders/1` → 200。
- admin 行为不变；`MOCK_AUTH=0` 行为不变。
- 菜单/页面访问语义不变（仍由 `MenuKey` 决定）。
- 相关单测、组件用例、契约用例、E2E 全绿；type-check / lint 通过。

## 七、不做

- 角色管理界面与角色 CRUD（下一阶段）。
- 行级/字段级数据权限。
- 菜单 CRUD / 动态组件加载。
- 权限热更新与页签清理。

## 八、后续进度（2026-12-06 回填）

角色管理已按 `docs/rbac/rbac-role-management-plan-2026-12-06.md` 落地：

- 角色改为数据表（`mock/data/roles.json`），支持菜单 × 动作自由组合、CRUD、复制、账号绑定与成员迁移；
- 登录 / me / 每次业务请求从角色实时解析权限，角色改动对接口立即生效；
- 新增 `system.roles` 菜单与「系统管理 → 角色管理」页面；
- 前端 `refreshUser()` + 页签清理，权限收窄时菜单 / 按钮 / 页签同步收敛；
- 仍保留本计划的能力声明边界：未声明动作不会下发，`ModelDef` 不声明权限。
