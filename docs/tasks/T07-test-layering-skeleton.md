# T07 测试目录骨架、分层脚本与卫生检查

- 阶段：1（M2）
- 优先级：P1
- 依赖：T06

## 背景

`tests/` 目前只有 `unit/`，无法按层执行或按层设门禁；也缺少对 `it.only`、无 issue 的 `skip/fails` 的自动检查。

## 范围

- [ ] 建目录：`tests/{components,integration/contract,e2e,helpers,fixtures}`
- [ ] `package.json` 新增脚本：`test:unit`、`test:components`、`test:integration`、`test:e2e`
- [ ] `vitest.config.ts`：按目录配置 include/exclude，确保各层互不干扰
- [ ] 每层落 1 个可跑通的示例用例
  - [ ] 组件：`ProTable` 最小渲染（`@vitest-environment jsdom`）
  - [ ] 契约：`users` 一条分页查询（依赖 T08/T09，可先占位 skip 并标注阻塞任务）
  - [ ] 集成：一条 MSW 列表链路（可在 T13 替换为正式用例）
- [ ] `scripts/check-test-hygiene.mjs`
  - [ ] 禁止 `it.only`
  - [ ] `it.skip` / `it.fails` / `it.todo` 必须带 issue 或任务编号
  - [ ] 输出违规文件与行号，非零退出
- [ ] CI 增加卫生检查步骤（可在 T02 的 job 内追加）

## 交付标准

1. 四个脚本可独立运行，`test:unit` 不加载 jsdom。
2. 对一条故意添加的 `it.only`，卫生检查返回非零并指出位置。
3. 示例用例在无网络、无真实数据目录的情况下可跑通。
4. CI 运行时间增量 < 15 秒。

## 验证方式

```bash
pnpm run test:unit
pnpm run test:components
node scripts/check-test-hygiene.mjs
```

## 文档同步

- `docs/testing-standards.md` 的目录章节与脚本命令必须与实现一致。

## 风险

- 契约示例依赖 T08/T09，未完成时应显式 `skip` 并挂任务号，禁止写成空 `expect(true)`。
- 分层脚本若重复加载 setup，会造成环境差异，需统一 `setupFiles` 配置。
