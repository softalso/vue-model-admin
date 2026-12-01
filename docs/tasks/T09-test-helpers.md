# T09 测试助手基座（mockServer / httpClient / msw）

- 阶段：2（M3）
- 优先级：P0
- 依赖：T08

## 背景

契约用例与交互用例都需要统一的启动/清理逻辑，避免每个 spec 各写一遍端口、临时目录与生命周期。

## 范围

- [x] `tests/helpers/mockServer.ts`
  - [x] 创建临时数据目录，注入 `MOCK_DATA_DIR` 与 `MOCK_DELAY=0`
  - [x] 动态 `import()` 真实 `handleRequest`，按需 `http.createServer`
  - [x] 返回 `{ baseURL, dispose }`，`dispose` 关闭服务并清理临时目录
  - [x] 每个文件独立端口，避免并发冲突
- [x] `tests/helpers/httpClient.ts`
  - [x] `createHttp(resolveConfig(defaultConfig, { baseURL }))`，与前端调用链一致
- [x] `tests/helpers/msw.ts`
  - [x] 统一 `setupServer`、默认 handlers、`beforeAll/afterEach/afterAll`
  - [x] 默认 handlers 复用 `mock/seed.ts` 的纯种子函数
- [x] 示例用例：一个文件同时验证 mockServer 与 httpClient 可联通

## 交付标准

1. 任意 spec 只需 2 行即可获得可用的 `baseURL` 与 `dispose`。
2. 并发运行 3 个使用 mockServer 的 spec 不出现端口冲突或数据串扰。
3. 测试结束后临时目录被删除，无残留。
4. MSW 助手默认 handler 可被单条用例覆盖，且 `afterEach` 恢复。

## 验证方式

```bash
pnpm exec vitest run tests/integration --pool=threads
```

## 验证记录（2026-11-30）

- `tests/integration` 全绿（4 passed / 1 skipped），示例用例 2 条覆盖「真实路由回包 + 临时目录落盘」。
- 并发：将示例复制为 3 个 spec 后以 `--pool=threads` 执行，8 passed，端口与数据目录互不干扰；
  运行结束 `%TEMP%/vma-mock-*` 残留数为 0。
- MSW：临时 spec 验证「默认 handler → `server.use` 覆盖 → 下一用例恢复默认」3 条通过（验证后删除）。
- `pnpm type-check`、eslint、prettier、`pnpm test:hygiene` 均通过。
- 附带改动：`tsconfig.app.json` 的 `types` 增加 `node`（`tests/helpers` 使用 `node:http` / `node:fs`）。

## 文档同步

- `docs/testing-standards.md` 助手使用章节补 3 个示例片段。

## 风险

- 动态 import 与 Vitest 模块缓存的交互容易导致环境变量不生效，需在助手里断言一次 `DATA_DIR` 实际指向临时目录。
- 端口分配建议由系统分配（`listen(0)`）后读取实际端口，避免硬编码。
