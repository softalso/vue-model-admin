# T13 MSW 交互基座与列表链路用例

- 阶段：2（M3）
- 优先级：P1
- 依赖：T09

## 背景

契约测试锁协议，无法覆盖 loading、错误提示、空态与竞态等 UI 行为。需要在 jsdom 下用 MSW 拦截网络，验证页面与组件的交互闭环。

## 范围

- [ ] 基于 `tests/helpers/msw.ts` 建 `tests/integration/` 下的链路用例
- [ ] 场景
  - [ ] 列表加载成功：loading 出现→消失、数据渲染、总数正确
  - [ ] 列表加载失败：错误提示只出现一次、loading 复位、无未处理 rejection
  - [ ] 空结果：空状态展示、分页归零
  - [ ] 快速翻页 / 搜索：只渲染最后一次结果（latest-wins）
  - [ ] 删除确认：确认后请求、成功刷新、勾选清理
- [ ] 断言规范：只断言结构与状态，不断言中文文案

## 交付标准

1. 每个场景可独立运行，不依赖真实端口。
2. 失败场景中 `unhandledRejection` 为 0（可用测试钩子捕获断言）。
3. 列表链路至少 5 条用例，全部通过。
4. 单文件耗时 < 3s。

## 验证方式

```bash
pnpm exec vitest run tests/integration
```

## 文档同步

- `docs/testing-standards.md` 补「MSW 只做交互断言，不做契约断言」的边界说明。

## 风险

- antdv 组件依赖 `ResizeObserver` 等浏览器 API，`tests/setup.ts` 已补桩，新增组件若用到其他 API 需在同一处补充。
- MSW handler 若复制前端错误假设，会掩盖契约问题，需在文件头注释声明本层不承担协议正确性。
