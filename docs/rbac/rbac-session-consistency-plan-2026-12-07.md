# RBAC 会话一致性与数据持久化实施计划

- 制定日期：2026-12-07
- 目标分支：`feature/rbac-session-consistency`
- 前置文档：
  - `docs/rbac/rbac-completeness-review-2026-12-06.md`（R3、R4、N4 遗留项）
  - `docs/rbac/rbac-role-management-plan-2026-12-06.md`
- 范围：跨标签页 / 跨会话权限刷新、账号绑定持久化、`refreshUser` 错误语义、种子版本迁移
- 不做（本轮明确后置）：角色编辑版本号 / 并发 409（N5）、RBAC 审计日志（N6）

## 一、要解决的问题

| 编号 | 问题                                           | 影响                                                                           |
| ---- | ---------------------------------------------- | ------------------------------------------------------------------------------ |
| N1   | 管理员修改其他账号角色后，对方已打开页面不刷新 | 接口已实时 403，但菜单 / 按钮 / 页签仍是旧状态，UX 割裂                        |
| N2   | 账号 `roleCode` 只存进程内存                   | mock 重启后绑定丢失，与角色落盘不一致                                          |
| N3   | `refreshUser` 对网络错误也清会话               | 角色保存后的瞬时网络抖动会把用户登出                                           |
| N4   | `roles.json` 只在首次落盘时播种                | 种子变更无法传递到已有环境，旧动作码 / 缺失系统角色只能靠 `effectiveRole` 兜底 |

## 二、方案

### 2.1 跨标签页 / 聚焦刷新

- 新增 `src/api/permissionRefresh.ts`：单飞 + 最小间隔的权限同步入口，由 `main.ts` 注入 `auth.refreshUser()`，避免 api 层反向依赖 store。
- `src/api/core/http.ts` 增加 `onForbidden` hook：403 时静默同步一次权限；`fetchMe` 标记 `skipPermissionRefresh`，避免递归。
- 新增 `src/composables/useAuthSync.ts`，在 `AdminLayout` 挂载：
  - `focus` / `visibilitychange`（可见时）触发刷新，最小间隔 30s；
  - `BroadcastChannel('vma:rbac-changed')` 接收其他标签页的角色变更广播；
  - `RoleView` 保存 / 删除 / 账号改绑成功后广播；收到远端广播时重新拉取角色列表与矩阵元数据。
- 前端只做体验收敛；Mock / 真实后端仍是授权强制点。

### 2.2 账号绑定持久化

- 账号改存 `mock/data/accounts.json`，与 `roles.json` 同样通过 `openTable` 落盘。
- `listAccounts` / `accountById` / `accountByUsername` / `bindAccountRole` / `transferAccounts` 改为异步；成员数基于账号快照计算，保证同一响应内一致。
- admin 账号仍固定绑定 `admin` 角色，迁移时强制修正。

### 2.3 `refreshUser` 错误语义

- 仅 `status === 401` 清理会话并登出；
- 网络 / 超时等瞬时故障保留 `user` 与 token，返回 `null`，等待聚焦 / 广播 / 下次操作重试；
- `ensureReady` 维持 fail-closed（首次恢复失败仍清理），避免无菜单空壳页面。

### 2.4 种子版本迁移

- `JsonDb` 支持 `seedVersion` + `migrate`：文件 `_meta.seedVersion` 与当前版本不一致时迁移并回写。
- `roles` 迁移：清洗已下线菜单 / 非法动作，强制 admin / viewer 系统角色，admin 菜单与权限清空，缺失系统角色补种，重复编码去重。
- `accounts` 迁移：丢弃非法 / 重复账号，admin 强制绑定 admin，缺失演示账号补种，保留已有绑定。
- 提供 `pnpm mock:reset-rbac` 删除 `roles.json` / `accounts.json`，下次启动按最新种子重建。

## 三、变更清单

| 文件                                             | 内容                                                            |
| ------------------------------------------------ | --------------------------------------------------------------- |
| `mock/db.ts` / `mock/types.ts`                   | `TableOptions`、`seedVersion`、`migrate` 与 `_meta.seedVersion` |
| `mock/roles.ts`                                  | 账号落盘、异步账号 API、角色 / 账号迁移                         |
| `mock/auth.ts` / `mock/routes.ts`                | 等待异步账号查询与角色视图                                      |
| `src/stores/auth.ts`                             | `refreshUser` 仅 401 清理会话                                   |
| `src/api/permissionRefresh.ts`                   | 新增：单飞 + 最小间隔的权限同步                                 |
| `src/api/core/http.ts` / `src/api/core/types.ts` | `onForbidden` hook 与 `skipPermissionRefresh`                   |
| `src/api/http.ts` / `src/main.ts`                | 注册 403 同步与刷新实现                                         |
| `src/composables/useAuthSync.ts`                 | 新增：聚焦刷新 + BroadcastChannel                               |
| `src/components/layout/AdminLayout.vue`          | 挂载 `useAuthSync`                                              |
| `src/modules/system/roles/RolesView.vue`         | 变更后广播、远端变更重载                                        |
| `src/locales/*`                                  | 成员提示改为「聚焦 / 刷新自动生效」                             |
| `scripts/reset-rbac-data.mjs` / `package.json`   | `mock:reset-rbac`                                               |
| `README.md`                                      | 持久化、跨标签页同步、种子迁移说明                              |
| `tests/unit/permissionRefresh.spec.ts`           | 新增：单飞 / 间隔 / 失败降级                                    |
| `tests/unit/useAuthSync.spec.ts`                 | 新增：聚焦、广播、卸载清理                                      |
| `tests/unit/roles.migration.spec.ts`             | 新增：角色 / 账号迁移、JsonDb 版本迁移                          |
| `tests/unit/authStore.spec.ts`                   | 401 清理 vs 网络错误保留会话                                    |
| `tests/integration/roles.contract.spec.ts`       | 账号绑定落盘断言                                                |

## 四、验收

- 两个标签页 / 两个浏览器：管理员改角色后，对方聚焦或收到广播时菜单、按钮、页签收敛；失去菜单的当前路由跳 `/forbidden`。
- 同一账号在标签页 A 改绑角色，标签页 B 自动刷新。
- 403 触发一次静默同步；`fetchMe` 不递归。
- 重启 mock 后账号绑定仍保留。
- 旧 `roles.json` / `accounts.json` 首次读取自动迁移并回写 `seedVersion`。
- `pnpm mock:reset-rbac` 后重启恢复种子。
- `pnpm type-check` / `pnpm lint` / `pnpm test:run` / `pnpm test:coverage` / `pnpm build` 全绿。

## 五、执行记录（2026-12-07）

### 5.1 实施结果

- N1：`useAuthSync` + `permissionRefresh` + 403 hook 已落地；角色保存 / 删除 / 账号改绑后广播，其他标签页刷新会话并重载角色数据。
- N2：账号绑定改存 `mock/data/accounts.json`，契约测试断言落盘；admin 账号迁移时强制绑定 admin。
- N3：`refreshUser` 仅 401 清理会话，网络错误保留登录态；`ensureReady` 保持 fail-closed。
- N4：`JsonDb` 支持 `seedVersion` / `migrate`；角色 / 账号种子迁移已接入，`pnpm mock:reset-rbac` 可回到最新种子。

### 5.2 验证结果

| 命令                 | 结果                                                                             |
| -------------------- | -------------------------------------------------------------------------------- |
| `pnpm type-check`    | 通过                                                                             |
| `pnpm lint`          | 通过                                                                             |
| `pnpm format:check`  | 通过                                                                             |
| `pnpm test:run`      | 73 个文件 / 620 条用例全部通过                                                   |
| `pnpm test:coverage` | 语句 80.62% / 分支 78.74% / 函数 77.17% / 行 82.22%；`src/composables` 行 98.07% |
| `pnpm test:e2e`      | 15 条全部通过                                                                    |
| `pnpm build`         | 通过（保留既有 chunk 体积警告）                                                  |

### 5.3 已知边界

- `ensureReady` 首次会话恢复仍按 fail-closed 处理：网络错误会清理本地会话并回登录页。
- 跨标签页同步依赖 BroadcastChannel；不支持该 API 的浏览器仅依靠聚焦 / 可见性刷新。
- 角色菜单之外的服务端数据（如角色列表）在远端变更后会重载，但正在编辑的弹窗内容不会自动合并。
- 并发编辑仍为后写覆盖，审计日志仍按计划后置（N5 / N6）。
