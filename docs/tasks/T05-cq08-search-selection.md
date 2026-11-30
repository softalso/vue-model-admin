# T05 CQ-08：search 清空勾选

- 阶段：0（M1）
- 优先级：P0
- 依赖：无
- 状态：已完成（2026-11-30）
- 关联缺陷：CQ-08（部分）

## 背景

`useCrudTable.search()` 只替换查询条件、页码回 1 并重新拉取，**不清空勾选**。结果是批量操作条仍显示上一视图的选中数量，批量删除可能包含当前筛选之外或已删除的记录。

拆除范围说明：单删后残留 key 的问题与本任务同源，但验证需要 `useModelCrud` 的 jsdom/i18n 基座，拆到 T11。

## 范围

- [x] `src/composables/useCrudTable.ts`
  - [x] `search()` 中清空 `selectedRowKeys`，与 `reset()` 的行为保持一致
- [x] `tests/unit/useCrudTable.spec.ts`
  - [x] 将 `it.fails('search 切换条件后应清空勾选（CQ-08 待修复）')` 改为 `it`
  - [x] 补一条：`search` 后 `hasSelection` 为 false、`selectionCount` 为 0
- [x] 检查 `ProCrudPage` / `ProTable` 是否存在依赖「search 后保留勾选」的逻辑

## 交付标准

1. `search` 后 `selectedRowKeys` 为空数组，批量操作条消失。
2. 原 `it.fails` 转为普通用例并通过，用例名去掉「待修复」字样。
3. 全量用例仍为 197 通过（转正后为 198 通过），无新增 expected fail。
4. `reset` 行为保持不变，不出现重复清空导致的渲染抖动。

## 验证方式

```bash
pnpm exec vitest run tests/unit/useCrudTable.spec.ts
```

## 文档同步

- `project-review-2026-11-24.md` CQ-08：标注「search 部分已修，单删部分见 T11」。
- 路线图 §5.1：CQ-08 状态改为「进行中（search 已落地）」。

## 风险

- 若业务上确实存在「切换条件后保留跨视图勾选」的需求，本改动会破坏该场景；当前无相关代码或文档依据，按标准后台行为清空处理。
- 需要确认 `ProTable` 的勾选受控值同步时机，避免清空后表格仍显示勾选。
