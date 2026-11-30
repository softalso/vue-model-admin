# T17 门禁转 blocking 与构造验证

- 阶段：2（M3）
- 优先级：P0
- 依赖：T01、T02、T12 ~ T16

## 背景

阶段 0 的覆盖率步骤是 warn-only，若长期不切换，门禁形同虚设。需要在本阶段末把「通过率、核心目录覆盖率、diff 覆盖、skip 规范」变成合并硬条件，并用构造 PR 证明真的会拦截。

> 阶段 0（T02）已产出 artifact：`coverage` 与 `junit`（保留 14 天）；切换 blocking 时沿用同名 artifact，便于对比历史趋势。

## 范围

- [ ] `vitest.config.ts`
  - [ ] 分目录阈值：`api` / `api/core` / `models` / `composables` / `components` 各自设置
  - [ ] 全局阈值按路线图：阶段 0 锁定的 G0 - 2
- [ ] `.github/workflows/ci.yml`
  - [ ] 移除 `continue-on-error`，覆盖率步骤转为必需
  - [ ] 增加 diff 覆盖率检查（`≥ 80%`）
  - [ ] 增加卫生检查为必需步骤
- [ ] 分支保护
  - [ ] 必需检查：type-check、lint、test、coverage、build、hygiene
- [ ] 构造验证 PR（4 类）
  - [ ] 单测失败 → 被拦截
  - [ ] 核心目录覆盖降到 84% → 被拦截
  - [ ] 无 issue 的 `it.skip` → 被拦截
  - [ ] 新增代码覆盖不足 → 被拦截

## 交付标准

1. 四类构造 PR 全部按预期拦截，截图或日志附在任务完成说明。
2. 正常 PR 一次通过，总耗时 ≤ 10 分钟。
3. 阈值调整需要双人确认，写入 `docs/testing-standards.md`。
4. 豁免流程明确：技术负责人书面批准，记录在 PR 中，有效期不超过 1 个迭代。

## 验证方式

- 4 个临时 PR 逐一验证后关闭，不合入。
- 观察一次真实功能 PR 的完整流水线耗时。

## 文档同步

- 路线图 §4.5.7 阈值表与 CI 实现保持一致。
- `docs/testing-standards.md` 增补豁免流程。

## 风险

- 扩口径后真实覆盖率可能低于预期，blocking 会造成大面积阻断；切换前先用 T01 的 G0 校准。
- diff 覆盖工具需要谨慎配置忽略规则（仅忽略生成文件与类型文件）。
