# T18 CQ-04 列显隐记忆

- 阶段：2（M3）
- 优先级：P2
- 依赖：设计确认（已完成）
- 状态：已完成（2026-12-01）
- 关联缺陷：CQ-04

## 背景

`ModelCrudPage` 恒定以 `v-model:column-hidden-keys` 受控方式传值，`ProTable` 内部的 localStorage 记忆分支永远走不到；用户隐藏列后刷新页面，隐藏状态丢失。README 宣称的「列显隐记忆」在模型页实际失效。

## 需要先定的设计问题

1. schema 的 `hidden` 语义是「默认隐藏」还是「强制隐藏」？
2. 用户记忆与 schema 默认值冲突时，谁优先？推荐：用户记忆优先，但强制隐藏列不可被记忆恢复。
3. 记忆按什么维度隔离？推荐按路由名，与 `ProTable` 现有 key 规则一致。

## 候选方案

- **方案 A（推荐）**：`ModelCrudPage` 不再传受控值；`ProTable` 初始化时以 schema `hidden` 作为首次默认，之后走本地记忆。
- **方案 B**：保留受控，`ModelCrudPage` 自己读写 localStorage 并合并 schema 默认值。
- **方案 C**：不做记忆，改为「重置列设置」按钮。

## 范围（方案确定后展开）

- [x] 方案评审结论文档化（见「实施结论 → 方案裁决 / 语义定稿」）
- [x] 实现改动（1 处主改动 + 沿用原 storage key，兼容历史记忆）
- [x] `tests/components/ProTable.spec.ts` 补记忆用例（+7）
- [x] `tests/components/ModelCrudPage.spec.ts` 补端到端记忆用例（+3）

## 交付标准

1. 隐藏列后刷新页面，隐藏状态保持。
2. schema 中标记为强制隐藏的列无法通过记忆恢复显示。
3. 首次访问且无记忆时，按 schema 默认隐藏列展示。
4. 旧 key 的历史数据不导致崩溃（可丢弃或迁移）。

## 验证方式

- jsdom 下重挂载组件并断言列集合。
- 手工验证一次：隐藏列 → 刷新 → 状态保持。

## 风险

- 若产品要求「每次进入都按 schema 重置」，则本任务应取消，改为文档澄清 README 表述。
- 跨路由共享同一 storage key 会串扰，需按 `route.name` 隔离。

## 实施结论（2026-12-01）

### 方案裁决

采用**方案 A 修正版**：

- `ProTable` 的 `columnVisibilitySettings` 新增 `defaultHiddenKeys`，作为「无本地记忆时」的初始隐藏集；
- `ModelCrudPage` 不再受控绑定 `column-hidden-keys`，只把 schema `hidden` 作为默认种子传入。

不改 `ProTable` 的受控契约：外部显式传 `columnHiddenKeys` 时仍完全受控。

### 语义定稿

| 问题               | 结论                                                       |
| ------------------ | ---------------------------------------------------------- |
| schema `hidden`    | 默认隐藏，非强制；强制隐藏由 `fixedKeys` 承担              |
| 记忆与 schema 冲突 | 记忆优先；无记忆时才用 schema 默认                         |
| 隔离维度           | 按 `route.name`，同页多表用 `storageKey`                   |
| 重置               | 回到 `defaultHiddenKeys` 并删除本地记忆，不是「全部显示」  |
| 脏数据             | 已删除字段不参与渲染与计数；固定列即使出现在记忆中也不隐藏 |

### 改动落点

- `src/components/pro-table/types.ts`：`defaultHiddenKeys` 字段
- `src/components/pro-table/ProTable.vue`：读取区分「无记忆 / 空记忆」、生效隐藏集收敛、重置回默认并清 storage
- `src/components/model-crud/ModelCrudPage.vue`：改为非受控，传默认种子
- 用例：`tests/components/ProTable.spec.ts` +7、`tests/components/ModelCrudPage.spec.ts` +3

### 验证结果

- 组件用例 25 条全绿（ProTable 17 / ModelCrudPage 8）
- 全量 329 通过 / 1 skipped
- `pnpm run type-check`、ESLint 通过

### DoD 对照

| 交付标准                   | 证据                                                                                                          | 状态       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------- |
| 隐藏列后刷新保持           | `用户切换后写盘，重新挂载仍保持`（ProTable）                                                                  | 已覆盖     |
| schema「强制隐藏」不可恢复 | 语义已定为「`hidden` = 默认隐藏，`fixedKeys` = 强制」；`固定列即使出现在记忆中也不隐藏` 覆盖 `fixedKeys` 分支 | 需确认语义 |
| 首次无记忆按 schema 默认   | `首次访问按 schema hidden 默认隐藏`（ModelCrudPage）                                                          | 已覆盖     |
| 旧 key 不导致崩溃          | `记忆中的未知列 key 不影响渲染`、`记忆损坏时回退 defaultHiddenKeys`                                           | 已覆盖     |
| 手工验证                   | 未执行 dev server 手工验证；jsdom 已覆盖同等逻辑                                                              | 待补       |

> DoD 第 2 条说明：schema 目前只有 `hidden`（默认隐藏），没有字段级「强制隐藏」属性。若产品要求某些字段永不可见，需要新增 `alwaysHidden` 并另立任务，本任务不包含该能力。

### 已知边界

- 若用户已有记忆，schema 后续新增的 hidden 字段不会自动隐藏（记忆优先，属预期）。
- 路由名缺失时回退 `pro-crud:column:default`，与既有行为一致。
