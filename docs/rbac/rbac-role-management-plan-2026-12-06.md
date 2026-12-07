# RBAC 角色管理与动态授权实施计划

- 制定日期：2026-12-06
- 目标分支：`feature/rbac-role-management`（待创建）
- 前置依赖：
  - 基础 RBAC 闭环（`feature/rbac-permission`，`2826ae2`）
  - 资源级动作权限（`81c6245`，已合入同一分支）
- 范围：角色 CRUD、菜单 × 动作权限矩阵、账号角色绑定、登录/请求动态解析权限、权限变更后的会话热更新
- 不做：行级/字段级数据权限、菜单 CRUD、真实后端 JWT 对齐、第三方身份源

## 一、现状

| 现状                 | 证据                                                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| 角色静态写死         | `mock/auth.ts`：`ACCOUNTS` 直接把 `menus` / `permissions` 挂在账号上，`TABLE_ACTIONS` 只用于生成初始权限 |
| 没有角色数据表       | `mock/data/*.json` 只有 8 张业务表，无 roles / accounts                                                  |
| 权限无法运行期调整   | 修改角色只能改源码；`verifyAccessToken` 返回账号上的静态权限                                             |
| 前端权限只随登录刷新 | `src/stores/auth.ts` 的 `user` 只在 `login` / `ensureReady` 时更新，角色改动后不会自动刷新               |
| 系统页缺少权限入口   | `MenuKey` 只有 8 个 `model.*`；`useMenu` 无系统管理分组                                                  |
| 页签不随权限收敛     | `useTabs` 只按路由历史维护标签；权限变化后无权页签仍保留（基础 RBAC 计划已列为已知边界）                 |

结论：资源级动作码已经跑通，但角色仍是「源码里的对象」，没有可运营的角色管理能力，也没有动态授权后的前端收敛。

## 二、目标与边界

### 2.1 本期做

- 新增角色数据模型与 Mock 存储（`roles` 表）。系统角色只有 `admin` / `viewer` 两个（不可删除）；
  `editor` / `auditor` 等为可删除的示例角色，其余角色由用户按菜单 × 动作自由组合创建。
- 角色 CRUD + 权限矩阵 + 「复制现有角色」；账号与角色绑定。
- 登录 / `/auth/me` / 每次业务请求都从角色实时解析权限，角色改动对接口立即生效。
- 新增 `system.roles` 菜单键、系统管理菜单分组、角色管理页面与 403 保护。
- 角色编辑后前端刷新当前用户权限：菜单、按钮、路由守卫随之收敛，并清理无权页签。
- 契约、单测、组件与 E2E 覆盖。

### 2.2 本期不做

- 行级/字段级数据权限（数据范围、敏感字段脱敏）。
- 菜单 CRUD / 动态组件加载；菜单仍由代码注册表维护。
- 真实后端 JWT、第三方登录、密码修改。
- 运行期 WebSocket / 推送式权限变更；前端采用「角色保存后主动刷新 + 下次请求实时判定」。
- 角色继承、多角色叠加；一个账号仍只绑定一个角色。

## 三、契约设计

### 3.1 角色

```ts
interface Role {
  id: number
  /** 唯一编码：^[a-z][a-z0-9_-]{1,31}$，创建后不可改 */
  code: string
  name: string
  /** 系统角色：只有 admin / viewer；不可删除，code 不可改 */
  system: boolean
  /** 可见菜单键 */
  menus: MenuKey[]
  /** 已勾选的资源级动作码（必须属于 menus 对应菜单） */
  permissions: ScopedPermission[]
}
```

- 角色不再是枚举：除系统角色外，任意 `menus × 支持动作` 组合都可以创建成新角色。
- 系统角色规则：
  - `admin`：不可删除、code/name/权限均锁定；menus/permissions 不落库，解析时恒取「全部菜单 + 全部动作」（含 `system.roles:*`），避免管理员自锁；
  - `viewer`：不可删除、code 固定；`name` 与权限矩阵可编辑，保持「系统初始只读基线」但允许管理员调整。
- 普通角色（含示例角色）：
  - 可编辑、可删除；`code` 创建后仍不可改，避免账号绑定与权限判定漂移；
  - 被账号引用时删除必须提供 `transferTo` 迁移目标，否则 409；
  - 可以把 `system.roles:add/edit/delete` 授予自定义角色（例如「权限管理员」），admin 始终保留；页面与列表读取由菜单键控制。
- 权限矩阵按「菜单行 × 支持动作列」编辑；保存时前端提交 `menus` + `permissions`，服务端做一致性校验：
  - `permissions` 的菜单前缀必须在 `menus` 内；
  - 动作必须在服务端能力声明（`TABLE_ACTIONS` / `SYSTEM_ACTIONS`）内；
  - 不一致返回 400；空组合（无菜单、无动作）合法，等价于「登录但无任何业务入口」。
- `code` 校验：`^[a-z][a-z0-9_-]{1,31}$`，重复 → 409；界面按名称给出建议值，仍可手填。

### 3.2 账号

```ts
interface MockAccount {
  id: number
  username: string
  password: string // 仅 Mock 演示
  name: string
  roleCode: string
}
```

- 登录、`/auth/me`、业务请求统一走 `resolveUser(account)`：按 `roleCode` 读角色表，实时生成 `menus` / `permissions`。
- `AuthUser` 下发的 wire 形状不变（`menus` + `permissions`），前端不需要区分角色来源。
- 演示账号仍为 `admin` / `editor` / `viewer`：
  - `admin` 账号固定绑定 admin 角色，不允许改绑（防止把唯一超级管理员降权）；
  - `editor` 账号绑定示例角色 `editor`，`viewer` 绑定系统角色 `viewer`；
  - 另外种子一个不绑定账号的示例角色 `auditor`（只读 + 发票导出），用于展示自由组合与可删除特性。

### 3.3 接口

| 接口                         | 权限                  | 说明                                                    |
| ---------------------------- | --------------------- | ------------------------------------------------------- |
| `GET /api/roles/meta`        | `system.roles` 菜单键 | 返回菜单键 + 每菜单支持的动作（权限矩阵元数据）         |
| `GET /api/roles`             | `system.roles` 菜单键 | 角色列表                                                |
| `POST /api/roles`            | `system.roles:add`    | 新建角色                                                |
| `PUT /api/roles/:id`         | `system.roles:edit`   | 编辑角色（含权限矩阵）                                  |
| `DELETE /api/roles/:id`      | `system.roles:delete` | 删除角色；有成员且无 `transferTo` → 409，系统角色 → 409 |
| `GET /api/accounts`          | `system.roles` 菜单键 | 账号列表（含 roleCode）                                 |
| `PUT /api/accounts/:id/role` | `system.roles:edit`   | 账号角色绑定                                            |
| `POST /api/auth/login`       | 公开                  | 登录后按角色解析权限                                    |
| `GET /api/auth/me`           | 登录                  | 每次返回最新角色解析结果                                |

- `system.roles` 纳入能力声明：`SYSTEM_ACTIONS = ['add','edit','delete']`。`view` 只表示「查看详情」按钮；角色页暂无详情，页面与列表读取由菜单键控制（修正见 `rbac-completeness-review-2026-12-06.md`）。
- 授权顺序保持：认证 401 → 菜单/动作 403 → 业务语义（400/404/409）。
- 删除迁移：`DELETE /api/roles/:id?transferTo=<code>`；目标角色必须存在且不是被删角色，服务端先把成员批量改绑再删除。
- 账号绑定：`admin` 账号不可改绑；其余账号可切换角色，目标角色不存在 → 400。
- 默认不授予 system 菜单：系统 `viewer` 与示例 `editor` / `auditor` 均不含 `system.roles:*`；需要时由管理员在矩阵中授予。

## 四、前端设计

### 4.1 菜单与路由

- `MenuKey` 增加 `'system.roles'`。
- `useMenu` 增加「系统管理」分组（`SettingOutlined`），叶子仅 `system.roles`；无菜单键时整组隐藏。
- 路由新增 `/system/roles`，`name: 'system-roles'`，`meta.menuKey = 'system.roles'`。
- 守卫沿用现有逻辑：无菜单键直接进入 `/forbidden`。

### 4.2 角色管理页

- 位置：`src/modules/system/roles/`（页面 + 模块私有 api / types / 组件）。
- 列表：编码、名称、菜单数、动作数、成员数、系统/示例标记、操作（编辑 / 复制 / 删除）。
- 新建：空白角色或「复制现有角色」预填；code 按名称自动建议，可手填并做格式校验；复制时重新生成编码。
- 编辑弹窗：
  - 基本信息：name（上限 50 字符）；code 创建后只读。
  - 权限矩阵：菜单行 × 动作列复选框，动作列来自 `GET /api/roles/meta`；勾选动作自动带出菜单；支持菜单全选 / 反选、动作列批量勾选与清空全部。
  - 系统 `admin`：整表单只读；系统 `viewer`：可编辑 name 与权限矩阵。
- 删除：系统角色禁用删除；普通角色有成员时，删除弹窗必须选择迁移目标角色，确认后调用 `?transferTo=`。
- 账号绑定：角色页内「成员」抽屉，列出账号并可切换角色（`system.roles:edit`）；admin 账号标注不可改绑。

### 4.3 动态会话与热更新

- auth store 新增 `refreshUser()`：调用 `fetchMe()` 并替换 `user`；失败按既有 401 逻辑清理会话。
- 角色保存后：
  - 若编辑的是当前账号所属角色 → `await auth.refreshUser()`；
  - 菜单、按钮由现有 `computed` 自动收敛。
- 页签治理：
  - `useTabs` 暴露 `closeWhere(predicate)` 或由布局监听 `auth.menuSet`；
  - 关闭 `meta.menuKey` 已不可见的页签；
  - 若当前路由失去权限，`router.replace({ name: 'forbidden', query: { from } })`。
- 接口侧实时性：`verifyAccessToken` 改为异步解析角色，角色改动立即影响后续请求，不依赖前端刷新。

## 五、变更清单

### 5.1 新增

| 文件                                                     | 作用                                                                           |
| -------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `mock/paths.ts`                                          | 抽出 `DATA_DIR` / `UPLOAD_DIR`，避免多模块重复                                 |
| `mock/roles.ts`                                          | 角色/账号存储；种子（admin/viewer 系统 + editor/auditor 示例）；权限解析与校验 |
| `mock/data/roles.json`（运行时生成）                     | 角色数据表                                                                     |
| `src/modules/system/roles/RolesView.vue`                 | 角色管理页面                                                                   |
| `src/modules/system/roles/api.ts` / `types.ts`           | 角色接口与类型                                                                 |
| `src/modules/system/roles/RoleEditorModal.vue`           | 角色编辑 + 权限矩阵                                                            |
| `src/modules/system/roles/AccountRoleDrawer.vue`         | 账号角色绑定                                                                   |
| `tests/integration/roles.contract.spec.ts`               | 角色 CRUD / 权限解析 / 内置保护契约                                            |
| `tests/unit/roles.model.spec.ts`（或权限矩阵纯函数单测） | 矩阵 ↔ 权限码一致性                                                            |
| `tests/components/RolesView.spec.ts`                     | 角色页交互                                                                     |
| `tests/e2e/role-management.spec.ts`                      | 角色创建 → 绑定账号 → 重新登录生效                                             |

### 5.2 修改

| 文件                                                     | 内容                                                                 |
| -------------------------------------------------------- | -------------------------------------------------------------------- |
| `src/types/menu.ts`                                      | 增加 `system.roles` 与 `ALL_MENU_KEYS`                               |
| `mock/auth.ts`                                           | 账号改存 `roleCode`；登录/me 走角色解析；移除静态权限；导出解析结果  |
| `mock/routes.ts`                                         | `/api/roles`、`/api/accounts` 路由与授权；`verifyAccessToken` 异步化 |
| `src/stores/auth.ts`                                     | 新增 `refreshUser()`                                                 |
| `src/router/index.ts`                                    | `/system/roles` 路由                                                 |
| `src/components/layout/useMenu.ts`                       | 系统管理分组与菜单过滤                                               |
| `src/components/layout/useTabs.ts`                       | 无权页签清理钩子                                                     |
| `src/components/layout/AdminLayout.vue`                  | 监听权限变化，清理页签 / 处理当前路由越权                            |
| `src/locales/zh-CN.ts` / `en-US.ts`                      | 系统管理、角色管理、权限矩阵、账号绑定文案                           |
| `tests/helpers/auth.ts`                                  | 角色夹具：按角色菜单/权限构造，兼容新角色                            |
| `README.md`                                              | 角色管理、账号绑定、动态授权边界                                     |
| `docs/rbac/rbac-resource-permissions-plan-2026-12-05.md` | 回填「角色管理后置」的进度说明                                       |

## 六、分阶段实施

### 阶段 1：角色数据与解析（Gate 1）

1. 抽出 `mock/paths.ts`；新增 `mock/roles.ts` + 角色种子。
2. 账号改存 `roleCode`；`resolveUser` 按角色生成 menus/permissions。
3. `verifyAccessToken` 异步化，业务请求实时解析。
4. 验证：角色解析单测；`auth.contract` 现有用例保持通过。

### 阶段 2：角色与账号接口（Gate 2）

1. `/api/roles/meta`、角色 CRUD、成员迁移删除、账号列表与角色绑定。
2. 授权接入 `system.roles:*`；code 校验/重复、非法权限、系统角色删除、admin 改绑均按契约返回 4xx。
3. 新增 `roles.contract.spec.ts`：CRUD 200/403、重复 code 409、非法权限 400、系统角色 409、成员迁移、角色改动后 me 立即变化。
4. 验证：契约用例。

### 阶段 3：系统菜单与路由（Gate 3）

1. `MenuKey` 增加 `system.roles`；路由与菜单分组。
2. 守卫/菜单过滤单测：editor/viewer 默认无入口；直接访问 403。
3. 验证：`routerGuard` / `useMenu` 用例。

### 阶段 4：角色管理页面（Gate 4）

1. 角色列表、新建/复制、编辑矩阵、删除迁移弹窗 + 账号绑定。
2. admin 只读、viewer 可编辑；动作列由后端 meta 驱动。
3. 组件用例：矩阵勾选、保存 payload、复制预填、删除迁移、admin 禁用。
4. 验证：`RolesView` 组件用例。

### 阶段 5：动态会话与页签治理（Gate 5）

1. `auth.refreshUser()`；角色保存后刷新当前用户。
2. 关闭无权页签；当前路由越权跳 403。
3. 单测/组件用例；E2E：创建受限角色 → 绑定账号 → 重新登录 → 菜单/按钮/接口一致。

### 阶段 6：文档与门禁

1. README、计划文档回填。
2. 覆盖率达到阈值（新增模块纳入统计）。
3. push 前统一跑 type-check / lint / test / coverage / e2e / build。

## 七、测试矩阵

| 层级 | 用例                                                                        |
| ---- | --------------------------------------------------------------------------- |
| 单元 | 矩阵 ↔ scoped permissions 一致性；code 校验；空权限角色；admin 锁定         |
| 单元 | auth store `refreshUser` 成功/失败；useTabs 清理无权页签                    |
| 契约 | 角色 CRUD、重复 code 409、非法权限 400、系统角色 409、成员迁移、me 动态变化 |
| 组件 | 角色列表、新建/复制、编辑矩阵、admin 只读、viewer 可编辑、删除迁移弹窗      |
| E2E  | admin 创建角色并绑定账号 → 对应账号重新登录后菜单/按钮/接口生效             |
| 回归 | 现有 RBAC/E2E、`MOCK_AUTH=0` 行为不变                                       |

## 八、风险

| 风险                 | 应对                                                                             |
| -------------------- | -------------------------------------------------------------------------------- |
| 管理员自锁           | admin 角色只读且权限恒为全量；admin 账号不可改绑；系统角色不可删除               |
| 删除被引用角色       | 无 `transferTo` → 409；前端删除弹窗强制选择迁移目标角色                          |
| 示例角色误删         | editor / auditor 为普通角色，可重新创建；editor 账号需先迁移再删除               |
| 前端权限滞后         | 角色保存后主动 `refreshUser()`；接口侧每次请求实时解析，不依赖前端               |
| 页签残留             | 权限变化后统一清理无权页签；当前路由失效立即跳 403                               |
| Mock 数据目录重复    | 抽出 `mock/paths.ts`，`DATA_DIR` / `UPLOAD_DIR` 单一来源                         |
| 角色种子污染测试     | 角色表走 `MOCK_DATA_DIR` 临时目录；契约测试每文件独立                            |
| 菜单/动作能力漂移    | 权限矩阵动作列由 `GET /api/roles/meta` 返回，前端不硬编码                        |
| 新增系统菜单影响布局 | 系统分组默认只对 admin 可见；自定义角色可按矩阵授予；菜单/守卫复用同一 `MenuKey` |

## 九、完成定义（DoD）

- 角色以数据形式存在，支持自由组合创建、CRUD、权限矩阵、复制与账号绑定。
- 系统角色只有 admin / viewer：不可删除；admin 只读且恒为全量，viewer 可编辑权限。
- 普通角色（含 editor / auditor 示例）可编辑、可删除；删除有成员角色必须迁移。
- 登录、me、每次业务请求都从角色实时解析权限；角色修改后接口立即生效。
- admin 可在界面创建角色并绑定账号；对应账号重新登录后菜单、按钮、接口一致。
- 系统 viewer 与示例角色默认看不到系统管理菜单，直接访问 `/system/roles` 进入 403；自定义角色可在矩阵中授予。
- 角色变更导致权限收窄时，前端菜单/按钮/页签同步收敛，当前无权路由跳 403。
- 新增/修改用例全绿，push 前全量门禁通过，README 与计划文档同步。
