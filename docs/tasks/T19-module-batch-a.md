# T19 业务模块补测：批次 A（users / orders）

- 阶段：3（M4）
- 优先级：P0
- 依赖：T17
- 状态：已完成（2026-12-01；E2E 暂不接入，占位保留，T22 前重评）

## 背景

P0 模块承担登录态与交易主链路，影响面最大，但当前完全没有模块级用例，覆盖率也不统计。本任务同时验证阶段 2 的组件与集成基座是否可复用。

## 范围

- [x] `tests/unit/`：users、orders 的模型定义与字段派生
  - [x] `tests/unit/users.model.spec.ts`：13 条，覆盖字段声明、列/搜索派生、提交载荷语义
  - [x] `tests/unit/orders.model.spec.ts`：15 条，额外直接执行 `formLayout` render 节点
- [x] `tests/integration/`：各一条核心链路
  - [x] users：列表筛选 → 分页 → 编辑 → 刷新（`tests/integration/users.edit-flow.spec.ts`，4 条）
  - [x] orders：列表筛选 → 排序 → 单删 → 勾选清理（`tests/integration/orders.crud-flow.spec.ts`，4 条）
- [ ] `tests/e2e/`：各 1 条核心流程（暂不接入 Playwright，保留占位）
  - [x] 已建 `tests/e2e/users.crud.spec.ts` 与 `tests/e2e/orders.crud.spec.ts` 占位
  - [x] 阻塞原因：仓库尚未接入 Playwright；应用当前无登录页与路由守卫，真实阻塞是运行器与测试数据隔离。未用长期 `skip` 掩盖，已在文件头与 `tests/e2e/README.md` 标注
- [x] 回归：模块相关历史缺陷逐条补 1 条
  - CQ-01 数组查询：`tests/unit/users.model.spec.ts` + 既有 `contract/users.query.spec.ts`
  - CQ-02 编辑清空：`users.edit-flow.spec.ts` 的 CQ-02 用例
  - CQ-05 跨页排序：`orders.crud-flow.spec.ts` 的 CQ-05 用例
  - CQ-08 勾选清理：`orders.crud-flow.spec.ts` 的 CQ-08 用例
  - CQ-14 编辑态判定：沿用 T11 既有回归
- [x] 补充页面级用例（覆盖模块 SFC，支撑目录覆盖率）
  - [x] `tests/components/UsersView.spec.ts`：3 条
  - [x] `tests/components/OrdersView.spec.ts`：3 条

## 交付标准

1. 每模块不少于 25 条用例，全部通过。
   - users：37 条（模型 13 + 编辑链路 4 + 页面 3 + 既有契约 12 + 既有列表链路 5）
   - orders：30 条（模型 15 + 链路 4 + 页面 3 + 既有契约 6 + 既有列表链路 2）
   - E2E 占位不计入通过数，单独标注阻塞。
2. 两模块目录行覆盖率 ≥ 90%：实测 `src/modules/users` 与 `src/modules/orders` 均为 100%（2026-12-01，`pnpm run test:coverage`）。
3. 核心链路用例可用一条命令执行，不依赖手工准备数据：`pnpm run test:integration`。
4. 阶段内新增用例至少发现 1 个真实缺陷，并附 issue 记录：**CQ-16**（users/orders 未声明可排序列，页面无排序入口）。经评审本轮只记录不修复，详见 `docs/project-review-2026-11-24.md` §4.1 进度说明。

## 验证方式

```bash
pnpm run test:unit
pnpm run test:components
pnpm run test:integration
pnpm run test:e2e
pnpm run type-check
node scripts/check-test-hygiene.mjs
```

2026-12-01 执行结果：

| 命令                                  | 结果                                   |
| ------------------------------------- | -------------------------------------- |
| `pnpm run test:unit`                  | 23 个文件 / 266 条通过                 |
| `pnpm run test:components`            | 8 个文件 / 67 条通过                   |
| `pnpm run test:integration`           | 9 个文件 / 38 条通过                   |
| `pnpm run test:e2e`                   | 2 个文件 / 2 条跳过（Playwright 阻塞） |
| `pnpm run type-check`                 | 通过                                   |
| `node scripts/check-test-hygiene.mjs` | 通过（skip 均带 T19 跟踪）             |
| `pnpm run test:coverage`              | users / orders 两目录 100% 行覆盖      |

## 文档同步

- 路线图 §5.1 优先级矩阵：users、orders 已标注「已达标」。
- 新增缺陷 CQ-16 已同步到 `project-review` §4.1，并注明只记录不修复。
- 索引 `docs/tasks/index.md` 中 T19 状态改为「已完成」。

## 风险

- E2E 依赖 Playwright 安装与测试数据隔离，未就绪时不要用 skip 长期挂账。
  - 当前处理（2026-12-01 决策）：暂不接入 Playwright，两模块 E2E 保留带 T19 跟踪的占位 skip，T22 巡检前重新评估；接入时用 `MOCK_DATA_DIR` 临时目录 + `MOCK_DELAY=0`，避免写入 `mock/data`。
- 模块页面组件依赖真实路由，集成用例需提供最小路由桩。
  - 当前处理：新增用例均使用 memory router，路由名按任务隔离，避免列显隐 localStorage 串扰。
- CQ-16 未修复前，users/orders 页面仍无排序入口；集成用例通过表格状态驱动排序，验证的是排序数据链路而非入口可达性。
