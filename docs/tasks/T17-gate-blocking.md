# T17 门禁转 blocking 与构造验证

- 阶段：2（M3）
- 优先级：P0
- 依赖：T01、T02、T12 ~ T16
- 状态：已完成（2026-12-01）

## 背景

阶段 0 的覆盖率步骤是 warn-only，若长期不切换，门禁形同虚设。需要在本阶段末把「通过率、核心目录覆盖率、diff 覆盖、skip 规范」变成合并硬条件，并用构造 PR 证明真的会拦截。

> 阶段 0（T02）已产出 artifact：`coverage` 与 `junit`（保留 14 天）；切换 blocking 时沿用同名 artifact，便于对比历史趋势。

## 范围

- [x] `vitest.config.ts`
  - [x] 分目录阈值：`api` / `api/core` / `models` / `composables` / `components` 各自设置
  - [x] 全局阈值按路线图：阶段 0 锁定的 G0 - 2
- [x] `.github/workflows/ci.yml`
  - [x] 移除 `continue-on-error`，覆盖率步骤转为必需
  - [x] 增加 diff 覆盖率检查（`≥ 80%`）
  - [x] 增加卫生检查为必需步骤
- [x] 分支保护
  - [x] 必需检查：type-check、lint、test、coverage、build、hygiene
- [x] 构造验证 PR（4 类）
  - [x] 单测失败 → 被拦截
  - [x] 核心目录覆盖降到 84% → 被拦截
  - [x] 无 issue 的 `it.skip` → 被拦截
  - [x] 新增代码覆盖不足 → 被拦截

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

## 完成说明（2026-12-01）

### 一、配置落地

- `vitest.config.ts`：显式声明 `reporter`（text / html / clover / json / json-summary），新增分目录行覆盖阈值；全局阈值保持 G0 - 2 不变。
- `.github/workflows/ci.yml`：拆成 `hygiene` / `type-check` / `lint` / `test` / `coverage` / `build` 六个独立 job，全部 blocking，便于分支保护按名字要求；`test` 只判用例通过率并归档 JUnit，`coverage` 判阈值与 diff 覆盖并归档覆盖率报告，沿用 T02 的 artifact 名称。
- `scripts/check-diff-coverage.mjs`：读取 `coverage/coverage-final.json` 与 `git diff`，只统计被测目录（`api` / `composables` / `models` / `components` / `modules` / `stores`）的可执行新增行；忽略规则与 `coverage.exclude` 严格对齐（`*.d.ts`、`src/api/types.ts`、`src/api/core/types.ts`、`src/components/**/types.ts`、`src/models/index.ts`，`src/models/types.ts` 含运行时常量仍需统计）；阈值 80%。

实测与阈值（2026-12-01，`pnpm exec vitest run --coverage`）：

| 范围          | 实测行覆盖 | 阈值  |
| ------------- | ---------- | ----- |
| 全局（行）    | 70.04%     | 34.83 |
| 全局（语句）  | 68.86%     | 33.02 |
| 全局（分支）  | 69.49%     | 40.52 |
| 全局（函数）  | 61.17%     | 21.83 |
| `api`         | 97.22%     | 95    |
| `api/core`    | 99.23%     | 97    |
| `models`      | 100%       | 98    |
| `composables` | 98.35%     | 96    |
| `components`  | 56.17%     | 54    |

分目录阈值统一取实测 - 2，先锁「不下降」；`components` 存量覆盖不足（56.17%），直接设 85% 会让门禁长期红灯，按路线图在阶段 3（T19-T21）补测后抬升。

### 二、四类构造验证

> 先在本地用同一套门禁命令做等价构造（临时文件验证后已删除），随后在 GitHub 上用 4 个临时 PR 实测，结果见第四节。

| 场景             | 构造方式                                                               | 结果                                                                                                                    |
| ---------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 单测失败         | 临时新增 `tests/unit/__gate-check__.spec.ts`，`expect(1).toBe(2)`      | `pnpm exec vitest run --project unit tests/unit/__gate-check__.spec.ts` 退出 1：`Test Files 1 failed`、`Tests 1 failed` |
| 核心目录覆盖不足 | 临时把 `src/api/**` 行阈值提到 99（实测 97.22，等价「跌破基线」）      | 退出 1：`ERROR: Coverage for lines (97.22%) does not meet "src/api/**" threshold (99%)`                                 |
| 无 issue 的 skip | 临时新增 `tests/unit/__hygiene-check__.spec.ts`，`it.skip('暂时跳过')` | `node scripts/check-test-hygiene.mjs` 退出 1：`tests\unit\__hygiene-check__.spec.ts:3 skip/fails/todo 缺少追踪编号`     |
| 新增代码覆盖不足 | 临时新增 `src/composables/__gate-check__.ts`（4 行全部未覆盖）         | `node scripts/check-diff-coverage.mjs --base=HEAD` 退出 1：`新增代码行覆盖：0/4 = 0.00%`，未覆盖行 `1-4`                |

### 三、正常门禁通过

- `pnpm run type-check`、`pnpm run lint`、`pnpm run build` 均退出 0。
- `node scripts/check-test-hygiene.mjs` 通过：无 `.only`，skip / fails / todo 均带追踪编号。
- `pnpm exec vitest run --coverage --reporter=dot` 退出 0：`Test Files 34 passed | 1 skipped (35)`、`Tests 319 passed | 1 skipped (320)`，本机耗时 81.32s。
- `node scripts/check-diff-coverage.mjs --base=HEAD` 在无被测目录变更时输出「没有可统计的变更代码，跳过」并退出 0。
- 正向验证：在 `src/composables/theme.ts` 临时追加一行导出并重新生成覆盖率，脚本输出 `src/composables/theme.ts: 1/1`、`100.00%` 通过（已还原，未留在工作区）。

### 四、线上验证（2026-12-01，GitHub Actions）

正常 PR：[#17](https://github.com/softalso/vue-model-admin/pull/17)，一次通过，六个 check 全绿，单次 run 耗时 53s（05:40:31Z → 05:41:24Z，run `46584678646`）：

| check      | 结果 | 耗时 |
| ---------- | ---- | ---- |
| hygiene    | pass | 13s  |
| type-check | pass | 22s  |
| lint       | pass | 13s  |
| test       | pass | 35s  |
| coverage   | pass | 49s  |
| build      | pass | 25s  |

四类构造 PR 均按预期拦截（验证后已关闭并删除分支）：

| 场景             | PR                                                         | 变红的 check | 关键日志                                                                                                    |
| ---------------- | ---------------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------- |
| 单测失败         | [#18](https://github.com/softalso/vue-model-admin/pull/18) | `test`       | `FAIL tests/unit/__gate-check__.spec.ts > gate check > T17 构造验证：断言失败`（`coverage` 因用例失败同红） |
| 核心目录覆盖不足 | [#19](https://github.com/softalso/vue-model-admin/pull/19) | `coverage`   | `ERROR: Coverage for lines (97.22%) does not meet "src/api/**" threshold (99%)`                             |
| 无追踪编号 skip  | [#20](https://github.com/softalso/vue-model-admin/pull/20) | `hygiene`    | `tests/unit/__hygiene-check__.spec.ts:3 skip/fails/todo 缺少追踪编号`                                       |
| 新增代码覆盖不足 | [#21](https://github.com/softalso/vue-model-admin/pull/21) | `coverage`   | `[diff-coverage] 基准 origin/dev` / `新增代码行覆盖：0/2 = 0.00%`                                           |

首次线上运行暴露并修复：`hygiene` job 没有安装 pnpm，`setup-node` 按 `packageManager` 探测缓存时失败；已在 commit `7fda784` 补上 `pnpm/action-setup`。

分支保护：`dev` 已配置必需检查 `hygiene`、`type-check`、`lint`、`test`、`coverage`、`build`，`strict = true`（要求分支与基线同步后重跑），管理员不豁免；`main` 按约定本次未添加。

### 五、文档同步

- `docs/testing-standards.md` 新增 §九 门禁与豁免（必需检查、阈值表、diff 口径、豁免流程）。
- 路线图 §4.5.7 阈值表改为当前锁定值与阶段 3 抬升目标，并记录 2026-12-01 提前切换。
