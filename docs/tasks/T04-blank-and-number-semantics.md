# T04 空值与非法数字语义统一

- 阶段：0（M1）
- 优先级：P0
- 依赖：无
- 状态：已完成（2026-11-30）
- 关联决策：路线图 §5.1（空白 trim 判空、`toWire` 非法数字返回 `null`）

## 背景

「空值」目前有三份独立实现，语义已经分叉：

1. `src/api/core/query.ts` 的 `isBlank`：只判 `''`，不 trim。
2. `src/api/core/query.ts` 的 `encodeQuery`：内联判空，同样不 trim。
3. `src/components/pro-search/ProSearch.vue` 的本地 `isBlank`：与自己的一份数组判定，第三个版本。

同时 `toWire` 对数值字段执行 `Number(value)`，`'abc'` 得到 `NaN`，`JSON.stringify` 后静默变 `null`，用户无感知。

## 范围

- [x] `src/api/core/query.ts`
  - [x] `isBlank`：字符串 trim 后为空视为空；数组递归判定保持不变
  - [x] `encodeQuery` 内联判空改为调用 `isBlank`，避免绕过 trim
- [x] `src/components/pro-search/ProSearch.vue`
  - [x] 删除本地 `isBlank`，改为从 `@/api/core/query` 导入，消除第三份实现
- [x] `src/api/normalize.ts`
  - [x] `toWire` 数值分支：`Number.isFinite` 校验，非法返回 `null`
  - [x] 确认 `buildFilter` 对 `toWire` 返回 `null` 的字段不会产出 `value: null`（必要时在该层过滤）
- [x] 测试
  - [x] `tests/unit/query.spec.ts`：`'   '` 不作为查询条件；数组内空白项被跳过
  - [x] `tests/unit/normalize.spec.ts`：`'   '` 在 create 省略、edit 发 `''`；`'abc'` / `'1.2.3'` → `null`；`0` / `false` 仍保留
  - [x] 新增「非法数字搜索条件被丢弃」断言

## 交付标准

1. 仓库内只有一份 `isBlank` 实现，`ProSearch` 不再自定义。
2. `'   '` 在查询与提交两侧都视为空，但提交值本身不被 trim 改写。
3. 非法数字提交为 `null`，查询侧不出现 `'null'` 或 `'NaN'` 字符串。
4. 现有 197 条用例全绿；新增用例覆盖上述 3 类边界。

## 验证方式

```bash
pnpm exec vitest run tests/unit/query.spec.ts tests/unit/normalize.spec.ts
pnpm test:run
```

## 文档同步

- `api-integration-review-2026-11-27.md` R12：补「非法数字 → null」决策结论。
- 路线图 §5.1：状态由「已定稿」改为「已落地」。

## 风险

- 编辑态提交 `'   '` 从「保留空格」变为「提交 `''`」，属行为变化；如需保留原始空格，必须在 PR 说明中显式记录并让产品确认。
- `ProSearch` 改为统一 `isBlank` 后，数组含 `''` 的判定可能变化，需补一条组件级回归（可留到 T14）。
