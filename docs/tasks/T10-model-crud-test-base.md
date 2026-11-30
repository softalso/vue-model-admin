# T10 `useModelCrud` 测试基座

- 阶段：2（M3）
- 优先级：P0
- 依赖：无

## 背景

`src/components/model-crud/useModelCrud.ts` 内部直接调用 `useI18n()` 与 `useApp()`，后者会回退到 antdv 静态 `message` / `Modal`，依赖 DOM。默认 `node` 环境无法直接测试，这是当前最大的业务测试空白。

## 范围

- [ ] 新建 `tests/unit/modelCrud.useModelCrud.spec.ts`（文件头声明 `jsdom`）
- [ ] 统一桩：
  - [ ] `vi.mock('vue-i18n')`：`t` 返回 key 本身
  - [ ] `vi.mock('@/composables/app')`：暴露 `message` / `modal` 的 spy
- [ ] 提供最小 `ModelDef` 与 `ModelApi` 工厂（放 `tests/fixtures/model.ts`）
- [ ] 覆盖默认流程：
  - [ ] `openCreate` / `openEdit` 状态切换与 `editingId` 赋值
  - [ ] `submitForm` create 与 edit 两种模式
  - [ ] `confirmDelete` 的 `modal.confirm` 调用与 `onOk` 触发
  - [ ] `confirmBatchDelete` 空数组直接返回

## 交付标准

1. 不渲染任何真实 antdv 弹窗即可断言流程，单文件耗时 < 1s。
2. 桩只 mock `@/composables/app` 与 `vue-i18n`，不 mock 被测 composable 本身。
3. 工厂可被 T11、T15 复用，不复制 `ModelDef` 字面量。
4. `pnpm exec vitest run tests/unit/modelCrud.useModelCrud.spec.ts` 全绿。

## 验证方式

```bash
pnpm exec vitest run tests/unit/modelCrud.useModelCrud.spec.ts
```

## 文档同步

- `docs/testing-standards.md` 增补「依赖 i18n/app 的 composable 测试方式」示例。

## 风险

- `createGlobalState` 使 `useApp` 是全局单例，跨用例可能残留 spy 状态，需在 `beforeEach` 重置。
- 若后续把 i18n 从 `useModelCrud` 中移除，本基座需同步简化，不要保留无用桩。
