# T03 重试参数防御与 Retry-After 上限

- 阶段：0（M1）
- 优先级：P0
- 依赖：无
- 状态：已完成（2026-11-30）
- 关联决策：路线图 §5.2

## 背景

两处可验证的隐患：

1. `resolveRetries(NaN)` 返回 `NaN`，`withRetry` 中 `attempt >= NaN` 恒为 false，可重试错误会**无限循环**；`baseDelay` 为 `NaN` 时 `setTimeout(NaN)` 退化为 0ms 紧循环。
2. `Retry-After` 未设上限，后端返回 3600 时单次睡眠 1 小时，页面与测试一起挂起。

## 范围

- [x] `src/api/core/retry.ts`
  - [x] `resolveRetries`：`Number.isFinite` 校验，非法值返回 0（失败快于挂起）
  - [x] `RetryOptions.baseDelay`：非法值回退默认 300ms
  - [x] `Retry-After` 换算后设 30s 上限（常量命名说明用途）
- [x] `tests/unit/retry.spec.ts`
  - [x] `NaN / Infinity / -Infinity` → 0
  - [x] `Retry-After: 3600` → 断言实际等待 30s（使用 `vi.useFakeTimers`）
  - [x] `baseDelay: NaN` 不产生 0ms 紧循环

## 交付标准

1. 非法重试次数不进入重试循环，首次失败即抛出原错误。
2. 超大 `Retry-After` 的等待被截断为 30s，且不影响 `retryAfter: 0` 的现有用例。
3. 新增用例在 `node` 环境运行，单条耗时 < 100ms（依赖假定时器）。
4. `pnpm test:run tests/unit/retry.spec.ts` 全绿。

## 验证方式

```bash
pnpm exec vitest run tests/unit/retry.spec.ts
```

## 文档同步

- 路线图 §5.2 保持现状，任务完成后状态改为「已落地」。
- 若 `api-integration-design-v2` 有重试次数描述，补一句上限与非法值策略。

## 风险

- 假定时器与真实 `Date.now` 混用可能让去重/超时断言失效，统一使用 `vi.setSystemTime`。
- 上限值不要与 axios 超时（10s）冲突造成叠加过长，30s 为单次等待上限而非总时长。
