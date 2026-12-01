# T07 测试目录骨架、分层脚本与卫生检查

- 阶段：1（M2）
- 优先级：P1
- 依赖：T06

## 背景

`tests/` 目前只有 `unit/`，无法按层执行或按层设门禁；也缺少对 `it.only`、无 issue 的 `skip/fails` 的自动检查。

## 范围

- [x] 建目录：`tests/{components,integration/contract,e2e,helpers,fixtures}`
- [x] `package.json` 新增脚本：`test:unit`、`test:components`、`test:integration`、`test:e2e`
- [x] `vitest.config.ts`：按目录配置 include/exclude，确保各层互不干扰
- [x] 每层落 1 个可跑通的示例用例
  - [x] 组件：`ProTable` 最小渲染（`@vitest-environment jsdom`）
  - [x] 契约：`users` 一条分页查询（依赖 T08/T09，可先占位 skip 并标注阻塞任务）
  - [x] 集成：一条 MSW 列表链路（可在 T13 替换为正式用例）
- [x] `scripts/check-test-hygiene.mjs`
  - [x] 禁止 `it.only`
  - [x] `it.skip` / `it.fails` / `it.todo` 必须带 issue 或任务编号
  - [x] 输出违规文件与行号，非零退出
- [x] CI 增加卫生检查步骤（可在 T02 的 job 内追加）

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

---

## 完成说明（2026-11-30）

### 交付物

| 类型     | 内容                                                                                                                        |
| -------- | --------------------------------------------------------------------------------------------------------------------------- |
| 目录     | `tests/{components,integration/contract,e2e,helpers,fixtures}`，`helpers` / `fixtures` / `e2e` 带 README 说明               |
| 分层配置 | `vitest.config.ts` 用 `test.projects` 声明 `unit` / `components` / `integration` / `e2e` 四个 project                       |
| 脚本     | `test:unit`、`test:components`、`test:integration`、`test:e2e`、`test:hygiene`                                              |
| 示例用例 | `tests/components/ProTable.spec.ts`（2 条）、`tests/integration/orders.list-flow.spec.ts`（2 条）、contract/e2e 占位各 1 条 |
| 卫生检查 | `scripts/check-test-hygiene.mjs`：`.only` 直接拦截，`skip/fails/todo` 需在上下 2 行内带 `#123` / `Txx` / `CQ-xx` / 链接     |
| CI       | 阶段 0 的 job 内新增「测试卫生检查」步骤，位于 lint 之后、测试之前                                                          |
| 配套修复 | `src/locales/index.ts` 对 `localStorage` / `navigator` / `document` 加 `typeof` 守卫，解除 6 个单元用例的 jsdom 依赖        |

关键实现说明（避免后续踩坑）：

- **根配置不能再写 `include`**：一旦根 `test` 也有 include，Vitest 会把根当成额外 project，`--project unit` 会连其他目录一起跑（实测 components 层跑了 22 个文件）。用例归属只由各 project 的 `include` 决定。
- **各 project 必须 `extends: true`**：否则拿不到根配置的 plugins / alias，`.vue` 用例无法解析。
- **MSW 3 的选项名是 `onUnhandledFrame`**，不是 v2 的 `onUnhandledRequest`，写错只会在 `vue-tsc` 报 TS2353。

### 验证记录

```bash
pnpm test:unit         # Test Files 19 passed / Tests 209 passed
pnpm test:components   # Test Files 1 passed  / Tests 2 passed（ProTable 渲染 2 行 / 空态 0 行）
pnpm test:integration  # Test Files 1 passed | 1 skipped / Tests 2 passed | 1 skipped
pnpm test:e2e          # Test Files 1 skipped / Tests 1 skipped（Playwright 未接入，占位）
pnpm test:run          # Test Files 21 passed | 1 skipped / Tests 213 passed | 1 skipped
pnpm test:coverage     # 退出码 0，阈值 G0-2 仍生效
pnpm run lint          # 通过
pnpm run type-check    # 通过
node scripts/check-test-hygiene.mjs   # 通过：无 .only，skip/fails/todo 均带追踪编号
```

**交付标准 2（构造验证）**：临时创建 `tests/hygiene-probe.spec.ts`，写入一条 `it.only` 与一条无编号 `it.skip`：

```text
[test-hygiene] 发现 2 处违规：
  tests\hygiene-probe.spec.ts:4 禁止提交 .only（会让其余用例静默跳过）
  tests\hygiene-probe.spec.ts:6 skip/fails/todo 缺少追踪编号（issue 链接或 Txx / CQ-xx）
exit=1
```

验证后已删除该探针文件，`git status` 无残留。

**交付标准 3（无网络 / 无真实数据目录）**：集成示例全部走 MSW 内存桩（`http://api.test`），契约与 e2e 为 `it.skip` 占位，未读写 `mock/data`；`afterEach` 重置 handler，连跑结果一致。

**交付标准 4（CI 增量）**：卫生检查是单文件 Node 脚本，扫描 22 个用例文件，实测 < 100ms，远低于 15s 上限。

### 偏差记录：`test:unit` 与 jsdom

交付标准要求「`test:unit` 不加载 jsdom」，实际为「**默认 node，3 个文件显式豁免**」：

| 文件                           | 仍需 jsdom 的原因                                                  | 处理                                           |
| ------------------------------ | ------------------------------------------------------------------ | ---------------------------------------------- |
| `tests/unit/http.spec.ts`      | 鉴权用例直接读写 `localStorage` 的 token 来断言 `Authorization` 头 | 保留豁免；待 T09 提供 storage 替身后可改 node  |
| `tests/unit/theme.spec.ts`     | 被测对象 `useDarkMode` 依赖 `window.matchMedia` 与 `localStorage`  | 保留豁免（DOM 是被测行为本身，非测试设施缺失） |
| `tests/unit/spotlight.spec.ts` | 被测对象依赖 `document`、View Transitions API                      | 保留豁免（同上）                               |

已由本任务消除的 jsdom 依赖共 6 个文件：`retry`、`useCrudTable`、`errors`、`app`、`httpThin` 改为 node 运行（前 4 个是靠 `locales` 守卫，后 1 个是删掉无意义的 `localStorage.clear`；`http.spec` 因真实使用 token 保留）。三个豁免文件均已按 `docs/testing-standards.md` §3.4 在文件头写明原因。

### 后续任务约束

- T08 / T09 完成后，把 `tests/integration/contract/users.query.spec.ts` 与 `tests/helpers/*` 的占位替换为真实基座，契约层必须跑 `mock/routes.ts`。
- T13 用正式 MSW 交互用例替换 `orders.list-flow.spec.ts` 的示例断言。
- T14 / T15 扩充组件用例时沿用 `ProTable.spec.ts` 的挂载方式（i18n + memory router）。
- T19 未接入 Playwright（2026-12-01 决策暂不接入），`tests/e2e/orders.crud.spec.ts` 继续保留占位；待 T22 巡检前重新评估，接入时替换为真实流程。
