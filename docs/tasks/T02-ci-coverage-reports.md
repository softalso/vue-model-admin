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

## 线上验证（2026-11-30，GitHub Actions）

在临时分支 `test/ci-gate-check` 上构造两类失败，验证后本地分支已删除（不合入）；远程同名分支待删除。

### 首次运行暴露的问题

`pnpm run test:coverage -- --reporter=default --reporter=junit --outputFile=reports/junit.xml` 在 CI 上只产出 `coverage/`，`reports/junit.xml` 缺失。已改为：

- 直接 `pnpm exec vitest run --coverage --reporter=default --reporter=junit --outputFile.junit=reports/junit.xml`，绕开 `pnpm run --` 透传差异，并用点号写法明确归属 junit reporter；
- junit artifact 的 `path` 改为整目录 `reports/`；
- 新增「报告产物自检」步骤，打印 `pwd` 与 `ls -la reports`，缺失时输出 `::warning::`。

### 场景 1：覆盖率跌破阈值（warn-only，交付标准 2）

临时把 `statements` 阈值从 33.02 提到 36.02（实测 35.02）。

| 观察点               | 结果                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------- |
| 单元测试与覆盖率步骤 | 失败：`ERROR: Coverage for statements (35.02%) does not meet global threshold (36.02%)` |
| 用例失败阻断步骤     | 通过，打印「仅覆盖率阈值未达标：warn-only 放行」                                        |
| job 整体结论         | **success**（warn-only 生效）                                                           |
| artifact             | `coverage` / `junit` 均可下载（交付标准 1）                                             |

### 场景 2：真实用例失败（阻断验证）

还原阈值，临时把 `expect(isBlank('')).toBe(true)` 改为 `toBe(false)`。

| 观察点            | 结果                                                          |
| ----------------- | ------------------------------------------------------------- |
| 用例失败阻断步骤  | 失败：`存在失败用例，阻断合并`，job 结论 **failure**          |
| coverage artifact | 缺失：`No files were found with the provided path: coverage/` |
| junit artifact    | 正常归档                                                      |

> coverage 缺失属预期：Vitest 的 `coverage.reportOnFailure` 默认 `false`，用例失败时不生成覆盖率报告。若需失败时也归档覆盖率（便于回溯阈值波动），可显式开启该项，属后续可选增强，不影响本任务交付。

结论：warn-only 与「真实用例失败仍阻断」两条路径均按设计工作；artifact 归档在成功与失败场景下均验证通过。
