# T01 覆盖率口径修正与 G0 基线

- 阶段：0（M1）
- 优先级：P0
- 依赖：无
- 状态：已完成（2026-11-30）
- 关联缺陷：D2

## 背景

当前 `coverage.include` 只覆盖 `src/api`、`src/composables`、`src/models` 与 `uploadValue.ts`，8 个业务模块、全部页面组件与 store 不在统计范围内，指标虚高；同时 `api/types.ts`、`api/core/types.ts` 等纯类型文件被计入并显示 0%，拉低口径可信度。

## 范围

- [x] `vitest.config.ts`
  - [x] `coverage.include` 扩到 `src/api/**`、`src/composables/**`、`src/models/**`、`src/components/**`、`src/modules/**`、`src/stores/**`
  - [x] `coverage.exclude` 增加 `src/api/types.ts`、`src/api/core/types.ts`、`src/models/index.ts`、`src/**/*.d.ts`
  - [x] 阈值先设为实测 G0 减 2，注释说明「阶段 3 后按路线图抬升」
- [x] 记录 G0：语句 35.02 / 分支 42.52 / 函数 23.83 / 行 36.83（见文末完成说明）
- [x] 验证 v8 对 `.vue` 的统计是否可信；若不可信，先只对 `.ts` 出数并在任务备注记录限制

## 交付标准

1. `pnpm test:coverage` 通过，报告包含 components 与 modules 目录。
2. 纯类型文件不再出现在覆盖率报告或显示为已排除。
3. 阈值 = G0 - 2，且人为降低 1 个点能被判定失败（本地验证一次）。
4. 报告中「All files」一行与分目录数据自洽。

## 验证方式

```bash
pnpm test:coverage
```

对照 `coverage/index.html` 检查目录范围，记录 All files 四项数值作为 G0。

## 文档同步

- 路线图 §1.4 覆盖薄弱点：补一份扩大口径后的实测表。
- 本任务「交付标准」第 1 条完成后，在 T02 中引用 G0 数值。

## 风险

- 扩口径后全局覆盖率会显著下降，属预期，不要因此回调 include。
- SFC 覆盖率可能因 v8 与 vue 插件配合问题偏低，需在任务备注中说明，不可直接与 `.ts` 口径比较。

## 完成说明（2026-11-30）

G0 实测（`pnpm test:coverage`，209 个用例全绿）：

| 指标 | G0    | 阈值（G0 - 2） |
| ---- | ----- | -------------- |
| 语句 | 35.02 | 33.02          |
| 分支 | 42.52 | 40.52          |
| 函数 | 23.83 | 21.83          |
| 行   | 36.83 | 34.83          |

- 报告已包含 `components/`、`modules/`、`stores/`；`src/api/types.ts`、`src/api/core/types.ts`、`src/components/pro-search/types.ts`、`src/components/pro-table/types.ts`、`src/models/index.ts` 已排除，不再出现在报告中。
- 阈值生效验证：把语句阈值临时提到 36.02（高于 G0 1 个点）时命令失败并提示 `Coverage for statements (35.02%) does not meet global threshold (36.02%)`；恢复 33.02 后通过。
- v8 对 `.vue` 的统计可用：SFC 会出现在报告并给出未覆盖行号；但组件用例尚未编写，当前组件目录接近 0%，不能与 `.ts` 口径直接横向比较（与上方风险项一致）。
