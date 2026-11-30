# T11 CQ-08 单删清理 + CQ-14 回归锁定

- 阶段：2（M3）
- 优先级：P1
- 依赖：T10
- 关联缺陷：CQ-08（单删部分）、CQ-14（已修复，补回归）

## 背景

- CQ-08 剩余部分：单删成功后没有把被删 key 从勾选集移除，批量操作条会显示已删除记录。
- CQ-14 已修复（`submitForm` 用 `id !== null` 判断编辑态），但缺少回归用例，后续改动可能重新引入。

## 范围

- [x] `src/components/model-crud/useModelCrud.ts`
  - [x] `removeOneAndRefresh` 删除成功后调用已注入的 `clearSelection`
- [x] `tests/unit/modelCrud.useModelCrud.spec.ts`
  - [x] 单删成功后 `clearSelection` 被调用一次
  - [x] `editingId = 0` 时走 update 而非 create
  - [x] `editingId = null` 时走 create
- [x] 检查 `ProCrudPage` 侧 `clearSelection` 注入是否覆盖该路径

## 交付标准

1. 单删后勾选集清空，批量操作条消失。
2. `id` 为 0 的记录编辑时不触发新增。
3. 新增用例全部通过，且不依赖真实弹窗 DOM。
4. 与 T05 合并后 CQ-08 两个分支均有回归用例。

## 验证方式

```bash
pnpm exec vitest run tests/unit/modelCrud.useModelCrud.spec.ts
```

## 文档同步

- `project-review-2026-11-24.md` CQ-08 标记为已修复；CQ-14 标注「已有回归用例」。

## 风险

- `clearSelection` 由页面注入，若页面未绑定 ref 则为空操作，需要在 `ProCrudPage` 用例中补一条集成验证。
- 单删后是否应刷新列表再清空，顺序会影响「刷新期间勾选态」的表现，需按现有 `refreshTable` 顺序保持一致。
