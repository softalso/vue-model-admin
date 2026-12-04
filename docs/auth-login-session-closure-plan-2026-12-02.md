# 登录与会话最小闭环实施计划（FT-01 + R5）

- 制定日期：2026-12-02
- 目标分支：`dev`
- 范围：登录 → 会话保持 → 路由守卫 → 接口鉴权 → 401 刷新/重放 → 登出
- 依据文档：
  - `docs/project-review-2026-11-24.md`（FT-01、AR-08、SEC-01/SEC-02）
  - `docs/api-integration-review-2026-11-27.md`（R5、R9）
  - `docs/api-integration-design-v2-2026-11-26.md`（§5.8 / §5.9 / Phase 4）

## 一、概要

当前项目已有完整壳层、CRUD 体系、统一传输层与测试门禁，但没有任何认证能力：无登录页、无 auth store、无路由守卫、无 401 处理、Mock 接口默认开放。

本计划落地一个**最小但真实可跑通**的认证闭环：

1. 用户访问受保护页面 → 未登录跳 `/login`；
2. 登录成功后保存 access/refresh token，跳回原地址；
3. 刷新页面通过 `GET /auth/me` 恢复会话；
4. 业务请求自动携带 Bearer token；
5. 业务接口返回 401 时，单飞刷新 token 并重放原请求；
6. 刷新失败清理会话并跳登录；
7. 用户菜单可退出登录。

已确认的两项范围决策：

- **会话模式：Bearer + Refresh Token**（token 存 `localStorage`，Mock 可完整闭环）。
- **权限粒度：登录态 + 路由守卫**；用户权限码先随会话保存，暂不做菜单/路由权限过滤。

## 二、现状分析（代码级）

| 现状              | 证据                                                                                                           |
| ----------------- | -------------------------------------------------------------------------------------------------------------- |
| 无登录路由/登录页 | `src/router/index.ts` 仅注册 `/` 与 8 个模型页，无 `/login`、无 404                                            |
| 无路由守卫        | `src/router/index.ts` 无 `beforeEach`，未知路径渲染空白                                                        |
| 无 auth store     | `src/stores/` 仅有 `app.ts`（语言状态）                                                                        |
| 无会话写入方      | `src/api/core/http.ts:51-55` 只从 `localStorage` 读取 `token`，仓库内无写入代码                                |
| 无 401 处理       | `src/api/core/errors.ts` 将 401 归为普通 `http` 错误，仅 toast；`core/http.ts` 无刷新/重放/跳转                |
| 用户菜单为占位    | `src/components/layout/AppUserMenu.vue:43-49` 退出登录只弹“占位”提示                                           |
| Mock 无认证       | `mock/routes.ts:745-820` 所有 `/api/<table>` 直接开放，无 Authorization 校验                                   |
| 传输层可注入钩子  | `createHttp(baseConfig)` 当前无第二个参数，需扩展                                                              |
| 测试基座已具备    | `tests/helpers/mockServer.ts` 已支持临时目录/`MOCK_DELAY`，可扩展 `MOCK_AUTH`                                  |
| E2E 会受影响      | `tests/e2e/users.crud.spec.ts:21`、`tests/e2e/orders.crud.spec.ts:17` 直接访问 `/models/*`，加守卫后必须先登录 |

## 三、目标与边界

### 3.1 本期做

- Mock 认证接口：login / refresh / me / logout。
- 前端 token 存储、自动注入、401 单飞刷新与一次重放。
- auth store、登录页、路由守卫、404 兜底、用户菜单登出。
- Mock 接口鉴权开关（默认开启；测试默认关闭，E2E 开启）。
- 单元 / 组件 / 集成 / E2E 测试与 README 说明。

### 3.2 本期不做

- 不做完整 RBAC、菜单/路由权限过滤、按钮权限与后端权限码对齐。
- 不做 HttpOnly Cookie / CSRF（R9），不引入 SSO / OAuth。
- 不做 ID 字符串化（R6）、字段级校验回填（R8）、上传白名单（R7）。
- 不接真实后端；认证契约以 Mock 为准，后续换后端只替换 `/auth/*` 实现。

### 3.3 登录 UI 原型先行（强制门禁 Gate 1）

登录页是本项目唯一的新增视觉页面，**先出原型、确认后再写 Vue 页面**，避免直接写实现后反复返工。

- **产物**：3 版独立 HTML 原型，放在临时评审目录 `.trae/documents/prototypes/`：
  - `login-a-brand-split.html`：左侧品牌区（品牌名/标语/能力点）+ 右侧登录表单，桌面端优先，移动端折叠为单列。
  - `login-b-centered-card.html`：全屏背景 + 居中卡片，与现有后台壳层最一致，实现成本最低。
  - `login-c-immersive.html`：品牌主色渐变/轻纹理背景 + 半透明卡片，视觉表现更强。
- **统一约束**：
  - 单文件、内联 CSS、无外部依赖，双击即可在浏览器查看；
  - 使用项目品牌色 `#2563eb`、antd 风格圆角/阴影/间距，避免与后台壳层割裂；
  - 每版都提供浅色/深色两种状态、桌面与 375px 宽度；
  - 文案使用与 `auth.*` 一致的中文（用户名、密码、登录、演示账号提示）；
  - 包含 idle / loading / 错误提示三种状态的静态示意。
- **评审维度**：主题一致性、信息层级、移动端、暗色可读性、实现成本。
- **确认方式**：用户选定一版或提出调整意见后，才进入第 3 阶段实现 `LoginView.vue`；未确认前不写 Vue 登录页。
- **已确认方向（2026-12-02）**：采用原型 D v2（品牌分栏 × 沉浸式），左侧品牌区随主题反转，胶囊与盾牌细节沿用原型 C。
- 原型属于临时评审产物，不进入 `src/`；最终是否保留到仓库由用户确认。

## 四、认证契约（Mock 与前端共同遵守）

### 4.1 数据结构

```ts
interface AuthUser {
  id: number
  username: string
  name: string
  avatar?: string
  role: 'admin' | 'viewer'
  permissions: string[] // 本期只保存，不参与菜单/路由过滤
}

interface AuthPayload {
  accessToken: string
  refreshToken: string
  expiresIn: number // 秒
  user: AuthUser
}
```

### 4.2 接口

| 方法 | 路径                | 请求                     | 成功响应                                                      |
| ---- | ------------------- | ------------------------ | ------------------------------------------------------------- |
| POST | `/api/auth/login`   | `{ username, password }` | `{ code: 0, data: AuthPayload }`                              |
| POST | `/api/auth/refresh` | `{ refreshToken }`       | `{ code: 0, data: { accessToken, refreshToken, expiresIn } }` |
| GET  | `/api/auth/me`      | Header Bearer            | `{ code: 0, data: AuthUser }`                                 |
| POST | `/api/auth/logout`  | Header Bearer            | `{ code: 0 }`                                                 |

失败统一为 `{ code: 401, message: '...' }` + HTTP 401；参数缺失返回 400。

### 4.3 演示账号与有效期

- `admin / admin123`：`role: 'admin'`，`permissions` 全量。
- `viewer / viewer123`：`role: 'viewer'`，`permissions: ['view']`。
- access token 默认 900 秒，refresh token 默认 7 天；支持 `MOCK_ACCESS_TTL` / `MOCK_REFRESH_TTL` 环境变量覆盖。
- token 存 Mock 进程内存（重启即失效，可接受）。

### 4.4 接口鉴权开关

- `MOCK_AUTH !== '0'` 时启用：除 `POST /api/auth/login`、`POST /api/auth/refresh`、`GET /api/files/*` 外，所有 `/api/*` 要求 `Authorization: Bearer <accessToken>`。
- `MOCK_AUTH=0` 时只提供认证接口，不校验业务接口（供既有集成测试与临时演示）。
- `GET /api/files/*` 保持公开，保证 `<img>` 可直接加载；这是已知的演示边界，写入 README。
- dev 默认开启；`tests/helpers/mockServer.ts` 默认设为 `0`；E2E server 设为 `1`。

## 五、变更清单

### 5.1 新增文件

| 文件                                      | 作用            | 关键内容                                                                                                                                           |
| ----------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mock/auth.ts`                            | Mock 认证与鉴权 | 账号表、token Map、`handleAuth(req,res,segments)`、`isAuthEnabled()`、`verifyAccessToken(req)`；自带小型 `send`/`readBody`，不反向依赖 `routes.ts` |
| `src/api/authStorage.ts`                  | token 存储单点  | `ACCESS_TOKEN_KEY='token'`、`REFRESH_TOKEN_KEY='refresh-token'`、`readTokens/writeTokens/clearTokens`；兼容 node 无 `localStorage`                 |
| `src/api/authRefresh.ts`                  | 刷新与过期通知  | `refreshAccessToken()` 单飞；裸 axios POST `/auth/refresh`（不走拦截器，避免递归）；`setSessionExpiredHandler` / `notifySessionExpired`            |
| `src/api/auth.ts`                         | 认证业务 API    | `loginApi` / `logoutApi` / `fetchMe`；`AuthUser`、`LoginPayload` 类型；login 请求 `skipAuthRefresh: true`                                          |
| `src/stores/auth.ts`                      | 登录态          | `user` / `loading` / `ready`；`login` / `logout` / `ensureReady` / `clear`；options 风格与 `app.ts` 一致                                           |
| `src/views/LoginView.vue`                 | 登录页          | **Gate 1 原型确认后**再实现：免壳居中/分栏布局（按选定原型）、用户名/密码、提交 loading、演示账号提示、`redirect` 回跳                             |
| `src/views/NotFoundView.vue`              | 404 兜底        | 壳内空状态 + 返回首页                                                                                                                              |
| `src/router/guard.ts`                     | 路由守卫        | `installAuthGuard(router, pinia)`；登录页公开放行、其余要求登录、已登录访问登录页回首页                                                            |
| `src/types/router.d.ts`                   | 路由 meta 类型  | 声明 `RouteMeta { titleKey?: string; requiresAuth?: boolean; public?: boolean }`                                                                   |
| `tests/e2e/support/login.ts`              | E2E 登录助手    | `login(page, username?, password?)`：打开 `/login`、填表、提交、等待跳转                                                                           |
| `tests/e2e/auth.spec.ts`                  | 认证端到端      | 未登录跳转、错误密码、登录成功、退出登录                                                                                                           |
| `tests/unit/httpAuthRefresh.spec.ts`      | 401 刷新单测    | 自定义 axios adapter：首次 401 → 调用 refresh → 重放成功；刷新失败 → 会话过期回调                                                                  |
| `tests/unit/authStore.spec.ts`            | store 单测      | 登录写 token、恢复会话、登出清理、`ensureReady` 失败清理                                                                                           |
| `tests/integration/auth.contract.spec.ts` | 认证契约        | `startMockServer({ auth: true })`：登录、me、无 token 401、带 token 200、refresh 轮换、logout 失效                                                 |

### 5.2 修改文件

| 文件                                                            | 修改内容                                                                                                                                                                         | 原因                               |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `src/api/core/types.ts`                                         | `RequestOptions` 增加 `skipAuthRefresh?: boolean`                                                                                                                                | 登录/刷新请求不应再触发刷新        |
| `src/api/core/http.ts`                                          | 新增 `HttpClientHooks { refresh?, onSessionExpired? }`；`createHttp(baseConfig, hooks?)`；请求失败遇 401 时执行“刷新一次 → 重放一次”，刷新失败调用 `onSessionExpired` 并正常提示 | R5 核心                            |
| `src/api/http.ts`                                               | 创建 client 时注入 `refresh: refreshAccessToken`、`onSessionExpired: notifySessionExpired`                                                                                       | 把认证钩子接到唯一请求实例         |
| `src/api/config.ts`                                             | 不修改 `auth.tokenKey`（继续保持 `'token'`）                                                                                                                                     | 兼容既有 `tests/unit/http.spec.ts` |
| `src/router/index.ts`                                           | 增加 `/login`（免壳、`meta.public`）；`/` 增加 `meta.requiresAuth`；追加 `:pathMatch(.*)*` → `NotFoundView`                                                                      | 路由闭环                           |
| `src/main.ts`                                                   | 创建 pinia 后安装守卫、注册会话过期处理器（清 store + `router.replace('/login?redirect=...')`）                                                                                  | 全局接线                           |
| `src/components/layout/AppUserMenu.vue`                         | 展示当前用户名/首字；退出登录调用 `auth.logout()` 并跳 `/login`；个人中心/偏好设置保留占位                                                                                       | 替换占位行为                       |
| `src/locales/zh-CN.ts` / `en-US.ts`                             | 增加 `auth.*`、`nav.notFound`、`notFound.*`、`common.userMenu.guest`；移除或保留 `logoutPlaceholder` 均可                                                                        | 文案不硬编码                       |
| `mock/routes.ts`                                                | `/api` 分发前先处理 `auth`；按 `isAuthEnabled()` 校验 Bearer（放行登录/刷新与文件 GET）；失败返回 401                                                                            | 接口鉴权                           |
| `tests/helpers/mockServer.ts`                                   | `startMockServer(options?: { auth?: boolean })`；动态 import 前设置并还原 `MOCK_AUTH`                                                                                            | 不破坏既有 508 条测试              |
| `tests/e2e/users.crud.spec.ts`、`tests/e2e/orders.crud.spec.ts` | 用例开头调用 `login(page)` 后再访问 `/models/*`                                                                                                                                  | 守卫上线后必须登录                 |
| `scripts/e2e-server.mjs`                                        | 启动前设置 `process.env.MOCK_AUTH = '1'`                                                                                                                                         | E2E 验证真实鉴权                   |
| `README.md`                                                     | 增加“登录与会话”章节：演示账号、`MOCK_AUTH`、token 键、401 行为、安全边界                                                                                                        | 使用说明                           |
| `vitest.config.ts`                                              | 若新增分支导致 `src/api/core/**` 行覆盖低于 97%，按“实测 - 2”更新阈值                                                                                                            | 项目既定覆盖率策略                 |

## 六、关键实现细节

### 6.1 token 存储

- access token 沿用现有键 `token`，避免修改 `defaultConfig.auth.tokenKey` 与既有测试。
- refresh token 使用 `refresh-token`。
- 所有读写集中在 `src/api/authStorage.ts`，禁止组件直接操作 `localStorage`。

### 6.2 401 单飞刷新

`src/api/authRefresh.ts`：

```ts
let inflight: Promise<boolean> | null = null
export function refreshAccessToken(): Promise<boolean> {
  if (inflight) return inflight
  inflight = doRefresh().finally(() => {
    inflight = null
  })
  return inflight
}
```

- `doRefresh` 使用裸 `axios.post(`${apiConfig.baseURL}/auth/refresh`, { refreshToken })`，不经过 `createHttp` 实例，避免 401 递归。
- 成功：写入新 access/refresh token，返回 `true`。
- 失败/无 refresh token：清空 token，返回 `false`。

`src/api/core/http.ts` 请求执行改为“最多两次”：

1. 首次 401 且 `!skipAuthRefresh` 且存在 `hooks.refresh` → 等待刷新；
2. 刷新成功 → 用同一 `axiosConfig` 重放一次（请求拦截器会重新读取新 token）；
3. 刷新失败或重放仍 401 → 调用 `hooks.onSessionExpired?.()`，再 `notifyError` + 抛出；
4. 初次 401 不提示，避免“刷新成功仍弹登录过期”。

### 6.3 路由守卫

- `/login`：`meta: { public: true, titleKey: 'auth.title' }`。
- `/`：`meta: { requiresAuth: true }`，其子路由自动继承。
- 守卫逻辑：
  1. `to.matched.some(r => r.meta.public)` → 已登录访问 login 则回首页，否则放行；
  2. `await auth.ensureReady()`；
  3. 未登录 → `{ name: 'login', query: { redirect: to.fullPath } }`；
  4. 已登录 → 放行。
- `ensureReady()`：无 access token 直接完成；有 token 则 `fetchMe()`，失败清空会话。
- `redirect` 使用前校验必须以 `/` 开头且不以 `//` 开头，防止开放重定向。

### 6.4 会话过期处理

`main.ts` 在 pinia 创建后注册：

```ts
setSessionExpiredHandler(() => {
  const auth = useAuthStore(pinia)
  auth.clear()
  const current = router.currentRoute.value
  if (current.name !== 'login') {
    router.replace({ name: 'login', query: { redirect: current.fullPath } })
  }
})
```

### 6.5 Mock 鉴权

- `mock/routes.ts` 在 `segments[0] === 'api'` 后优先判断 `segments[1] === 'auth'`。
- `isAuthEnabled()` 在请求时读取 `MOCK_AUTH`，与 `MOCK_DELAY` 风格一致。
- 公开路径：`/api/auth/login`、`/api/auth/refresh`、`GET /api/files/*`。
- 其余路径取 `Authorization: Bearer`，校验 token Map 与过期时间；失败返回 401。
- `logout` 删除 access/refresh token；`refresh` 轮换 refresh token。

### 6.6 登录页实现要求（原型确认后）

- 复用项目现有主题：antd token（主色 `#2563eb`、`darkAlgorithm`）与 Tailwind 的 `bg-ant-*` / `text-ant-*`，不硬编码第二套色板。
- 布局以选定原型为准；桌面与移动端均不出现横向滚动，窄屏表单单列展示。
- 表单行为：用户名/密码必填、Enter 提交、提交中禁用、错误提示来自 `ApiError.message`。
- 可访问性：`label` 与输入框关联，`autocomplete="username"` / `"current-password"`，焦点可见。
- 安全：不回显密码、不做“记住密码”；`redirect` 仅接受以单个 `/` 开头的站内路径。
- 所有文案走 `t('auth.*')`，中英文同步。

## 七、分阶段实施与确认点

> 按用户要求分阶段推进：每个阶段结束先运行该阶段验证并汇报，确认后再进入下一阶段，不一次性铺开。

### 阶段 0：登录 UI 原型（Gate 1）

1. 产出 `.trae/documents/prototypes/` 下 3 版 HTML 原型。
2. 自检浅色/深色、桌面/移动端、loading/错误态。
3. 提交给用户评审，选定一版或收敛调整意见。
4. **用户确认前不写 `LoginView.vue`。**

### 阶段 1：Mock 认证 + 传输层（Gate 2）

1. 新增 `mock/auth.ts`，接入 `mock/routes.ts`；扩展 `tests/helpers/mockServer.ts`（默认 `MOCK_AUTH=0`）。
2. 新增 `authStorage.ts`、`authRefresh.ts`，扩展 `core/http.ts` hooks，接线 `src/api/http.ts`。
3. 验证：auth 契约集成测试、401 刷新/重放单测通过；既有 508 条用例不回归。
4. 汇报结果，确认后进入阶段 2。

### 阶段 2：会话与路由

1. 新增 `src/api/auth.ts`、`src/stores/auth.ts`。
2. `router/guard.ts`、`router/index.ts`（`/login`、404）、`main.ts` 会话过期接线。
3. 验证：登录态恢复、守卫跳转、401 跳登录的手工/单测验证。

### 阶段 3：登录页与壳层

1. 按 Gate 1 选定原型实现 `LoginView.vue`、`NotFoundView.vue`。
2. 更新 `AppUserMenu.vue`、中英文语言包。
3. 验证：登录/登出/回跳/错误提示/移动端与暗色。

### 阶段 4：测试、E2E 与收尾

1. 补齐组件/集成/E2E 用例，更新两个既有 E2E 用例与 `scripts/e2e-server.mjs`。
2. 更新 README；按实测校准覆盖率阈值。
3. 全量验证并汇报。

## 八、测试与验收

### 8.1 自动化测试

| 层级 | 用例                                                                                                                           |
| ---- | ------------------------------------------------------------------------------------------------------------------------------ |
| 单元 | 401 → refresh → 重放成功；刷新失败 → 过期回调；并发 401 只刷新一次；auth store 登录/恢复/登出                                  |
| 组件 | 登录页渲染、必填校验、提交调用 store、错误提示                                                                                 |
| 集成 | 登录成功/失败、me、无 token 401、带 token 200、refresh 轮换、logout 后旧 token 失效                                            |
| E2E  | 未登录访问 `/models/users` → 跳 `/login`；错误密码提示；登录 → 首页/模型页；退出 → 回登录页；原 users/orders CRUD 在登录后通过 |

### 8.2 手工验收

1. 登录页视觉与 Gate 1 选定原型一致（浅色/深色、桌面/375px、loading/错误态）。
2. `pnpm dev`，访问 `/models/users` → 跳 `/login`。
3. 错误密码提示“用户名或密码错误”。
4. `admin/admin123` 登录 → 回跳 `/models/users`，列表正常。
5. 刷新页面 → 仍保持登录。
6. 将 `MOCK_ACCESS_TTL=1` 后重新登录，等待 2 秒再查询 → 自动刷新并成功返回，页面不跳登录。
7. 手动删除 `refresh-token` 或重启 dev server 后再查询 → 自动跳登录。
8. 退出登录 → 回 `/login`，再访问 `/models/*` 仍被拦截。
9. 访问不存在路径 → 登录后显示 404 页面。

### 8.3 命令

```bash
pnpm run type-check
pnpm run lint
pnpm run test:run
pnpm run test:coverage
pnpm run test:e2e
pnpm run build
```

## 九、假设与风险

| 项                | 说明                                                                                         |
| ----------------- | -------------------------------------------------------------------------------------------- |
| token 存储        | 使用 localStorage，存在 XSS 可读风险；本期仅满足最小闭环，SEC-02 仍按后续安全项跟踪          |
| 文件 GET 公开     | `<img>` 无法携带 Bearer，本期放行；真实后端应使用签名 URL 或 Cookie                          |
| Mock token 内存态 | dev server 重启后会话失效，属预期行为                                                        |
| 既有测试          | `MOCK_AUTH` 默认关闭于测试助手，508 条用例不应受影响；E2E 显式开启                           |
| 权限码            | 仅保存不消费，菜单/路由权限过滤留待下一阶段                                                  |
| 覆盖率            | 新增 401 分支可能拉低 `src/api/core/**` 行覆盖；优先补测，确需调整时按“实测 - 2”更新阈值     |
| UI 原型门禁       | 阶段 0 未获确认前不实现登录页；原型为临时文件，是否保留待用户决定                            |
| 回滚              | 移除 `MOCK_AUTH=1` 即可关闭接口鉴权；前端守卫可通过路由 meta/代码回退，影响面集中在 7 个文件 |

## 十、完成定义（DoD）

- 阶段 0 的 3 版登录页原型已提交评审，用户已选定/确认最终方向。
- 未登录访问任意受保护页面均跳 `/login`，登录后回跳原地址。
- 登录态刷新页面保持；登出清理会话并回登录页。
- 401 只触发一次刷新，成功后原请求自动重放；失败统一跳登录。
- Mock 在 `MOCK_AUTH=1` 时对业务接口校验 Bearer，无 token 返回 401。
- 登录页在浅色/深色、桌面/移动端与选定原型一致。
- 新增/修改用例全部通过，`test:run`、`test:coverage`、`test:e2e`、`build` 全绿。
- README 同步演示账号、开关与会话行为。

## 十一、执行记录（2026-12-02）

阶段 0–4 全部完成，最终验证结果：

| 命令                     | 结果                                            |
| ------------------------ | ----------------------------------------------- |
| `pnpm run type-check`    | 通过                                            |
| `pnpm run lint`          | 通过                                            |
| `pnpm run test:run`      | 60 个文件 / 531 条用例全部通过                  |
| `pnpm run test:coverage` | 通过（阈值未调整）                              |
| `pnpm run test:e2e`      | 5 条 E2E 全部通过（认证 3 + users/orders CRUD） |
| `pnpm run build`         | 通过                                            |

阶段 4 交付物：

- `tests/components/LoginView.spec.ts`：渲染、必填校验、提交调用 store、失败提示。
- `tests/e2e/support/login.ts` + `tests/e2e/auth.spec.ts`：登录助手与认证主链路。
- `tests/e2e/users.crud.spec.ts` / `orders.crud.spec.ts`：改为先登录再进入业务页。
- `scripts/e2e-server.mjs`：显式设置 `MOCK_AUTH=1`，覆盖真实 Bearer 校验。
- `README.md`：更新后台壳层描述、快速开始，并新增「登录与会话」章节与安全边界说明。

## 十二、收尾修正（2026-12-03）

评审后按下述约定收尾：

- 登录表单不再预填账号密码（演示账号仅保留提示文案），组件/E2E 用例改为显式填写。
- Mock 登录参数缺失返回 400；认证契约新增缺参用例。
- `redirect` 校验额外拒绝反斜杠，防止 `/\evil.com` 类开放重定向。
- 移除未被守卫消费的 `meta.requiresAuth`：仅保留 `public` 白名单，守卫明确为 fail-closed（除显式 public 外一律要求登录）。
- 新增自动化：E2E 刷新页面保持登录态、登录后访问未知路径显示 404；集成用例覆盖 access token 过期（`MOCK_ACCESS_TTL=1`）后 refresh 可继续访问。
- 登录页示例「测试文件」更新为 60。
- §5.1 中 `authStorage` 的 API 名以实现为准：`getAccessToken` / `getRefreshToken` / `saveTokens` / `clearTokens`。
