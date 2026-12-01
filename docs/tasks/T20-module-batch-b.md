# T20 业务模块补测：批次 B（products / invoices / tasks）

- 阶段：3（M5）
- 优先级：P1
- 依赖：T19
- 状态：已完成（2026-12-01）

## 背景

P1 模块为高频操作且数据一致性要求高，其中 products 曾出现选项优先级与服务端排序问题（CQ-05 / CQ-06）。

## 范围

- [x] `tests/unit/`：三个模块的模型与字段派生
  - [x] `tests/unit/products.model.spec.ts`：21 条，含远程选项 fetcher、上下架联动 effect、CQ-05 / CQ-06 回归
  - [x] `tests/unit/invoices.model.spec.ts`：17 条，含金额 0 与空值区分、只读权限门槛
  - [x] `tests/unit/tasks.model.spec.ts`：18 条，含进度 0 / 布尔里程碑 / 日期区间语义
- [x] `tests/integration/`：每模块至少 1 条链路
  - [x] products：分类远程选项 → 筛选 → 排序（`tests/integration/products.list-flow.spec.ts`，3 条）
  - [x] invoices：状态筛选 → 批量操作
    - [x] 页面筛选 / 分页 / 只读权限门槛：`tests/integration/invoices.list-flow.spec.ts`，3 条
    - [x] 状态筛选 → 批量删除 → 复核（真实 mock 路由契约）：`tests/integration/invoices.batch-flow.spec.ts`，2 条
  - [x] tasks：分页 → 编辑（`tests/integration/tasks.list-flow.spec.ts`，3 条）
- [x] 回归：CQ-05（服务端排序）、CQ-06（选项优先级）各补 1 条
  - [x] CQ-05：`tests/unit/products.model.spec.ts`「CQ-05 回归：售价 / 库存 / 销量声明列排序」+ `tests/integration/products.list-flow.spec.ts`「分类筛选 → 售价排序 → 跨页保持」
  - [x] CQ-06：`tests/unit/products.model.spec.ts` 两条选项优先级用例 + `tests/integration/products.list-flow.spec.ts`「CQ-06 回归：品类远程选项进入搜索区」
- [x] 补充页面级用例（覆盖模块 SFC，支撑目录覆盖率）
  - [x] `tests/components/ProductsView.spec.ts`：3 条（列表接线、折叠列初始值、导出占位）

## 交付标准

1. 每模块不少于 20 条用例，全部通过。
   - products：27 条（模型 21 + 链路 3 + 页面 3）
   - invoices：22 条（模型 17 + 页面链路 3 + 批量链路 2）
   - tasks：21 条（模型 18 + 链路 3）
2. 三模块目录行覆盖率 ≥ 85%：实测 products 90%、invoices 100%、tasks 100%（2026-12-01，`pnpm run test:coverage`）。
3. CQ-05 / CQ-06 有明确回归用例并可定位到文件：见上方「回归」清单。
4. 不新增无 issue 的 skip。

## 验证方式

```bash
pnpm run test:unit
pnpm run test:integration
```

2026-12-01 执行结果：

| 命令                                  | 结果                                            |
| ------------------------------------- | ----------------------------------------------- |
| `pnpm run test:unit`                  | 26 个文件 / 322 条通过                          |
| `pnpm run test:components`            | 9 个文件 / 70 条通过                            |
| `pnpm run test:integration`           | 13 个文件 / 49 条通过                           |
| `pnpm run type-check`                 | 通过                                            |
| `node scripts/check-test-hygiene.mjs` | 通过（skip 均带追踪编号）                       |
| `pnpm run test:coverage`              | products 90% / invoices 100% / tasks 100%（行） |

## 文档同步

- `project-review-2026-11-24.md` CQ-05 / CQ-06 标注回归用例位置。
- 索引 `docs/tasks/index.md` 中 T20 状态改为「已完成」。

## 风险

- 三个模块的字段差异较大，避免复制粘贴用例导致断言空转；每个模块至少有一条独立业务语义断言。
  - 当前处理：products 锁定远程选项与上下架联动，invoices 锁定金额 0 / 空值区分，tasks 锁定进度 0 与日期线值。
- invoices 涉及金额字段，需覆盖 `0` 与空值的区分（联动 T04）。
  - 当前处理：`tests/unit/invoices.model.spec.ts` 与 `tests/integration/invoices.batch-flow.spec.ts` 各锁定一次。
- invoices 模型为只读权限（`view` / `export`），页面不开放勾选与批删入口。
  - 当前处理：页面交互用例显式断言权限门槛；批量删除能力由契约链路验证，不修改权限声明。
