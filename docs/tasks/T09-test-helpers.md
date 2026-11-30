# T09 测试助手基座（mockServer / httpClient / msw）

- 阶段：2（M3）
- 优先级：P0
- 依赖：T08

## 背景

契约用例与交互用例都需要统一的启动/清理逻辑，避免每个 spec 各写一遍端口、临时目录与生命周期。

## 范围

- [ ] `tests/helpers/mockServer.ts`
  - [ ] 创建临时数据目录，注入 `MOCK_DATA_DIR` 与 `MOCK_DELAY=0`
  - [ ] 动态 `import()` 真实 `handleRequest`，按需 `http.createServer`
  - [ ] 返回 `{ baseURL, dispose }`，`dispose` 关闭服务并清理临时目录
  - [ ] 每个文件独立端口，避免并发冲突
- [ ] `tests/helpers/httpClient.ts`
  - [ ] `createHttp(resolveConfig(defaultConfig, { baseURL }))`，与前端调用链一致
- [ ] `tests/helpers/msw.ts`
  - [ ] 统一 `setupServer`、默认 handlers、`beforeAll/afterEach/afterAll`
  - [ ] 默认 handlers 复用 `mock/seed.ts` 的纯种子函数
- [ ] 示例用例：一个文件同时验证 mockServer 与 httpClient 可联通

## 交付标准

1. 任意 spec 只需 2 行即可获得可用的 `baseURL` 与 `dispose`。
2. 并发运行 3 个使用 mockServer 的 spec 不出现端口冲突或数据串扰。
3. 测试结束后临时目录被删除，无残留。
4. MSW 助手默认 handler 可被单条用例覆盖，且 `afterEach` 恢复。

## 验证方式

```bash
pnpm exec vitest run tests/integration --pool=threads
```

## 文档同步

- `docs/testing-standards.md` 助手使用章节补 3 个示例片段。

## 风险

- 动态 import 与 Vitest 模块缓存的交互容易导致环境变量不生效，需在助手里断言一次 `DATA_DIR` 实际指向临时目录。
- 端口分配建议由系统分配（`listen(0)`）后读取实际端口，避免硬编码。
