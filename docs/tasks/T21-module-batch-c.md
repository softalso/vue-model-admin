# T21 业务模块补测：批次 C（articles / contacts / logs）

- 阶段：3（M5）
- 优先级：P1
- 依赖：T20
- 状态：已完成（2026-12-01）

## 背景

P2 模块以低频或只读为主，重点是保证列表、详情与空态不回归，不追求元素级穷举。

## 范围

- [x] `tests/unit/`：三个模块的模型与字段派生
  - [x] `tests/unit/articles.model.spec.ts`：18 条，含长文本 / 封面折叠字段、三态发布状态、查询与载荷语义
  - [x] `tests/unit/contacts.model.spec.ts`：15 条，含区域 / 等级枚举、合作状态布尔、批删与手柄排序声明
  - [x] `tests/unit/logs.model.spec.ts`：16 条，含只读权限、嵌套 JSON 折叠、时间区间与布尔查询
- [x] `tests/integration/`：每模块 1 条关键链路
  - [x] articles：长文本字段截断与详情展示
    - [x] 页面列表加载与折叠列：`tests/integration/articles.list-flow.spec.ts`
    - [x] 单元格截断（80 字符 + tooltip）与详情完整正文
  - [x] contacts：列表筛选与编辑回填
    - [x] 区域 / 等级精确筛选 + 编辑回填（跟进时间 / 备注）+ 提交刷新：`tests/integration/contacts.list-flow.spec.ts`
  - [x] logs：只读列表、分页与时间字段格式化
    - [x] 只读表现、分页、`YYYY-MM-DD HH:mm:ss` 渲染、空态与错误态：`tests/integration/logs.list-flow.spec.ts`
- [x] 组件层：补充 `ModelCellValue` 在大对象 / 详情态的渲染用例（CQ-13）
  - [x] `tests/components/ModelCellValue.spec.ts`：7 条，含长文本 / JSON 大对象 / 日期时间的 cell 与 detail 双态断言

## 交付标准

1. 每模块不少于 15 条用例，全部通过。
   - articles：21 条（模型 18 + 链路 3）
   - contacts：18 条（模型 15 + 链路 3）
   - logs：21 条（模型 16 + 链路 5）
   - 另有 `ModelCellValue` 组件用例 7 条，跨三模块复用。
2. 三模块目录行覆盖率 ≥ 80%：实测 `src/modules/articles`、`src/modules/contacts`、`src/modules/logs` 均为 100%（2026-12-01，`pnpm run test:coverage`）。
3. 长文本与时间字段的格式化有明确断言。
   - 长文本：`tests/integration/articles.list-flow.spec.ts` 与 `tests/components/ModelCellValue.spec.ts` 锁定 cell 80 字符截断 + 省略号、detail 完整文本。
   - 时间：`tests/integration/logs.list-flow.spec.ts` 与 `tests/components/ModelCellValue.spec.ts` 锁定 `YYYY-MM-DD HH:mm:ss` 原样渲染、不丢失时分秒。
4. 全量用例执行时间仍满足单元 ≤ 5 分钟、集成 ≤ 8 分钟。
   - `pnpm run test:unit`：371 条 / 46.59s
   - `pnpm run test:integration`：60 条 / 73.80s

## 验证方式

```bash
pnpm run test:unit
pnpm run test:integration
pnpm test:coverage
```

2026-12-01 执行结果：

| 命令                                  | 结果                                                        |
| ------------------------------------- | ----------------------------------------------------------- |
| `pnpm run test:unit`                  | 29 个文件 / 371 条通过，46.59s                              |
| `pnpm run test:components`            | 10 个文件 / 77 条通过（含新增 `ModelCellValue` 7 条）       |
| `pnpm run test:integration`           | 16 个文件 / 60 条通过，73.80s                               |
| `pnpm run type-check`                 | 通过                                                        |
| `node scripts/check-test-hygiene.mjs` | 通过（无 `.only`，skip/fails 均带追踪编号）                 |
| `pnpm run test:coverage`              | 55 文件 / 508 条通过 + 2 条 E2E 跳过；三模块目录行覆盖 100% |

## 文档同步

- 路线图 §5.4 覆盖率抬升路线：阶段 3 的全局目标（行 ≥ 75%、分支 ≥ 65%）已达成，实测全局行 79.6%、分支 78.18%；三模块目录行覆盖 100%。
- 核心目录实测：`api` 95.34%、`api/core` 99.23%、`models` 100%、`composables` 98.34%（行）。
- 索引 `docs/tasks/index.md` 中 T21 状态改为「已完成」。

## 风险

- logs 为只读，容易写出只有加载断言的弱用例，需至少覆盖错误态与空态。
  - 当前处理：`tests/integration/logs.list-flow.spec.ts` 显式覆盖空态（零数据、无错误提示）与错误态（提示一次、加载态复位、无脏数据）。
- CQ-13 属性能优化类问题，本任务只做行为断言，不承诺性能指标。
  - 当前处理：`tests/components/ModelCellValue.spec.ts` 只断言大对象在 cell 的摘要与 detail 的完整 JSON 渲染，不测量耗时。
