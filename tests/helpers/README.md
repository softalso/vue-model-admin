# 测试助手目录（T09 已落地）

- `mockServer.ts`：起真实 `mock/routes.ts`（临时数据目录 + 零延迟 + 随机端口），返回 `{ baseURL, dispose }`。
- `httpClient.ts`：与前端同一条 `createHttp` 调用链，`baseURL` 指向测试服务。
- `msw.ts`：交互层 MSW 基座，默认 handlers 复用 `mock/seed.ts`，单条用例可覆盖并自动恢复。

使用示例见 docs/testing-standards.md §3.6。
变更需按 docs/testing-standards.md §4 由测试基建 owner 评审。
