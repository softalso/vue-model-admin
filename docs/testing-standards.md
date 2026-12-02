# 测试分层设计规范

- 版本：v1.0
- 定稿日期：2026-11-30
- 适用对象：`tests/**`、`vitest.config.ts`、`mock/**`
- 上游文档：[测试体系建设路线图](./test-strategy-roadmap-2026-11-30.md)（阶段 1 / T06）
- 文档定位：本文件是测试分层的唯一依据。路线图第三节只保留指向本文件的链接，不再维护细节。

本规范可独立阅读，不依赖路线图上下文。文中规则标注：

- **【硬性】**：可机器检查或在评审中直接判定通过/不通过。
- **【建议】**：违反需在 PR 描述里说明理由，不强制阻断。

---

## 一、定位

测试分层的目的是三件事：

1. **有位置可放**：新增用例能唯一确定落在哪个目录，不靠个人习惯。
2. **有规则可依**：能判断一条用例该写在哪一层，以及它应该断言什么。
3. **有归属可追责**：每类资产有明确维护人，变更需要评审。

分层不追求覆盖率数字好看，而追求「失败信息能直接指向缺陷位置」。

---

## 二、四层判定标准

### 2.1 总表

| 维度         | 单元测试                                        | 组件测试                                    | 集成测试（含契约）                                          | 端到端                       |
| ------------ | ----------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------- | ---------------------------- |
| 判定标准     | 单一函数 / composable / store，协作者全部可替换 | 单组件渲染，子组件与 API 可替换             | 2 个以上真实协作者联动（api + composable + 真实 mock 服务） | 真实浏览器 + 完整应用 + 路由 |
| 网络         | 全部 mock                                       | MSW 或 mock                                 | 契约层用真实 `mock/routes.ts`，交互层用 MSW                 | MSW 或独立测试后端           |
| 运行环境     | `node`                                          | `jsdom`                                     | `node`（契约）/ `jsdom`（交互）                             | Playwright                   |
| 典型对象     | `api/core/*`、`models/*`、`composables/*`       | `ProTable`、`ProSearch`、表单、`FormUpload` | T-01~T-17 契约、列表页链路                                  | 登录 → CRUD → 上传           |
| 执行频率     | 每次提交                                        | 每次 PR                                     | 每次 PR                                                     | 合并前 / 每日定时            |
| 目标占比     | ~55%                                            | ~20%                                        | ~20%                                                        | ~5%                          |
| 单条耗时上限 | 100ms                                           | 500ms                                       | 2s                                                          | 60s                          |

判定口诀：**能单点替换协作者是单元；只渲染一个组件是组件测试；必须多个真实部件协作是集成；必须经过浏览器与真实路由是端到端。**

### 2.2 判定流程

新增一条用例时，按顺序回答，命中即停：

1. 被测对象是浏览器里能看见的页面流程，且必须走真实路由吗？→ **端到端**
2. 断言的不变式是「前端序列化 ↔ 后端解析」的协议一致性吗？→ **集成 / 契约**
3. 需要 2 个以上真实协作者同时参与才能构造出该行为吗？→ **集成**
4. 需要把组件挂载到 DOM 才能验证（渲染、事件、插槽）吗？→ **组件**
5. 其余情况 → **单元**

第 4 步之前必须确认「不是因为没有可替换的接缝才被迫挂载组件」；若如此，属于设计问题，先补接缝（见 T08，任务明细见[阶段总结](./archive/phase-summaries/test-phase-2026-11.md)），不要用组件测试掩盖。

### 2.3 正反例（每层一组）

| 层级   | 属于（正例）                                                                              | 不属于（反例）与归属                                                                    |
| ------ | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 单元   | `resolveRetries(NaN)` 返回 0；`serializeUploadValue` 的四种模式枚举                       | 挂载 `ProTable` 断言点击分页后的请求参数 → 组件；起本地 HTTP 服务跑 `users` 分页 → 契约 |
| 组件   | `ProTable` 在 `columnHiddenKeys` 变化时触发的列显隐事件                                   | 通过 `ProTable` 点击搜索后断言 `mock/routes.ts` 解析结果 → 契约（UI 层不得做协议断言）  |
| 集成   | 契约：`GET /users?pageIndex=2&pageSize=10` 返回第 2 页；交互：列表 loading → 数据渲染链路 | 只替换 `request` 函数并断言调用次数 → 单元（协作者全被替换了）                          |
| 端到端 | 登录 → 新增订单 → 列表出现新行 → 删除后消失                                               | 把单组件挂载后跑一整条 CRUD → 组件或集成，不属于端到端                                  |

### 2.4 两条硬约束

- **【硬性】** 契约测试只锁「前端序列化 ↔ mock 解析」的协议一致性，**不得用 MSW 手写 handler 替代真实 `mock/routes.ts`**，否则等于复制前端的错误假设。
- **【硬性】** MSW 只用于 UI 交互断言（loading、错误提示、空态、竞态），**不得用于契约断言**。

---

## 三、目录与命名规则

### 3.1 目录映射

| 内容              | 位置                          | 命名示例                                   |
| ----------------- | ----------------------------- | ------------------------------------------ |
| 单元 / composable | `tests/unit/`                 | `useCrudTable.spec.ts`                     |
| 组件              | `tests/components/`           | `ProTable.spec.ts`                         |
| 契约              | `tests/integration/contract/` | `users.query.spec.ts`                      |
| 链路交互          | `tests/integration/`          | `orders.list-flow.spec.ts`                 |
| 端到端            | `tests/e2e/`                  | `orders.crud.spec.ts`                      |
| 测试助手          | `tests/helpers/`              | `mockServer.ts`、`httpClient.ts`、`msw.ts` |
| 固定数据工厂      | `tests/fixtures/`             | `users.ts`                                 |
| 全局补桩 / 清理   | `tests/setup.ts`              | —                                          |

现状（T07 已落地）：上述目录均已建立，`pnpm test:unit` / `test:components` / `test:integration` 按层执行。新用例必须落在对应目录，**不得**在 `tests/unit/` 下模拟其他层级。

E2E 执行器（2026-12-01，T22 前置）：`tests/e2e/` 由 Playwright 独立执行（`pnpm test:e2e`），已从 vitest 的 `projects` 中移除，避免两套运行器重复扫描同一目录；数据隔离与定位约定见 [tests/e2e/README.md](../tests/e2e/README.md)。

### 3.2 文件名

- **【硬性】** 统一 `<被测对象>.spec.ts`；被测对象用源码文件名的驼峰形式，不加层级前缀（层级由目录表达）。
- **【硬性】** 一个源码文件对应一个 spec 文件；语义相近的小工具可合并，但文件名必须能覆盖全部被测对象。
- **【硬性】** 禁止 `test1.spec.ts`、`misc.spec.ts`、`tmp.spec.ts` 这类无语义命名。

### 3.3 `describe` / `it` 句式

- **【硬性】** `describe` 用被测单元名或链路名：`describe('useCrudTable', ...)`；带子场景时用「被测单元 + 场景域」：`describe('withRetry 等待上限与非法退避', ...)`。
- **【硬性】** `it` 必须自解释：只读 `describe` + `it` 就能知道「测什么、期望什么」。禁止 `it('works')`、`it('test 1')`、`it('should be ok')`、纯编号命名。
- **【硬性】** 缺陷与规则编号作前缀：`CQ-08`、`R2`、`R10`、`T-01`，便于按编号反查。
- **【硬性】** 参数化用例的标题模板（`it.each` 的 `%s`）必须让每一行的语义可区分，禁止所有行共用一个模糊标题。
- 【建议】句式三选一，按可读性优先：
  1. `<场景> <期望>`，期望部分以动词开头（`返回`、`抛出`、`渲染`、`不进入`）：`search 切换条件后清空勾选`
  2. `<场景> 应 <期望>`：`非法重试次数应不进入重试循环`
  3. `<输入> → <输出>`，用于枚举矩阵：`undefined / false → 0，true → 2`
- 【建议】`describe` 已限定被测单元时，`it` 可只写判断维度（如 `isRetryable` 下的「只认超时 / 网络 / 429 / 502 / 503 / 504」），但必须仍能读出期望。

### 3.4 环境与导入

- **【硬性】** 默认环境为 `node`（见 [vitest.config.ts](file:///d:/练习工程/vue-model-admin/vitest.config.ts)）；需要 DOM 的文件首行加 `// @vitest-environment jsdom`，并在文件头注释说明**为什么**需要 jsdom。
- **【硬性】** jsdom 的豁免理由只允许「被测模块在加载期依赖 DOM（如 `locales` 访问 `localStorage` / `document`）」或「被测行为本身就是 DOM 交互」，不得写成「不方便拆依赖」。存在豁免的文件必须登记，待条件成熟后改回 `node`。
  - 当前登记（2026-11-30，T07）：`tests/unit/http.spec.ts`（鉴权读写 token）、`tests/unit/theme.spec.ts`、`tests/unit/spotlight.spec.ts`（被测行为依赖 `matchMedia` / `document` / View Transitions）。
  - 新登记（2026-11-30，T10）：`tests/unit/modelCrud.useModelCrud.spec.ts`（被测模块加载期依赖 `@/composables/app`，其真实实现回退到 antdv 静态 `message` / `Modal`）。
- **【硬性】** 断言优先结构 / key：不断言中文 UI 文案。文案走 `t()`，断言 i18n key 或行为结果。
- **【硬性】** `as never`、`as unknown as` 等类型替身统一收敛到 `tests/helpers/`，用例文件内不出现。
- **【硬性】** 跨层导入禁止：单元层不得导入 `tests/components/**`、`tests/integration/**`；集成层不得调用端到端辅助函数。
- **【建议】** 用例内不出现 `setTimeout` 固定等待；异步一律用 `await` 或 `vi.advanceTimersByTimeAsync`。

### 3.5 特殊归属

- `useModelCrud` 位于 `src/components/model-crud/`，但本质是 composable：纯逻辑与流程归 `tests/unit/modelCrud.useModelCrud.spec.ts`；需要渲染页面的部分归 `tests/components/ModelCrudPage.spec.ts`。

### 3.6 助手使用（T09）

契约层：起真实 `mock/routes.ts`，临时数据目录 + `MOCK_DELAY=0` + 系统分配端口，无需手写端口或清理逻辑。

```ts
import { afterAll, beforeAll } from 'vitest'
import { createTestHttp } from '../../helpers/httpClient'
import { startMockServer, type MockServer } from '../../helpers/mockServer'

let mock: MockServer
beforeAll(async () => {
  mock = await startMockServer()
})
afterAll(() => mock.dispose())
```

请求沿用前端同一条 `createHttp` 调用链，`baseURL` 已含 `/api` 前缀：

```ts
const http = createTestHttp(mock.baseURL)
const page = await http.request<{ rows: unknown[]; total: number }>({
  method: 'GET',
  url: '/users',
  params: { pageIndex: 1, pageSize: 2 },
  expected: 'list',
})
```

交互层：MSW 只做 UI 桩，默认数据来自 `mock/seed.ts`，单条用例可覆盖并在 `afterEach` 自动恢复。

```ts
import { http as mswHttp, HttpResponse } from 'msw'
import { createTestHttp } from '../helpers/httpClient'
import { MSW_BASE_URL, setupMswServer } from '../helpers/msw'

const server = setupMswServer() // 自动注册 beforeAll / afterEach(reset) / afterAll
const http = createTestHttp(MSW_BASE_URL)

it('空态展示', async () => {
  server.use(
    mswHttp.get(`${MSW_BASE_URL}/users`, () => HttpResponse.json({ code: 0, rows: [], total: 0 })),
  )
  // ...断言空态
})
```

约束：同一 spec 只启动一个 `mockServer`（模块缓存会复用首次数据目录，助手会显式报错）；契约断言不得用 MSW（§2.4）。

边界（T13）：交互层只断言页面状态与结构（loading 复位、渲染行数、空态、竞态结果、勾选清理），
不出现中文 UI 文案断言；handler 里的 rows/total 是交互桩，不承担协议正确性。
jsdom 下跨域地址会触发 CORS 预检（OPTIONS），交互用例统一以 `window.location.origin` 作为 baseURL，
示例见 `tests/integration/users.list-flow.spec.ts`。

### 3.7 依赖 i18n / app 的 composable（T10）

`useModelCrud` 这类 composable 内部调用 `useI18n()` 与 `useApp()`。测试只替换这两个边界协作者，不 mock 被测 composable 本身：

```ts
// @vitest-environment jsdom
const { messageSuccess, modalConfirm } = vi.hoisted(() => ({
  messageSuccess: vi.fn(),
  modalConfirm: vi.fn(),
}))

// 部分 mock：保留 createI18n 供 @/locales 在加载期建实例，只把 t 收敛为 key
vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return { ...actual, useI18n: () => ({ t: (key: string) => key }) }
})

vi.mock('@/composables/app', () => ({
  useApp: () => ({
    message: { success: messageSuccess },
    modal: { confirm: modalConfirm },
  }),
}))
```

要点：

- `vue-i18n` 必须**部分** mock：全量替换会打断 `@/locales` 在加载期的 `createI18n`。
- `modal.confirm` 是回调式 API：断言入参后手动调用 `onOk()`，无需渲染真实弹窗。
- `createGlobalState` 的 app 单例跨用例可能残留调用记录，`beforeEach` 用 `mockReset()` 重置。

---

## 四、维护责任

| 资产                                             | 责任人                      | 职责                     |
| ------------------------------------------------ | --------------------------- | ------------------------ |
| `tests/unit/**`、`tests/components/**`           | 功能开发者                  | 随功能代码同 PR 提交     |
| `tests/integration/**`                           | 模块 owner                  | 链路或协议变更时同步更新 |
| `tests/e2e/**`                                   | 测试基建 owner + 模块 owner | 流程变更时共同评审       |
| `tests/helpers/**`、`tests/fixtures/**`、`mock/` | 测试基建 owner              | 统一维护，变更需评审     |
| 门禁阈值、CI 配置                                | 测试基建 owner + 技术负责人 | 调整需双人确认           |

补充约束：

- **【硬性】** 修改 `tests/setup.ts`、`tests/helpers/**`、`mock/**` 的 PR 必须由测试基建 owner 评审。
- **【硬性】** 降低覆盖率阈值、扩大 `coverage.exclude` 必须双人确认，且在 PR 描述写明理由与影响范围。

---

## 五、反模式清单

| 编号 | 反模式                        | 具体表现                                                      | 正确做法                                               |
| ---- | ----------------------------- | ------------------------------------------------------------- | ------------------------------------------------------ |
| A1   | 断言中文 UI 文案              | `expect(wrapper.text()).toContain('新增成功')`                | 断言 `t('...')` 的 key、调用的方法或状态变化           |
| A2   | 依赖执行顺序                  | 模块级变量在多个 `it` 间传递，靠文件内先后顺序成立            | 每个 `it` 自建数据；共享状态放 `beforeEach`            |
| A3   | 过度 mock                     | mock 掉被测逻辑本身；只断言 mock 被调用，不断言行为结果       | 只替换边界协作者，断言最终状态或输出                   |
| A4   | 只在 UI 层做契约断言          | 通过组件交互间接验证 mock 的解析逻辑                          | 协议一致性下沉到 `tests/integration/contract/`         |
| A5   | 用 MSW 手写契约 handler       | 用 `http.get('/users', () => ...)` 自造返回，替代真实路由     | 契约层起真实 `mock/routes.ts`；MSW 仅用于交互场景      |
| A6   | 提交 `it.only`                | 本地调试后忘记删除                                            | 提交前 `check-test-hygiene` 拦截                       |
| A7   | 无追踪编号的 `skip` / `fails` | `it.skip('暂时不跑')` 长期挂账                                | 必须带 issue 链接或任务号（如 `T08`），否则删除        |
| A8   | 跨层导入                      | 单元用例 `import` 组件 SFC 挂载，或集成用例复用 e2e helper    | 按第三节目录归位                                       |
| A9   | 用真实时间 / 随机数           | 直接 `new Date()`、`Math.random()` 参与断言                   | 注入固定时间或种子；时间相关用假定时器                 |
| A10  | 空断言凑数                    | `expect(true).toBe(true)`、只 `expect(fn).toHaveBeenCalled()` | 断言语义结果；未实现逻辑用带任务号的 `skip` 而非空断言 |

---

## 六、耗时上限与执行频率

| 层级   | 单条耗时上限 | 单层总耗时目标 | 执行频率              | 失败处理           |
| ------ | ------------ | -------------- | --------------------- | ------------------ |
| 单元   | 100ms        | ≤ 5 分钟       | 每次提交 / 每次 PR    | 阻断               |
| 组件   | 500ms        | 计入 PR 总时长 | 每次 PR               | 阻断               |
| 集成   | 2s           | ≤ 8 分钟       | 每次 PR               | 阻断               |
| 端到端 | 60s          | —              | 合并前手动 / 每日定时 | 告警，不进 PR 卡点 |

配套规则：

- **【硬性】** 单条用例超过所在层上限视为待优化项，同层总耗时超目标时必须在巡检（阶段 4）中处理。
- **【硬性】** 单元层目标环境为 `node`；现存的加载期 DOM 依赖豁免（见 §3.4）必须逐条登记，消除后改回 `node`。新增单元用例不得以「写起来方便」为由引入 jsdom。
- **【建议】** 分层命令（由 T07 落地，见[阶段总结](./archive/phase-summaries/test-phase-2026-11.md)）：`pnpm test:unit`、`pnpm test:components`、`pnpm test:integration` 走 vitest；`pnpm test:e2e` 走 Playwright，不进 CI 必过门禁；vitest 全量执行用 `pnpm test:run`。

---

## 七、评审与变更

- **【硬性】** 本规范变更需「测试基建 owner + 技术负责人」确认，并在 PR 描述写明变更原因与影响范围。
- **【硬性】** 新增层级的目录结构、命令、门禁阈值三项必须同步更新本文档，不得只改配置。
- 与本规范冲突时以 [`CLAUDE.md`](../CLAUDE.md) 的编码规范为准；本文档只约束测试资产，不覆盖业务编码约定。

---

## 八、与 `CLAUDE.md` 的关系

- 测试文件同样遵守 `CLAUDE.md` 的 TypeScript 与工程纪律（禁止 `any`、ESLint/Prettier 接管格式、提交信息走 Conventional Commits）。
- `CLAUDE.md` 未覆盖测试分层，测试资产以本文件为准；两者冲突时以 `CLAUDE.md` 为准，并提 PR 修正本文件。

---

## 九、门禁与豁免（T17）

### 9.1 必需检查

[ci.yml](file:///d:/练习工程/vue-model-admin/.github/workflows/ci.yml) 拆成 6 个独立 job，分支保护按名字要求以下检查全部通过，任一失败即不可合并：

| 检查       | 内容                                              | 失败处理 |
| ---------- | ------------------------------------------------- | -------- |
| type-check | `pnpm run type-check`                             | 阻断     |
| lint       | `pnpm run lint` + `pnpm run format:check`         | 阻断     |
| hygiene    | `node scripts/check-test-hygiene.mjs`             | 阻断     |
| test       | 单元 / 组件 / 集成用例，通过率 100%，产出 JUnit   | 阻断     |
| coverage   | 全局与分目录阈值、diff 覆盖率 ≥ 80%，产出覆盖率包 | 阻断     |
| build      | `pnpm run build`                                  | 阻断     |

`test` 与 `coverage` 分开是为了让失败信息能区分「用例挂了」与「覆盖不够」，两者并行执行，不做前后依赖。

触发方式（2026-12-02）：`push` 只监听 `main` / `dev`，用于验证合并结果；功能分支由 `pull_request` 触发，避免同一提交同时跑 push 与 PR 两条完整流水线；需要补跑任意分支时使用 `workflow_dispatch`。push 与 PR 的并发组保持独立，若合并到同一组，被 cancel 的 required check 会阻塞 PR 合并。

启用状态（2026-12-02）：`dev` 与 `main` 均已开启分支保护并勾选上述六项，`strict = true`（要求分支与基线同步后重跑）；`main` 额外要求 PR 合并并开启「不允许绕过」（`enforce_admins = true`），本地 pre-push 只保留类型检查；`dev` 尚未要求 PR 且管理员可绕过，后续按需补齐。

E2E（Playwright）不在上述六项内：按路线图约定走每日定时 / 合并前手动，失败只告警，不阻断 PR。

### 9.2 覆盖率阈值

以 `vitest.config.ts` 为唯一实现，路线图 §4.5.7 只保留目标值。

| 范围          | 实测（2026-12-01） | 当前阈值 | 抬升目标             |
| ------------- | ------------------ | -------- | -------------------- |
| 全局（行）    | 70.04%             | 34.83%   | 按阶段实测逐批抬升   |
| 全局（语句）  | 68.86%             | 33.02%   | 同上                 |
| 全局（分支）  | 69.49%             | 40.52%   | 同上                 |
| 全局（函数）  | 61.17%             | 21.83%   | 同上                 |
| `api`         | 97.22%             | 95%      | ≥ 85%（已达标）      |
| `api/core`    | 99.23%             | 97%      | ≥ 85%（已达标）      |
| `models`      | 100%               | 98%      | ≥ 85%（已达标）      |
| `composables` | 98.35%             | 96%      | ≥ 85%（已达标）      |
| `components`  | 56.17%             | 54%      | ≥ 85%（阶段 3 抬升） |

- 阈值统一取「实测值 - 2」，先锁「不下降」；存量低覆盖目录直接设 85% 会让整条门禁长期红灯，抬升必须伴随补测（T19-T21）分批进行。
- 2026-12-02 复核：T19-T21 完成后全局行 79.6% / 分支 78.18%，`api` 95.34% / `api/core` 99.23% / `models` 100% / `composables` 98.34%；`components` 存量仍低于 90%。实际阈值始终以 `vitest.config.ts` 为准。
- **【硬性】** 调整阈值需测试基建 owner + 技术负责人双人确认：PR 中给出调整前后的实测数据与影响范围，再改配置。

### 9.3 diff 覆盖率口径

由 [check-diff-coverage.mjs](file:///d:/练习工程/vue-model-admin/scripts/check-diff-coverage.mjs) 执行，只统计本次变更新增 / 修改的可执行行：

- 分母只认 `coverage/coverage-final.json` 登记的可执行行，注释、空行、纯类型行不计；
- 文件范围与 `coverage.include` 一致（`api` / `composables` / `models` / `components` / `modules` / `stores`）；
- 忽略 `coverage.exclude` 中的类型与再导出文件（`*.d.ts`、`src/api/types.ts`、`src/api/core/types.ts`、`src/components/**/types.ts`、`src/models/index.ts`）；`src/models/types.ts` 含运行时常量，仍需统计；
- 新增文件未进入覆盖率报告时，视为全部新增代码未覆盖；
- 阈值 80%，不足时列出未覆盖行号并阻断。

### 9.4 豁免流程

- **【硬性】** 豁免需技术负责人书面批准（PR 评论或描述），写明理由、影响范围与恢复期限。
- **【硬性】** 豁免有效期不超过 1 个迭代；到期未恢复则门禁重新阻断，未修复期间不得再次申请同一项。
- **【硬性】** 豁免只能临时调整阈值或 CI 配置，并在同一 PR 内附恢复计划；不得用删除用例、`it.skip`、扩大 `coverage.exclude` 绕过（卫生检查仍生效）。

---

## 十、用例失效判定（T22）

> 本节与阶段 4 月度巡检配套：指标定义见 [路线图 §6.1](./test-strategy-roadmap-2026-11-30.md#61-巡检指标)，指标由 [test-audit.mjs](../scripts/test-audit.mjs) 产出。本节只回答「是否失效、如何处理」。

### 10.1 四类判定

| 类别      | 判定信号                                                               | 处置                                         |
| --------- | ---------------------------------------------------------------------- | -------------------------------------------- |
| 失效      | 被测代码 / API 已删除或废弃；断言不再可能失败                          | 先确认源码确已废弃，再删除                   |
| 重复      | 同函数、同分支、同断言重复；同一 `it` 用例块内的重复断言计入冗余率     | 保留最贴近业务语义的一条                     |
| 脆弱      | 依赖真实时间、随机数、执行顺序、外部网络；或 `@flaky-watch` 多轮不一致 | 改用假定时器 / 固定种子 / 顺序隔离，否则删除 |
| 过度 mock | mock 掉被测逻辑本身，只断言 mock 被调用                                | 重写为行为断言                               |

### 10.2 巡检命令与阈值

```bash
node scripts/test-audit.mjs                          # 指标输出到 stdout
node scripts/test-audit.mjs --out=docs/test-audit-YYYY-MM.md
```

- 输出包含指标表、异常清单（耗时 Top 10 / flaky / 零覆盖 / 重复断言候选）、处置建议三部分。
- 健康阈值：冗余率 ≤ 5%、Flaky 率 ≤ 1%、零覆盖文件 0。
- 退出码：`0` 达标；`1` 严重异常（冗余率或 Flaky 率超阈值，或本轮有用例失败）；`2` 环境异常。脚本**不进 CI 必过门禁**，退出码仅供人工巡检判断。

### 10.3 Flaky 标记约定

- **【硬性】** 疑似不稳定用例在标题追加 `@flaky-watch`，例如 `it('同步竞态 @flaky-watch', ...)`；巡检只对标记用例做多轮执行，未标记用例不参与，避免整体成本失控。
- **【建议】** 连续两轮以上结果不一致才判定为 flaky；判定后按 10.1「脆弱」处理，不得直接重跑掩盖。

### 10.4 清理流程

- 每月首个周三执行巡检 → 产出 `docs/test-audit-YYYY-MM.md` → 当周合入清理 PR → 复盘逃逸缺陷。
- **【硬性】** 清理 PR 必须写明删除 / 合并的用例清单、覆盖率前后对比、以及为何不降低有效保护。
- **【硬性】** 冗余率或 Flaky 率连续两月不达标时，在 PR 中列出改造计划；不得通过扩大 `coverage.exclude` 或删除用例规避（卫生检查仍生效）。
