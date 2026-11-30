# T16 CQ-07 页签上限修复与 `useTabs` 用例

- 阶段：2（M3）
- 优先级：P1
- 依赖：T07
- 关联缺陷：CQ-07

## 背景

`src/components/layout/useTabs.ts` 使用 `[...tabs, newTab].slice(-MAX_TABS)` 淘汰最旧标签，超过 12 个时会把固定首页一起淘汰，与「首页置顶、不可关闭」的约定冲突。

## 范围

- [ ] `src/components/layout/useTabs.ts`
  - [ ] 截断逻辑改为：保留首页 + 保留最近 `MAX_TABS - 1` 个非首页标签
  - [ ] 首页不存在时按现有顺序补回
- [ ] `tests/unit/useTabs.spec.ts`（需 jsdom，依赖 `useRoute` / `useRouter` 桩）
  - [ ] 打开 13 个页面后首页仍存在且位于首位
  - [ ] 被淘汰的是最旧的非首页标签
  - [ ] `closeTab`：首页不可关闭
  - [ ] 关闭激活标签跳到相邻（优先右侧，其次左侧）
  - [ ] 重复打开同一路径不新增标签

## 交付标准

1. 打开 20 个页面后标签数稳定为 12，首页始终在首位。
2. 关闭当前激活标签的跳转方向与文档一致。
3. 新增用例不少于 6 条，全部通过。
4. 不改变 `MAX_TABS` 常量值与对外接口。

## 验证方式

```bash
pnpm exec vitest run tests/unit/useTabs.spec.ts
```

## 文档同步

- `project-review-2026-11-24.md` CQ-07 标记为已修复。

## 风险

- `useRoute` / `useRouter` 需最小桩，避免引入真实路由实例导致的异步跳转。
- 首页作为固定项参与上限计算还是额外占位，需要与产品确认；本任务按「首页占 1 个名额」实现，并在 PR 说明中写明。
