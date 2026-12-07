# RBAC 文档索引

按时间线排列，记录从「登录后仍有权限缺口」到「角色管理 + 动态授权」的演进过程。

| 文档                                                                                           | 日期       | 内容                                                                   |
| ---------------------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------- |
| [rbac-permission-closure-plan-2026-12-04.md](./rbac-permission-closure-plan-2026-12-04.md)     | 2026-12-04 | 菜单键 / 动作码两层 RBAC 闭环：路由守卫、菜单过滤、按钮权限、Mock 授权 |
| [rbac-resource-permissions-plan-2026-12-05.md](./rbac-resource-permissions-plan-2026-12-05.md) | 2026-12-05 | 资源级动作码 `model.<table>:<action>`，移除 `ModelDef.permissions`     |
| [rbac-role-management-plan-2026-12-06.md](./rbac-role-management-plan-2026-12-06.md)           | 2026-12-06 | 角色数据化、权限矩阵、账号绑定、动态解析与前端热更新                   |
| [rbac-completeness-review-2026-12-06.md](./rbac-completeness-review-2026-12-06.md)             | 2026-12-06 | 完整度复盘与后续待办：`view` 语义修正、矩阵批量、覆盖率、可访问性等    |
| [rbac-session-consistency-plan-2026-12-07.md](./rbac-session-consistency-plan-2026-12-07.md)   | 2026-12-07 | 跨标签页 / 聚焦权限刷新、账号绑定持久化、种子版本迁移                  |

补充说明：

- 登录 / 会话闭环（token、401 刷新、路由守卫）属于认证基础设施，文档仍在 `docs/auth-login-session-closure-plan-2026-12-02.md`。
- 项目级评审与安全边界见 `docs/project-review-2026-11-24.md`。
