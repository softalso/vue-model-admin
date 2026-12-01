# 端到端用例（Playwright）

2026-12-01（T22 前置）接入 Playwright。E2E 的定义仍是「真实浏览器 + 完整应用 + 真实路由 +
真实 mock 服务」，与 vitest 的 unit / components / integration 分层互不重叠
（见 [testing-standards.md §2](../../docs/testing-standards.md#二四层判定标准)）。

## 运行

```bash
pnpm test:e2e
```

- 首次运行需安装浏览器：`pnpm exec playwright install chromium`。
- 失败产物：`test-results/`（截图、trace）；HTML 报告：`playwright-report/index.html`。
- `tests/e2e` 已从 vitest 的 `projects` 移除，`pnpm test:run` 不会再执行本目录。

## 环境与数据隔离

`playwright.config.ts` 的 `webServer` 调用 [scripts/e2e-server.mjs](../../scripts/e2e-server.mjs)：

- 每次运行创建临时 `MOCK_DATA_DIR`，使用新种子库，**不写仓库 `mock/data`**；
- `MOCK_DELAY=0`，去掉模拟延迟；
- 固定端口 `127.0.0.1:4173`，`workers: 1` 串行执行，避免同表并发写。

用例内再用唯一姓名 / 订单号做数据标识，保证失败重跑不会与上次残留行重名。

应用当前无登录页与路由守卫，用例直接进入 `/models/<key>`，不再写「登录后」前置。

## 命名与定位

- 文件名统一 `<被测对象>.spec.ts`，例如 `users.crud.spec.ts`、`orders.crud.spec.ts`。
- 优先 `getByRole` / `getByRole(..., { name })`。
- **弹窗内不要用 `getByLabel`**：搜索表单与弹窗表单的字段 id 相同（都来自 schema prop），
  `getByLabel` 会解析到弹窗外那个控件；改用弹窗作用域内的 `getByRole` + 可访问名。
- 表格行以 `tr[data-row-key]` 为锚点；断言数据行，不断言中文提示文案。
- antd 会给双汉字按钮文案插入空格（可访问名为「新 增」「查 询」），用 `/新\s*增/` 这类正则匹配。
- 删除确认框的主按钮文案由 `useModelCrud` 定制为「删除」，不是默认的「确定」。

## CI

E2E 不进入 PR 必过门禁（[ci.yml](../../.github/workflows/ci.yml) 的六项不含 e2e），
按路线图约定走每日定时 / 合并前手动执行。
