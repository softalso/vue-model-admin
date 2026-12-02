# API 对接收敛 commit（2eea1f4）审查问题清单

- 审查日期：2026-11-27
- 审查对象：commit `2eea1f4890f0648e0c29c306a085624c0d85e2a9`（feat(api): 收敛传输层并统一后端方言适配）
- 设计依据：`docs/api-integration-design-v2-2026-11-26.md`（下称"设计文档"，引用其 §章节 / 附录 / Q-B-E-T 编号）
- 验证情况：逐文件静态审查 + `npm run type-check` 通过；未运行单测 / 构建 / E2E，未做运行时抓包验证
- 范围说明：本次 commit 落地的是设计文档 Phase 0/1/2 的内容（core 基座 + 配置 + normalize + table + 取消/重试 + 上传 + mock 开关）。归入 Phase 3/4 的项单独分组，不计为本次遗漏

> 文档状态（2026-12-02 复核）：R1-R4、R10、R13、R14 已修复；R12 已定稿（非法数字 → `null`）；R5-R9、R11 仍为后续阶段 / 暂不处理。下文保留审查时的原始描述，状态以汇总表与本注记为准。

## 一、问题汇总

| 编号 | 级别               | 问题                                                      | 阶段归属                       | 状态                                                                |
| ---- | ------------------ | --------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------- |
| R1   | 低（文档口径）     | mock 开关默认值与设计文档表述相反                         | 开关能力属 Phase 4，已提前落地 | ✅ 已修复：§5.11 文案已同步，代码保留默认开启                       |
| R2   | 中（隐患）         | 写请求重试未强制校验幂等键                                | Phase 1                        | ✅ 已修复：无 Idempotency-Key 的写请求重试归 0                      |
| R3   | 中                 | 排序编译层已实现但 UI 未接线，Q-09 未闭环                 | Phase 2                        | ✅ 已实施：全链路接线，浏览器三态验证通过                           |
| R4   | 中                 | `useCrudTable` 默认 `buildParams` 未改用规范查询          | 附录 A 要求 / §9.1 迁移期      | ✅ 已按方案 A 落地：`createListQueryParams` + 附录 A 文案更新       |
| R5   | 中                 | 401 无刷新队列与失败跳登录                                | Phase 4                        | 后续阶段                                                            |
| R6   | 中                 | ID 全链路 `number` + `Number()` 强转，未字符串化          | Phase 4 前（§10.2 决策项）     | 后续阶段                                                            |
| R7   | 中                 | 上传缺前端大小限制与 MIME/扩展名白名单（含 SVG 防护）     | Phase 4                        | 后续阶段                                                            |
| R8   | 低                 | validation 字段级错误未在表单消费                         | Phase 3                        | 后续阶段                                                            |
| R9   | 低                 | cookie 鉴权未设 `withCredentials` / CSRF                  | 未明确（auth 类型扩展）        | 后续阶段                                                            |
| R10  | 低                 | 业务错误 traceId 取自请求头而非响应头                     | Phase 1                        | ✅ 已修复：优先取响应头 traceId，回退请求侧值                       |
| R11  | 低                 | create 空响应未从 `Location` 提取 id                      | Phase 0（E-11）                | 暂不处理（接受现状，无调用方依赖返回 id）                           |
| R12  | 低                 | `toWire` 未覆盖金额→分、枚举→code、ID→string              | Phase 2/4                      | ✅ 已定稿：非法数字 → `null`；其余转换随 R6 / 字段元数据扩展        |
| R13  | 低                 | `void crud.load()` 火并遗忘，存在未处理 Promise rejection | 既有模式，§8.3 验收项          | ✅ 已修复：run 不再上抛 ApiError，程序错误仍抛出                    |
| R14  | 低（设计同源隐患） | 非 tag 的 2 元数组一律判为 `between`                      | 与设计 §6.6 伪代码一致，非偏离 | ✅ 已修复：`resolveOp` 按字段 kind / 显式 op 区分 `in` 与 `between` |

## 二、本次 commit 范围内的问题

### R1 mock 开关默认值与设计文档表述相反（已定论：保留现状）

- 设计文档 §5.11 写的是"mock 插件只在显式开启时挂载"（`VITE_USE_MOCK === 'true'` 才挂载，默认关）。
- 实现：`vite.config.ts:53` `const useMock = env.VITE_USE_MOCK !== 'false'`，默认开启，显式 `false` 才关闭；`vite.config.ts:87-95` 关闭 mock 时启用真实后端代理。
- 结论（2026-11-27 讨论）：**当前没有真实后端，默认开 mock 才能开发调试，属有意保留，代码不改**。设计文档口径同步已随 R1 修复完成（见第六节修复记录）。
- 联调前检查项：确认环境变量已设置，防止 mock 抢先拦截真实请求（设计文档结论 #4 / §3.4 描述的风险在"忘记关 mock"时仍然存在）。

### R2 写请求重试未强制校验幂等键（隐患，当前无触发点）

- 设计文档 §5.9：只重试幂等请求（GET/HEAD/OPTIONS），或显式声明幂等且带 `Idempotency-Key` 的写请求。
- 实现：
  - `src/api/core/http.ts:97`：`resolveRetries(options.retry ?? (isIdempotent(method) ? true : false))` —— 写请求传 `retry: true` 即可获得 2 次重试；
  - `src/api/core/retry.ts:27-33`：`isRetryable` 只判断错误 kind/status，不校验幂等键；
  - `src/api/core/types.ts` 的 `RequestOptions` 无 `idempotent` 标记位（仅有 `idempotencyKey`，`http.ts:78` 会注入请求头）。
- 风险场景：非幂等写（如创建）在"后端已处理成功但响应丢失 / 超时"时自动重试，会产生重复数据（B-08/E-20）。
- 当前状态：写请求默认 `retry: false`，仓库内无给写请求开 retry 的调用点，**是约束缺失的隐患，不是现存 bug**。
- 修复方向：写请求的 `retries` 仅在 `options.idempotencyKey` 存在时允许 > 0，否则归零（约 3 行，集中于 `core/http.ts` 一处）。

### R3 排序编译层已实现但 UI 未接线（Q-09 未闭环）

- 已就绪：`core/query.ts:56-70` `compileSort`、`query.ts:104` sort 分支、`core/types.ts` `ListQuery.sort`；默认配置 `config.ts:24` `sort: 'sortTag'`；mock 端 `mock/routes.ts:268-272` 已支持 `sortTag/sortDir`。
- 断点：`a-table @change` 在 `src/components/pro-table/ProTable.vue:442-446` 只取 `current/pageSize`，丢弃 antd 回传的 `sorter`；`useModelCrud.ts:163-170` 的 `buildParams` 不产出 `sort`；全仓库无 `ListQuery.sort` 赋值点。
- 后果：`columnProps: { sorter: true }`（如 `src/modules/products/model.ts`）只能渲染排序按钮，点击后请求永远不带排序参数，T-04 用例无法通过。
- 修复方案（4 个触点，详见评审讨论）：
  1. `useCrudTable` 持有 `sort` 状态，`BuildParams` 增加第 4 参 `sort`（TS 函数参数兼容性保证旧三参实现仍可赋值），新增 `onSortChange`（排序变化 → 页码回 1 → 重新请求）；`reset` 保留 sort（与 pageSize 行为一致，避免列头高亮与状态不一致）。
  2. `ProTable.onTableChange` 接收 antd 第 3 参 `sorter`，标准化为 `SortInput[]`（`descend/ascend → desc/asc`，取消排序 → 空数组），经 `change` 事件第 3 参上抛。
  3. `ProCrudPage.onPageSelect` 比较排序是否变化：变化走 `crud.onSortChange`，否则走原分页逻辑。
  4. `useModelCrud.buildParams` 把 `sort` 合入 `ListQuery`。
- 验证：products 页点击 price/sales 列头 → 请求带 `sortTag=price&sortDir=desc`，mock 排序生效。

### R4 `useCrudTable` 默认 `buildParams` 未改用规范查询

- 附录 A 要求"默认 `buildParams` 改用规范查询"；实现 `src/composables/useCrudTable.ts:180-182` 仍为旧嵌套 `{ ...query, page: { pageIndex, pageSize } }`（本次仅新增 `runSeq`）。
- 关键事实（影响方案选择）：
  - `useCrudTable` 唯一使用方是 `ProCrudPage.vue:184`，`ProCrudPage` 唯一使用方是 `ModelCrudPage`，7 个业务页面全部经 `useModelCrud` 显式提供 `buildParams` —— **旧默认值当前无实际消费者**；
  - `normalizeSearch(values, fields)` 的 `fields` 必填（`normalize.ts:21-24`），通用 `useCrudTable` 没有字段元数据，无法在默认值里完整产出 `Filter[]`（eq/like、in/between 的区分都依赖 `FieldDef.kind`）；
  - 设计文档 §9.1 迁移策略本就说"并存期保留旧默认值，迁移完成后删除"，与附录 A 存在内部张力。
- 候选方案：
  - A（推荐）：旧默认值不动，新增显式工厂 `createListQueryParams(fields)` 供新页面使用；附录 A 表述改为"提供规范查询构建器，旧默认值迁移完成后删除"。零破坏，符合 §9.1。
  - B：按附录 A 字面改默认值为规范查询。需引入无元数据的启发式 normalize（eq/like、in/between 靠猜，正是 R14 的隐患来源），且要求消费默认值的页面 request 必须走 `createTableApi`，改动收益低、语义差。
- 已按方案 A 落地（见第六节修复记录）：新增 `createListQueryParams(fields)` 规范查询构建器，旧嵌套 `page` 默认值保留至迁移完成。

## 三、后续阶段项（设计已承诺，本次不计遗漏）

### R5 401 无刷新队列与失败跳登录（Phase 4）

- 设计 §5.8 提示策略表 / E-18 / T-12：`http 401` 触发刷新队列，失败跳登录。
- 现状：`core/errors.ts:113` 把 401 归为 `http` 仅 toast；`core/http.ts` 无刷新 / 重放 / 跳转分支。
- 方向：request 包装层加 401 单飞刷新队列，刷新成功重放原请求，失败跳登录页。

### R6 ID 全链路未字符串化（Phase 4 前，§10.2 决策项）

- 设计 §4.3 约束 #5 / §10.1 #8 / §10.2 / E-12 / T-18：ID 字符串化，避免 `Long`/`int64` 超 `2^53-1` 失真。
- 现状：`useModelCrud.ts:28` `ModelApi<{ id: number }>`；`:69` `editingId: Ref<number | null>`；`:207`、`:268`、`:279` 多处 `Number()` 强转；`model.ts` 主键类型为 number。
- 方向：`ModelApi` / `createTableApi` 的 Id 与模型 id 改 `string`，API 边界转换，去掉 `Number()` 强转；UI 层按需展示。

### R7 上传缺前端大小 / 类型白名单（Phase 4）

- 设计 §5.10 / E-15 / E-17：大小限制（前后端双重）、MIME/扩展名白名单、禁止 SVG 同源直出。
- 现状：`FormUpload.vue` `defaultUpload` 已走统一传输层且不回写 `thumbUrl`（符合设计），但无 `beforeUpload` 大小/类型校验；`accept` 只约束文件选择器，自定义上传路径不拦截超限文件或 SVG。
- 方向：`defaultUpload` / 默认 `beforeUpload` 加 `file.size` 上限与扩展名/MIME 白名单，拒绝 SVG 等可执行类型。
- 状态（2026-12-02）：仍未实现。当前 `FormUpload` 只透传 `accept` / `beforeUpload` 挂载点，具体大小与 MIME 规则需由页面传入；组件用例仅锁定挂载点透传与失败项不写值。

### R8 validation 字段级错误未在表单消费（Phase 3）

- 设计 §5.8 / §3.3 / T-11：字段级展示 + 汇总提示。
- 现状：`ApiError.details` 已携带后端错误体（`core/errors.ts:119`），但 `ModelFormModal` 未读取回填字段错误，仅汇总 toast。
- 方向：`submitForm` 捕获 `ApiError` 后按 `details` 映射表单字段错误（DRF `{field:[msg]}`、FastAPI `{detail:[{loc,msg}]}` 需按配置解析）。

### R9 cookie 鉴权未设 withCredentials / CSRF（auth 扩展）

- 设计 §6.1 `auth.type` 含 `'cookie'` / E-23。
- 现状：`core/http.ts:51-55` 只实现 bearer 注入；cookie 分支无 `withCredentials: true`、无 CSRF 头，cookie 模式实际不可用。
- 方向：cookie 模式下实例配置 `withCredentials` 并按约定注入 CSRF token。

## 四、低优先级 / 小改项

### R10 业务错误 traceId 取自请求头而非响应头

- `core/http.ts:126` 业务错误分支用 `response.config.headers.get('X-Request-Id')`（前端请求侧生成值）；HTTP 错误分支 `core/errors.ts:120` 用 `response.headers`（后端回传值）。
- 影响：后端 echo 的 trace id 与请求不同时，业务错误丢失后端 traceId，无法关联后端日志（§5.5/§5.8 traceId 透出）。
- 已修复：业务错误分支改为 `pickTraceId(response.headers) ?? 请求侧 X-Request-Id`，与 HTTP 错误分支取值顺序一致。

### R11 create 空响应未从 Location 提取 id（E-11，可选）

- 设计 E-11 / B-10：`201 + Location` 时从响应头取 id。
- 现状：`table.ts:47-54` create/update 空响应返回 `undefined`，未解析 `Location`。当前调用方不依赖返回值，无功能故障。
- 方向：空响应且 201 时解析 `response.headers.location` 回填 id。

### R12 toWire 扩展点未覆盖全部设计转换（随 R6 处理）

- 设计 §6.7：日期格式化、金额→分、大整数 ID→string、枚举→code、文件→URL。
- 现状：`normalize.ts:81-94` 仅日期格式化 + 数字字符串转 number。
- 方向：按字段 `kind`/元数据补齐金额分、枚举 code、ID 字符串化，或 `FieldDef` 增加显式 `toWire` 钩子。
- 决策（2026-11-30）：非法数字（`'abc'`、`'1.2.3'` 等 `Number` 后非有限值）统一返回 `null`；查询侧由 `buildFilter` 丢弃该条件，不产出 `'null'` / `'NaN'`。千分位、全角数字不在本轮扩围。见 `src/api/normalize.ts` 与 `tests/unit/normalize.spec.ts`。

### R13 未处理的 Promise rejection（§8.3 验收项，既有模式）

- `useCrudTable.run` 对最新请求失败会 `throw`（`useCrudTable.ts:208-211`），`ProCrudPage.vue:255` `void crud.load()` 丢弃 promise，失败时产生未处理 rejection。
- 本次改动了 `run` 的 catch 行为，已一并收口：`run` 不再上抛 `ApiError`（失败提示已由传输层统一完成），仅非 `ApiError` 的程序错误继续抛出以暴露 bug；`load/search/reset/翻页/排序/refresh` 全部继承该行为，无需调用方逐个 catch。

### R14 非 tag 的 2 元数组一律判为 between（设计同源隐患，非偏离）

- `normalize.ts:37-49` 与设计 §6.6 伪代码一致；多选控件恰好选 2 项时会被误判为区间而非 `in`（`mock/routes.ts:247-258` 同样按 2 候选做区间比较）。
- 方向：按字段 `kind` 或显式区间标记区分 `in` 与 `between`，而非仅凭数组长度。

## 五、已验证符合设计的点（无需改动）

- 三层边界落地：`normalizeSearch/normalizePayload`（提交时）→ `compileListQuery/compileFilters`（请求时）→ `encodeQuery/encodeBody`（传输时）。
- 统一 `ApiError`：kind 分类、canceled 静默、同一 message 1.5s 去重、429 解析 `Retry-After`。
- 取消键 + 请求序号 latest-wins：`core/cancel.ts` + `useCrudTable.run` 的 `runSeq`。
- 空值语义单点化：create 省略 / edit 显式空值，`0/false/[]` 与空值严格区分（`normalize.ts` + `core/query.ts:21-25`）。
- 空响应容错：204 / 空 body，`expected: 'list'` 回退空列表。
- 上传走统一传输层、multipart 不写 Content-Type 保留 boundary、不回写 `thumbUrl`。
- 配置三级覆盖：默认配置对齐 mock（repeat 数组、pageIndex 分页、rows/total 解包、idsFormat comma），Spring preset 示例 + 单请求覆盖。
- 换后端不改页面：`model.ts` 签名不变改走 `createTableApi`，`http.ts` 保留兼容薄封装。

## 六、修复记录（2026-11-27，分支 docs/fix-review-issues）

| 编号 | 改动                                                                                                                                                                                     | 涉及文件                                                                                                                                                   |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1   | §5.11 改为"开发默认开启 mock，联调时 `VITE_USE_MOCK=false` 关闭并走代理"，与实现一致                                                                                                     | docs/api-integration-design-v2-2026-11-26.md                                                                                                               |
| R2   | 写请求仅在携带 `Idempotency-Key` 时允许重试，否则 retries 归 0                                                                                                                           | src/api/core/http.ts                                                                                                                                       |
| R3   | 排序全链路：`BuildParams` 第 4 参 `sort` + `useCrudTable.sort/onSortChange`；`ProTable` 上抛标准化 sorter；`ProCrudPage` 排序变化走 `onSortChange`；`useModelCrud` 合入 `ListQuery.sort` | src/composables/useCrudTable.ts、src/components/pro-table/ProTable.vue、src/components/pro-crud/ProCrudPage.vue、src/components/model-crud/useModelCrud.ts |
| R4   | 新增 `createListQueryParams(fields)` 规范查询构建器，`useModelCrud` 复用；附录 A 文案同步（旧嵌套 `page` 默认值保留至迁移完成）                                                          | src/composables/useCrudTable.ts、docs/api-integration-design-v2-2026-11-26.md                                                                              |
| R10  | 业务错误分支优先取响应头 `x-request-id`（复用 `pickTraceId`），回退请求侧生成值                                                                                                          | src/api/core/http.ts、src/api/core/errors.ts                                                                                                               |
| R13  | `run` 捕获后不再上抛 `ApiError`（失败已由传输层提示），仅非 `ApiError` 的程序错误继续抛出；`void crud.load()` 等火并遗忘调用不再产生未处理 rejection                                     | src/composables/useCrudTable.ts                                                                                                                            |

验证：

- `npm run type-check` 通过。
- 浏览器实测（products 页价格列）：升序请求带 `sortTag=price&sortDir=asc` 且价格递增；降序 `sortDir=desc` 且递减；取消排序后请求不再带 `sortTag`。T-04 核心场景通过。
- 排序交互约定：排序变化页码回 1；翻页/搜索/重置保留排序（与 pageSize 行为一致，避免列头高亮与状态分裂）。
