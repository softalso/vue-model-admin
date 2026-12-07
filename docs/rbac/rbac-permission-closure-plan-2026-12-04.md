# RBAC 与权限闭环实施计划

- 制定日期：2026-12-04
- 修订记录：2026-12-04 v2，修正上一版把 `view`（查看详情按钮）误用为页面/菜单权限的问题；菜单访问改为独立的 `menuKey` 层。
- 后续阶段：资源级动作权限（`model.<table>:<action>`）已由 `docs/rbac/rbac-resource-permissions-plan-2026-12-05.md` 落地；同时 **移除了 `ModelDef.permissions`**，按钮完全由后端资源级动作码驱动。本文件 §3.2「不做资源级动作码」与 D1/D5 的交集语义仅代表当时范围。
- 目标分支：`feature/rbac-permission`（待创建）
- 前置依赖：auth 闭环已合入 `dev`（`8845ea4`，登录、会话、401 刷新、路由守卫）
- 范围：登录用户 → 菜单可见性 → 路由/接口访问 → 页面按钮动作的一致授权闭环
- 依据文档：
  - `docs/project-review-2026-11-24.md`（P0 #4「Mock API 无认证/授权」、AR-01、AR-08）
  - `docs/auth-login-session-closure-plan-2026-12-02.md`（§3.2 明确 RBAC 留待下一阶段）
  - `docs/api-integration-review-2026-11-27.md`（R9 安全边界）

## 一、概要

登录闭环解决了「你是谁」，但当前系统还没有解决「你能进入哪些页面、能做什么」：

- 登录返回的 `permissions` 只被保存，没有任何消费方；
- 前端按钮权限来自 `ModelDef.permissions` 静态声明，与当前用户无关；
- Mock 只校验 access token 是否有效，viewer 仍可调用删除、批删等写接口；
- 菜单与路由只校验是否登录，不区分角色可见范围。

本计划落地一个**两层的最小 RBAC 闭环**：

1. **菜单/页面层**：角色拥有 `menuKey` 集合；菜单按集合过滤，路由按 `meta.menuKey` 拦截，无权限进入 403；
2. **按钮动作层**：用户拥有 `view/add/edit/delete/batchDelete/import/export` 动作码，按钮权限 = `ModelDef.permissions ∩ 用户 permissions`；
3. **接口层**：GET 访问按 `menuKey` 校验页面权限；写接口按动作码校验；无权限返回 403；
4. 角色与权限由 Mock 静态配置，admin / viewer 形成可对比的全量与只读行为；
5. 菜单用代码注册表维护，不做菜单 CRUD，不做任意组件动态加载。

> 关键澄清：`view` 在本项目中是「查看详情」按钮权限，不是页面/菜单访问权限。菜单可见性由独立的 `menuKey` 表达，两者不能混用。

## 二、现状分析（代码级）

| 现状                   | 证据                                                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 权限码只存在于登录返回 | `mock/auth.ts:41-64`：admin 全量、viewer `['view']`；`src/api/auth.ts` 保存为 `permissions: string[]`，无消费方                   |
| 按钮权限与用户无关     | `src/components/model-crud/useModelCrud.ts:107-113`：`permissions` 直接取 `ModelDef.permissions`，再派生 `canCreate/canEdit/...`  |
| 模型页统一走薄壳       | `src/components/model-crud/ModelCrudPage.vue:182`：`useModelCrud({ model, api })`，8 个模块页均复用该组件                         |
| 路由只校验登录         | `src/router/guard.ts:12-27`：public 放行，其余 `ensureReady` 后只判断 `isAuthenticated`                                           |
| 无 403 页面            | `src/router/index.ts:11-95` 只有 login / 壳层 / 8 个模型页 / 404，无 forbidden 路由                                               |
| 菜单为静态树           | `src/components/layout/useMenu.ts:31-103`：`MODEL_GROUPS` 硬编码分组，未读取角色或权限                                            |
| Mock 只做认证          | `mock/routes.ts:752-762`：`verifyAccessToken(req)` 只判断 token 是否有效并丢弃用户对象；所有表接口不区分角色/权限                 |
| 只读表靠硬编码         | `mock/routes.ts:208`：`READONLY_TABLES = ['logs']`，与用户权限无关                                                                |
| 403 已有归一化基础     | `src/api/core/errors.ts:75-76` 将 403 归为 `http` 错误并回退 `http.forbidden`，无需改传输层                                       |
| 模型注册分散           | `src/models/index.ts:23-44` 的 `MODEL_BUNDLES/MODEL_KEYS` 未被消费；菜单、路由、语言包、模型定义各自维护（AR-01，本期不整体重构） |

结论：认证链路已经可用，但**授权只停留在 UI 静态声明，且 Mock 端没有菜单/动作权限校验**，`project-review` 的 P0 #4 只关闭了一半。

## 三、目标与边界

### 3.1 本期做

- 新增独立的菜单键类型 `MenuKey`，与动作权限码 `PermissionCode` 分离。
- auth store 提供菜单与动作权限判定能力。
- 角色模型：`menuKeys`（可见菜单）+ `permissions`（按钮动作）；Mock 静态配置。
- 路由 `meta.menuKey`、403 页面与守卫拦截。
- 菜单按 `user.menus` 过滤；模型分组为空时自动隐藏。
- 模型页按钮按「模型声明 ∩ 用户动作权限」显隐（含导入/导出占位按钮）。
- Mock 接口：GET 校验 `menuKey` 页面访问，写接口校验动作码，无权限返回 403。
- viewer/admin 的组件、契约、E2E 覆盖与 README 说明。

### 3.2 本期不做

- 不做菜单 CRUD / 动态组件加载；菜单由代码注册表维护。
- 不做角色管理界面、角色 CRUD、运行期动态授权；角色仍由 Mock 静态给出。
- 不做资源级动作码（如 `users:delete`）；动作码跨模型共享，由 `ModelDef.permissions` 决定在哪些页面生效。
- 不做“每个菜单下单独勾按钮”的细粒度角色配置。
- 不做行级/字段级数据权限。
- 不做真实后端 JWT / 权限码对齐；Mock 契约先行。
- 不重构 AR-01 模型注册单一来源；仅在菜单过滤处集中处理。
- 不处理 Cookie/CSRF（R9）、上传白名单（R7）、ID 字符串化（R6）。

### 3.3 关键决策

| 编号 | 决策                                                                                                       | 理由                                                              |
| ---- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| D1   | 动作权限码保持跨模型共享：`view/add/edit/delete/batchDelete/import/export`，由 `ModelDef.permissions` 收敛 | 与现有模型声明、Mock 账号一致，改动最小                           |
| D2   | 菜单可见性使用独立的 `MenuKey`，**不复用 `view`**；`view` 只表示「查看详情」按钮                           | 避免“能看详情”与“能进页面”被错误绑定                              |
| D3   | 菜单由代码注册表维护，新增页面 = 加路由 + 加注册项；不做菜单 CRUD                                          | 8 个页面组件均在构建期确定，后台任意新增菜单成本高、风险大        |
| D4   | 角色 = `menuKeys` + `permissions`；admin/viewer 在 Mock 中静态定义                                         | 本期先跑通角色到菜单/按钮的闭环，角色管理 UI 后置                 |
| D5   | 按钮有效权限 = `ModelDef.permissions ∩ 用户 permissions`                                                   | 模型声明「支持什么」，用户声明「能做什么」，两者都满足才展示/可用 |
| D6   | 路由、GET 接口共用 `meta.menuKey`；写接口使用动作码                                                        | 避免“菜单隐藏但 URL/接口还能访问”；同时区分页面读取与写操作       |
| D7   | 不做 `role === 'admin'` 硬编码放行；admin 的全量能力来自显式菜单集合与全部动作码                           | 避免双套规则；真实后端只需返回准确数据                            |
| D8   | 文件上传本期只要求登录，不引入 `upload` 权限码                                                             | 避免扩大权限字典；后续 R7 上传安全阶段再补                        |
| D9   | 前端菜单/按钮只用于 UX；**真正强制点在 Mock/真实后端**                                                     | 前端可被绕过，文档与测试都以此为前提                              |

## 四、契约设计

### 4.1 动作权限码

```ts
export type PermissionCode =
  'view' | 'add' | 'edit' | 'delete' | 'batchDelete' | 'import' | 'export'
```

- `view` = 查看详情按钮；列表/页面访问不使用它。
- `ModelPermission` 改为 `PermissionCode` 的别名，保持现有模块 import 不破坏。
- `AuthUser.permissions` 继续保持 `string[]`（对后端宽容），store 内用 `Set` 判定；未知码自然不命中。

### 4.2 菜单键

```ts
export type MenuKey =
  | 'model.users'
  | 'model.orders'
  | 'model.products'
  | 'model.contacts'
  | 'model.articles'
  | 'model.invoices'
  | 'model.tasks'
  | 'model.logs'
```

- 菜单键只覆盖需要角色控制的模型页；首页、关于属于系统页，登录即可见，不参与角色菜单配置。
- 菜单分组（交易域/商品域等）与 `/models` 父节点是结构节点，不进入角色配置；由可见子节点自动带出。
- Mock 侧沿用 `model.<table>` 命名约定，避免反向依赖前端 `src/` 类型。

### 4.3 角色与用户

```ts
interface Role {
  code: 'admin' | 'viewer'
  menuKeys: MenuKey[]
  permissions: PermissionCode[]
}

interface AuthUser {
  id: number
  username: string
  name: string
  role: 'admin' | 'viewer'
  menus: MenuKey[] // 服务端按角色解析后下发
  permissions: string[]
}
```

| 账号               | 角色     | menus           | permissions     | 预期表现                                         |
| ------------------ | -------- | --------------- | --------------- | ------------------------------------------------ |
| `admin/admin123`   | `admin`  | 全部 8 个菜单键 | 全部 7 个动作码 | 菜单全量、按钮按模型声明全量、所有写接口 200     |
| `viewer/viewer123` | `viewer` | 全部 8 个菜单键 | `['view']`      | 可浏览所有模型页；仅「查看」按钮；所有写接口 403 |

> 不新增第三个演示账号。无菜单/无动作权限的过滤与 403 路由由单测/组件测试模拟，不污染演示账号。

### 4.4 路由 meta

```ts
interface RouteMeta {
  titleKey?: string
  public?: boolean
  menuKey?: MenuKey
}
```

- 8 个模型路由统一 `meta.menuKey = 'model.<key>'`。
- 首页、关于、404、403 不声明 `menuKey`（登录即可访问）。
- `/login` 保持 `public`。
- `/forbidden` 放在壳层内，name 固定为 `forbidden`。

### 4.5 Mock 授权矩阵

| 请求                          | 所需条件                  | 说明                              |
| ----------------------------- | ------------------------- | --------------------------------- |
| `GET /api/<table>`            | `menuKey = model.<table>` | 列表；无菜单权限 → 403            |
| `POST /api/<table>/search`    | `menuKey = model.<table>` | 集合查询                          |
| `GET /api/<table>/options/*`  | `menuKey = model.<table>` | 远程选项                          |
| `POST /api/<table>`           | `add`                     | 新增                              |
| `PUT /api/<table>/:id`        | `edit`                    | 编辑                              |
| `DELETE /api/<table>/:id`     | `delete`                  | 单删                              |
| `DELETE /api/<table>?ids=...` | `batchDelete`             | 批删                              |
| `POST /api/files`             | 仅登录                    | 上传（本期不加权限码）            |
| `GET /api/files/*`            | 公开                      | `<img>` 无法携带 Bearer，维持现状 |

- 授权检查顺序：认证（401）→ 菜单访问（403）→ 动作权限（403）→ 表语义（如只读表 405）。
- 无权限统一返回 `{ code: 403, message: '无权限执行该操作' }`，HTTP 403。
- `MOCK_AUTH=0` 时认证与授权同时关闭，既有 531 条用例不受影响。

## 五、变更清单

### 5.1 新增文件

| 文件                                       | 作用           | 关键内容                                                               |
| ------------------------------------------ | -------------- | ---------------------------------------------------------------------- |
| `src/types/permission.ts`                  | 动作码单一来源 | `PermissionCode` 联合类型与 `ALL_PERMISSION_CODES` 常量                |
| `src/types/menu.ts`                        | 菜单键单一来源 | `MenuKey` 联合类型与 `ALL_MENU_KEYS` 常量                              |
| `src/views/ForbiddenView.vue`              | 403 页面       | 壳内空状态 + 返回首页 + 可选展示来源路径                               |
| `tests/helpers/auth.ts`                    | 测试权限夹具   | `createAuthPinia({ menus, permissions })` 构造 admin/viewer/受限登录态 |
| `tests/unit/useMenu.spec.ts`               | 菜单过滤单测   | 有菜单键展示模型入口；缺菜单键隐藏对应叶子与空分组                     |
| `tests/integration/authz.contract.spec.ts` | 授权契约       | viewer GET 200 / 写接口 403；admin 写接口 200；`MOCK_AUTH=0` 不校验    |
| `tests/e2e/rbac.spec.ts`                   | 权限端到端     | viewer UI 只读、无导入/新增/编辑/删除；admin 不受影响                  |

### 5.2 修改文件

| 文件                                                       | 修改内容                                                                          |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `src/models/types.ts`                                      | `ModelPermission` 改为 `PermissionCode` 别名，删除重复联合定义                    |
| `src/api/auth.ts`                                          | `AuthUser` 增加 `menus: MenuKey[]`；`permissions` 保持 wire 形状 `string[]`       |
| `src/stores/auth.ts`                                       | 新增 `menuSet` / `permissionSet` getter，`hasMenu` / `hasPermission` / 批量判定   |
| `src/types/router.d.ts`                                    | 增加 `menuKey?: MenuKey`                                                          |
| `src/router/index.ts`                                      | 8 个模型路由补 `meta.menuKey`；新增 `/forbidden` 路由                             |
| `src/router/guard.ts`                                      | 登录校验后追加 `menuKey` 校验，失败重定向 `forbidden` 并携带 `from`               |
| `src/components/layout/useMenu.ts`                         | 菜单叶子按 `auth.hasMenu('model.<key>')` 过滤，空分组与空 `/models` 自动隐藏      |
| `src/components/model-crud/ModelCrudPage.vue`              | 计算 `ModelDef.permissions ∩ auth.permissions`，传给 `useModelCrud`               |
| `src/components/model-crud/useModelCrud.ts`                | `UseModelCrudOptions` 增加可选 `permissions` 来源；未传时回退 `model.permissions` |
| `mock/auth.ts`                                             | `MockAuthUser` 增加 `menus`；admin/viewer 静态菜单集合；登录/me 返回 menus        |
| `mock/routes.ts`                                           | 认证后保留 actor；按矩阵校验 menuKey 与动作码，失败 403；授权先于只读表 405       |
| `src/locales/zh-CN.ts` / `en-US.ts`                        | 增加 `forbidden.*`、`nav.forbidden`、`permission.denied` 等文案                   |
| `tests/unit/routerGuard.spec.ts`                           | 新增无菜单键跳 403、有菜单键放行、未登录仍跳登录                                  |
| `tests/unit/authStore.spec.ts`                             | 新增 `hasMenu` / `hasPermission` / 批量判定用例                                   |
| `tests/components/ModelCrudPage.spec.ts` 及 8 个 View 用例 | 挂载时注入 Pinia + 登录态夹具；admin 断言不变，新增 viewer 按钮收敛断言           |
| `README.md`                                                | 新增「权限与角色」章节：菜单键、动作码、账号、授权矩阵、前端非强制边界            |
| `docs/project-review-2026-11-24.md`                        | 关闭 P0 #4 时回填状态（实施完成后）                                               |

## 六、关键实现细节

### 6.1 auth store 判定

```ts
getters: {
  menuSet: (state) => new Set(state.user?.menus ?? []),
  permissionSet: (state) => new Set(state.user?.permissions ?? []),
},
actions: {
  hasMenu(key: MenuKey): boolean {
    return this.menuSet.has(key)
  },
  hasPermission(code: PermissionCode): boolean {
    return this.permissionSet.has(code)
  },
  hasAnyPermission(codes: readonly PermissionCode[]): boolean {
    return codes.some((code) => this.permissionSet.has(code))
  },
  hasAllPermissions(codes: readonly PermissionCode[]): boolean {
    return codes.every((code) => this.permissionSet.has(code))
  },
}
```

- 不做角色硬编码；admin 的全量来自 Mock 返回的全部菜单键与动作码。
- 登出/会话过期清理后 `user = null`，菜单与按钮自动收敛。

### 6.2 路由守卫

顺序固定：

1. `public` 白名单：已登录访问 `/login` 回首页，其余放行；
2. `await auth.ensureReady()`；
3. 未登录 → `/login?redirect=...`；
4. 汇总 `to.matched` 上的 `menuKey`，`auth.hasMenu` 不满足 → `{ name: 'forbidden', query: { from: to.fullPath } }`；
5. 通过。

- `forbidden` 路由本身不声明 `menuKey`，避免循环。
- 403 页提供「返回首页」，`from` 仅用于展示，不参与回跳。

### 6.3 菜单过滤

- 保留现有 `MODEL_GROUPS` 分组结构，仅过滤叶子：

```ts
const visibleModelKeys = computed(() =>
  MODEL_GROUPS.flatMap((group) => group.members).filter((key) =>
    auth.hasMenu(`model.${key}` as MenuKey),
  ),
)
// 叶子过滤 → 空分组移除 → /models 无子节点时整体移除
```

- 首页、关于固定展示，不参与角色菜单配置。
- 菜单是 `computed`，登录/登出后自动更新。
- 不在各页面各自判断菜单，避免与路由 meta 漂移。

### 6.4 按钮级权限

- `ModelCrudPage` 计算：

```ts
const auth = useAuthStore()
const effectivePermissions = computed(() =>
  (props.model.permissions ?? []).filter((code) => auth.hasPermission(code)),
)
const crud = useModelCrud({
  model: () => props.model,
  api: () => props.api,
  permissions: effectivePermissions,
})
```

- `useModelCrud` 的 `permissions` 选项一旦传入即以它为准，未传时保持原行为（`model.permissions`），保证引擎可独立测试。
- 结果：
  - viewer 在 users 页只剩「查看」；
  - viewer 在 tasks 页无新增/导入；
  - viewer 在 invoices 页无导出；
  - admin 行为与现在一致。
- `import/export` 仍是占位动作，本期只做显隐，不实现导入导出流程。

### 6.5 Mock 授权

- `mock/routes.ts` 认证阶段保留用户对象：

```ts
let actor: MockAuthUser | null = null
if (isAuthEnabled() && !publicFileGet) {
  actor = verifyAccessToken(req)
  if (!actor) {
    send(res, 401, { code: 401, message: '登录已过期，请重新登录' })
    return true
  }
}
```

- 表分发处先校验 `menuKey = model.<table>`，再按 `method + sub` 校验动作码，未通过抛 `HttpError(403, '无权限执行该操作')`。
- `MOCK_AUTH=0` 时 `actor` 恒为 `null`，所有授权检查直接跳过，保持既有集成测试行为。
- 只读表 `logs`：授权先于 405；viewer 写请求得到 403，admin 得到 405，语义清晰。
- 文件上传仅要求登录；文件 GET 保持公开（已知演示边界）。

### 6.6 403 页面

- 壳内页面，展示 403 标题、说明、来源路径（可选）与「返回首页」。
- 文案走 `forbidden.*`，中英文同步。
- 页面本身不触发额外接口请求。

## 七、分阶段实施与确认点

> 延续 auth 阶段的节奏：每阶段只跑相关用例并汇报，全量门禁留到 push 前统一执行。

### 阶段 1：契约与 store（Gate 1）

1. 新增 `PermissionCode` / `MenuKey`；`ModelPermission` 改为别名。
2. `AuthUser` 增加 `menus`；Mock 账号返回菜单集合。
3. auth store 增加菜单/动作判定与单测。
4. 验证：`tests/unit/authStore.spec.ts` 相关用例通过。

### 阶段 2：Mock 授权（Gate 2）

1. `mock/routes.ts` 保留 actor，按矩阵校验 menuKey 与动作码；`mock/auth.ts` 提供辅助。
2. 新增 `tests/integration/authz.contract.spec.ts`。
3. 验证：viewer/admin 授权契约通过；`MOCK_AUTH=0` 既有行为不变（抽跑 1-2 个集成用例确认）。

### 阶段 3：路由、403 与菜单（Gate 3）

1. `meta.menuKey`、`/forbidden`、守卫菜单分支、`ForbiddenView`。
2. `useMenu` 按菜单键过滤。
3. 验证：`routerGuard` 单测、`useMenu` 单测、403 页面渲染通过。

### 阶段 4：按钮级权限（Gate 4）

1. `ModelCrudPage` 计算有效动作权限，`useModelCrud` 支持注入。
2. 更新 8 个 View 组件测试与 `ModelCrudPage` 测试：补 Pinia/登录态夹具，新增 viewer 断言。
3. 验证：相关组件用例通过。

### 阶段 5：E2E、文档与收尾（Gate 5）

1. 新增 `tests/e2e/rbac.spec.ts`：viewer 只读、admin 不受影响。
2. 更新 README 与 project-review 状态。
3. 按实测校准覆盖率阈值（如需）。
4. push 前统一跑全量门禁。

## 八、测试与验收

### 8.1 自动化测试矩阵

| 层级      | 用例                                                                                                     |
| --------- | -------------------------------------------------------------------------------------------------------- |
| 单元      | `hasMenu` / `hasPermission` / 批量判定；未知码不命中；未登录时全部为 false                               |
| 单元      | 守卫：无菜单键跳 forbidden；有菜单键放行；未登录仍跳 login；public 逻辑不回退                            |
| 单元      | 菜单：有菜单键展示对应模型叶子；缺键隐藏叶子与空分组；首页/关于始终展示                                  |
| 组件      | admin 在 users 页有新增/批删/编辑/删除；viewer 仅查看；viewer 在 tasks 无导入；viewer 在 invoices 无导出 |
| 集成/契约 | viewer GET 200、POST/PUT/DELETE 403；admin 全部 200；`MOCK_AUTH=0` 不校验；无 token 仍 401               |
| E2E       | viewer 登录后 users 页无新增/编辑/删除、tasks 页无导入；admin 既有 CRUD 链路不受影响                     |

### 8.2 手工验收

1. `admin/admin123` 登录：菜单与按钮与当前版本一致，CRUD 正常。
2. `viewer/viewer123` 登录：菜单可进入所有模型页；users 页只有「查看」；tasks 页无「新增/导入」；invoices 页无「导出」。
3. viewer 用 DevTools / curl 直接 `DELETE /api/users/1` → 403。
4. 清除本地 token 后访问 `/models/users` → 跳登录；登录后回跳。
5. 模拟缺少 `model.logs` 菜单键的角色（单测/临时修改 store）：侧栏无操作日志入口；直接访问 `/models/logs` → 403。
6. 登出再以另一账号登录 → 菜单与按钮随角色变化。
7. 暗色/移动端无回归。

### 8.3 命令

阶段内按需跑相关文件，例如：

```bash
pnpm exec vitest run tests/unit/authStore.spec.ts tests/unit/routerGuard.spec.ts tests/unit/useMenu.spec.ts
pnpm exec vitest run tests/integration/authz.contract.spec.ts
pnpm exec vitest run tests/components/ModelCrudPage.spec.ts tests/components/UsersView.spec.ts
pnpm exec playwright test tests/e2e/rbac.spec.ts
```

push 前统一执行：

```bash
pnpm run type-check
pnpm run lint
pnpm run test:run
pnpm run test:coverage
pnpm run test:e2e
pnpm run build
```

## 九、假设与风险

| 项                    | 说明                                                                                                                    |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 动作码不做资源化      | 本期无法表达「能编辑订单、不能编辑用户」；如角色配置需要按菜单勾按钮，下一阶段迁移到 `users:edit` 或 `menuActions` 映射 |
| admin 依赖显式配置    | 如果真实后端只返回 role、不返回 menus/permissions，admin 也会被拦；接入时必须保证数据齐全，或另定 role→权限映射         |
| 前端可绕过            | 前端隐藏菜单/按钮不等于安全；Mock/真实后端必须强制校验，本期契约测试承担该验证                                          |
| 菜单过滤 E2E 覆盖有限 | admin/viewer 都有全部菜单键，菜单缺失场景只能由单测模拟；如要 E2E 覆盖，需要增加受限演示账号或测试专用 fixture          |
| GET 页面权限分支覆盖  | 两个演示账号都拥有全部菜单键，Mock 的 GET 403 分支需通过单测辅助或后续受限账号覆盖                                      |
| 组件测试改造          | `ModelCrudPage` 引入 auth store 后，8 个 View 用例与 `ModelCrudPage` 用例需要注入 Pinia 与登录态夹具                    |
| 只读表语义            | viewer 对 `logs` 的写请求返回 403 而非 405；如希望保留 405，可调整授权与只读检查顺序，但需在 README 说明                |
| 菜单与 AR-01          | 本期只集中修改 `useMenu`，不解决菜单/路由/模型注册四处维护的问题；新增表仍需改多处，留待架构阶段                        |
| 标签页残留            | 权限只在登录/登出时变化，不处理运行期权限热更新；如未来支持动态授权，需要同步关闭无权页签                               |
| 文件上传              | 本期上传只要求登录，未按 add/edit 细粒度授权；R7 上传安全阶段再统一处理                                                 |
| 回滚                  | Mock 端 `MOCK_AUTH=0` 可关闭授权；前端可通过移除 `meta.menuKey` 与菜单过滤回退，影响面集中在约 10 个文件                |

## 十、完成定义（DoD）

- 菜单键与动作码分别在 `src/types/menu.ts`、`src/types/permission.ts` 单一来源，语义不混用。
- admin/viewer 登录后，菜单、路由、按钮、Mock 接口四处行为一致。
- viewer 无法通过 UI 或直接调用写接口执行任何写操作（403）。
- 缺少模型菜单键的用户看不到对应菜单，直接访问对应 URL 进入 403。
- `view` 只控制「查看详情」按钮，不参与菜单/列表访问授权。
- `MOCK_AUTH=0` 时既有测试行为不变。
- 新增/修改用例全部通过，push 前 `test:run`、`test:coverage`、`test:e2e`、`build` 全绿。
- README 同步菜单键、动作码、演示账号、授权矩阵与安全边界。
