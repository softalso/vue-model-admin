# T02 CI 覆盖率与报告归档（warn-only）

- 阶段：0（M1）
- 优先级：P0
- 依赖：T01
- 状态：已完成（2026-11-30）
- 关联缺陷：D1、D6

## 背景

CI 已有 `type-check → lint → test:run → build`，但从不执行覆盖率，`vitest.config.ts` 的阈值实际不生效；测试与覆盖率报告也不归档，失败无法回溯。

> 基线（T01 实测 G0，2026-11-30）：语句 35.02% / 分支 42.52% / 函数 23.83% / 行 36.83%；当前阈值为 G0 - 2（33.02 / 40.52 / 21.83 / 34.83）。

## 范围

- [x] `.github/workflows/ci.yml`
  - [x] 将「单元测试」步骤改为 `pnpm run test:coverage`（或新增独立覆盖率步骤，保持类型/规范/测试/构建顺序不变）
  - [x] 增加 JUnit 输出：`--reporter=default --reporter=junit --outputFile=reports/junit.xml`
  - [x] 增加 artifact 上传：`coverage/` 与 `reports/junit.xml`，保留 14 天
  - [x] 本阶段以 warn-only 运行：覆盖率失败不阻断（`continue-on-error: true` 或单独非必需 job）
- [x] 确认 pnpm 缓存与 `--frozen-lockfile` 不受影响

## 交付标准

1. 一次 PR 流水线中可下载 coverage 与 junit 两个 artifact。
2. 人为让覆盖率跌破阈值时，CI 有明确失败信号但不阻断合并（warn-only 生效）。
3. 总耗时增加不超过 60 秒（相对当前测试步骤）。
4. 用例通过率仍为 100%，无新增 flaky。

## 验证方式

- 提一个临时 PR：先正常跑一次，再人为删除一条断言制造覆盖率下降，观察两组结果。
- 从 Actions 页面下载 artifact 并打开 `coverage/index.html`。

## 文档同步

- 路线图 §1.1「CI 现状」行更新为「已跑覆盖率并归档，warn-only」。
- 在 T17（门禁 blocking）中引用本任务的 artifact 名称。

## 风险

- Windows 本地路径与 Linux CI 路径差异可能导致 `--outputFile` 失败，需在 CI 上验证一次。
- warn-only 期间若长期无人关注，会退化为「看不见的绿灯」，T17 必须按期切换。

## 完成说明（2026-11-30）

- 单次执行 `test:coverage` 同时产出覆盖率与 JUnit，避免重复跑测试（耗时只增加 reporter 开销）。
- warn-only 只放行「覆盖率阈值不达标」：该步骤 `continue-on-error: true`，随后解析 `reports/junit.xml`，若存在 `failures` / `errors` 非 0 或报告缺失则仍然阻断，保证真实用例失败不会因 warn-only 被一起放行。
- artifact：`coverage`（`coverage/`）与 `junit`（`reports/junit.xml`），保留 14 天；`if: always()` 确保失败时也能归档。
- 本地验证：JUnit 输出 `tests="209" failures="0" errors="0"`；把语句阈值临时提高到 36.02 时命令退出 1，但 JUnit 仍为 `failures="0"`，即按设计只告警不阻断。
- pnpm 缓存与 `--frozen-lockfile` 安装步骤未改动；`--outputFile` 使用相对路径 `reports/junit.xml`，不涉及 Windows/Linux 路径差异。
