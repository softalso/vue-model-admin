<!-- antdv-next-cli setup start -->

## Antdv Next CLI MCP

在本仓库编写 Antdv Next 组件代码前，请优先使用已配置的 `antdv` MCP server 查询 API，不要凭记忆猜测：

- 用 `antdv_info` 查组件 props / 事件 / slot、默认值、常用 props 及原生 HTML 元素提示。
- 需要完整的组件 API 文档时用 `antdv_doc`。
- 生成不平凡的用法示例前，先用 `antdv_demo` 获取官方 demo 作起点。
- 主题、token 与设计语言相关工作用 `antdv_token` 和 `antdv_next_md`。
- 自定义 `class` 或 `styles` slot 时用 `antdv_semantic`。

CLI 兜底指南与项目本地 agent 指令见已安装的技能 `.\.claude\skills\antdv\SKILL.md`。

<!-- antdv-next-cli setup end -->

## 全局规则

- 除非用户明确指定，所有输出一律使用中文。
