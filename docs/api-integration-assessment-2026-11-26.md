# 前端与真实后端服务对接：技术评估与通用适配层设计

- 报告日期：2026-11-26
- 评估对象：`src/api/http.ts`、`src/api/model.ts`、`src/composables/useCrudTable.ts`、`src/components/pro-crud/ProCrudPage.vue`、`src/components/model-crud/useModelCrud.ts`、`src/components/pro-controls/FormUpload.vue`、`mock/routes.ts`、`vite.config.ts`
- 评估方式：代码逐行核对 + 契约对照 + 跨技术栈官方行为口径比对 + 复核既有运行时探测结论
- 变更声明：本报告只做评估与设计，不修改任何业务代码

> ⚠️ 文档状态（2026-12-02）：本文是 2026-11-26 的评估基线。传输层收敛已落地（commit `2eea1f4` 及后续迭代），当前实现与未完成项以 [api-integration-review-2026-11-27.md](./api-integration-review-2026-11-27.md) 与 [api-integration-design-v2-2026-11-26.md](./api-integration-design-v2-2026-11-26.md) 为准；下文“现状”章节描述改造前状态，仅作历史对照。

---

## 一、结论摘要

先纠正一个前提：**当前项目并不是"只有 GET 参数拼接"**。写操作（POST/PUT/DELETE）已经通过 axios 发送 JSON body，响应也有统一响应壳和拦截器。真正的问题是：

> 这套实现是**与自带 mock 一一对齐的私有演示契约**，不是**可与任意真实后端对接的传输层**。

GET 数组序列化（`tags[]=x` vs `tags=x`）只是最容易被发现的症状，不是问题全貌。如果只加一行 `paramsSerializer`，能修好当前 mock，但换到 Spring / DRF / FastAPI / Gin 时仍会在分页基数、排序参数、区间语义、错误结构、空值语义、大整数精度等位置继续失败。

核心结论：

| #   | 结论                                                    | 代码证据                                                                                                                                         | 影响                                                                |
| --- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| 1   | 传输层没有协议适配概念，序列化策略完全依赖 axios 默认值 | `src/api/http.ts:39-42` 只配置了 `baseURL`/`timeout`                                                                                             | 数组、嵌套、布尔、日期、空值全部处于"未定义"状态                    |
| 2   | 同一仓库存在两套分页入参契约                            | `useCrudTable.ts:181-182` 默认 `{...query, page:{pageIndex,pageSize}}`；`useModelCrud.ts:161-165` 使用平铺 `pageIndex/pageSize`                  | 换后端时两处需要分别适配，容易只改一处                              |
| 3   | 响应解包存在三套并行约定                                | `http.ts:82-86` 认 `rows/total`；`useCrudTable.ts:71-74` 白名单探测 `data/rows/list` + `limit/total/count`；`useModelCrud.ts:168-172` 再映射一次 | 真实后端的 `content/totalElements`、`results/count`、裸数组都接不住 |
| 4   | mock 的宽松性掩盖了真实后端差异                         | `mock/routes.ts:195-211` 的 `readBody` 不校验 `Content-Type`；未知 query 键静默忽略；错误码与 HTTP 状态同值                                      | "mock 能跑通"不能证明"真实后端能跑通"                               |
| 5   | 上传通道绕过统一传输层                                  | `FormUpload.vue:99-100` 的 `action: '/api/files'` 由 antd Upload 直接发 XHR                                                                      | 鉴权头、超时、错误归一化、环境切换全部失效                          |
| 6   | 缺少取消、重试、鉴权刷新、契约校验、可观测等生产级能力  | `useCrudTable.ts:196-206` 无请求序号/取消；`http.ts:45-49` token 只做占位注入                                                                    | 竞态覆盖、重复提示、401 无法恢复、问题无法定位                      |

一句话建议：

> **把后端视为可插拔的 "profile"，前端只产出规范化的查询模型与业务载荷，由适配层编译成目标后端方言。**

### 1.1 与既有 CQ-01 修复方案的关系

`docs/project-review-2026-11-24.md` 中 CQ-01 给出的修复是：

```ts
paramsSerializer: {
  indexes: null
}
```

这条修复**必要但不充分**：

- 它只解决"重复键"一种数组格式，且把格式硬编码在全局实例上；
- 它无法表达区间、嵌套、分页基数、排序、关键字等语义；
- 它无法适配 DRF 的 `tags__in`、Spring 的 `page=0`、FastAPI 的 `skip/limit`、Gin 的 `QueryArray`；
- 它仍然是"前端猜测后端"，而不是"后端声明 profile，前端编译"。

本报告的设计**向下兼容**这条修复：`mock` profile 的 `arrayFormat` 就是 `repeat`，落地后 CQ-01 自然关闭，同时不再需要为下一个后端再改一次传输层。

---

## 二、现状盘点（代码级）

### 2.1 传输层

`src/api/http.ts` 当前能力：

- 单例 `axios.create({ baseURL: '/api', timeout: 10_000 })`，无 `paramsSerializer`、无 `Accept`、无 `withCredentials`、无重试、无取消、无追踪头。
- 请求拦截器只从 `localStorage` 注入 `Authorization: Bearer <token>`。
- 响应拦截器识别 `body.code`，非 0 统一 toast + reject；HTTP 错误按 `status` toast + reject。
- 成功响应不拆壳，保留 `{ code, message, rows, total, data }` 外层。
- 业务函数 `fetchList/postCreate/putUpdate/removeOne/removeMany` 直接依赖这套壳。

结论：传输层同时承担了 **HTTP 客户端 + 序列化 + 解包 + 错误提示 + 业务契约** 五种职责，任何一层变化都会牵动其他层。

### 2.2 请求构造：两条并行路径

| 路径         | 代码位置                  | 实际入参形状                                     |
| ------------ | ------------------------- | ------------------------------------------------ |
| 通用 CRUD 页 | `useCrudTable.ts:181-182` | `{ ...查询条件, page: { pageIndex, pageSize } }` |
| 模型 CRUD 页 | `useModelCrud.ts:161-165` | `{ ...查询条件, pageIndex, pageSize }`           |

`ProCrudPage.vue:184-191` 把页面的 `buildParams` 透传给 `useCrudTable`，所以模型页能覆盖默认嵌套形状。这套"默认值 + 覆盖"的设计本身是好的，但它意味着：

- 仓库里没有唯一的分页契约；
- 新页面若忘记传 `buildParams`，会得到嵌套 `page`，而 mock 只认平铺 `pageIndex/pageSize`，请求会静默退化为默认分页；
- 换后端时必须在两个位置分别对齐。

### 2.3 响应解析：三套约定并存

| 层                        | 期望形状                               | 位置                      |
| ------------------------- | -------------------------------------- | ------------------------- |
| `fetchList`               | `{ code, rows, total }`                | `http.ts:82-86`           |
| `useCrudTable` 默认探测器 | `data/rows/list` + `limit/total/count` | `useCrudTable.ts:71-99`   |
| `useModelCrud.request`    | 再要求 `{ rows, total }`               | `useModelCrud.ts:168-172` |

真实后端常见形状与之对照：

| 后端                       | 列表响应                                                       |
| -------------------------- | -------------------------------------------------------------- |
| Spring Data `Page<T>`      | `{ content, totalElements, totalPages, number, size }`         |
| DRF `PageNumberPagination` | `{ count, next, previous, results }`                           |
| FastAPI 常见写法           | 裸数组 `[...]` 或自定义 `{ items, total }`                     |
| Express / Gin 自定义       | 无统一约定，可能是裸数组、`{ data, total }`、`{ list, count }` |

当前 `useCrudTable` 的白名单探测能覆盖一部分 `data/rows/list`，但**覆盖不了 `content`、`results`、`items`**，也覆盖不了 `totalElements`、`count`。更关键的是：模型页走的是 `fetchList`，它只认 `rows/total`，探测器根本不会生效。

### 2.4 mock 的宽松性掩盖了真实差异

`mock/routes.ts` 的关键实现：

- `readBody`（`:195-211`）只按 JSON 解析，**不检查 `Content-Type`**。真实 Spring `@RequestBody` 在 `text/plain` 下直接 415。
- 查询过滤只遍历白名单字段，未知键静默忽略。真实后端可能直接 400（严格校验）或忽略（宽松），行为不一致。
- `tags[]` 读不到，但不会报错，只是过滤条件失效 → **静默错误**。这是最危险的失败模式。
- `pageIndex` 非数字回退 1，`pageSize` 超过 200 截断。真实后端可能 400 或抛出类型转换异常。
- 业务失败时 `code` 与 HTTP `status` 同值，真实后端往往 `HTTP 200 + code:500`、`HTTP 400 + code:10001`、或纯 HTTP 语义。
- 没有响应 schema 校验，前端多读/少读字段都不会被发现。

结论：**mock 是"宽容的本地实现"，不是"契约测试替身"**。用它验证通过，只能证明前端与 mock 兼容。

### 2.5 能力矩阵

| 能力                  | 当前状态             | 说明                                                |
| --------------------- | -------------------- | --------------------------------------------------- |
| GET 标量查询          | 支持                 | axios 默认序列化                                    |
| GET 数组查询          | 名义支持，实际不可控 | 默认 `tags[]=a`，与 mock 不符                       |
| GET 嵌套对象          | 未定义               | 默认 `page[index]=1` 形式，后端未必识别             |
| GET 区间查询          | 未定义语义           | 靠"同键重复两次"隐式表达                            |
| GET 排序              | 部分支持             | 列表接口有 `sortTag/sortDir`，但表格未接线（CQ-05） |
| POST/PUT JSON         | 支持                 | 依赖 axios 默认 `application/json`                  |
| form-urlencoded       | 不支持               | 无编码通道                                          |
| multipart             | 旁路支持             | antd Upload 直连，绕过拦截器                        |
| 下载/Blob             | 不支持               | 无 `responseType` 统一处理                          |
| 响应解包              | 私有壳               | 不支持 Spring/DRF/FastAPI 形状                      |
| 业务错误归一          | 部分支持             | 只认 `code !== 0`                                   |
| 字段级校验错误        | 不支持               | DRF/FastAPI 的错误数组无法展示                      |
| 401 刷新              | 不支持               | 无刷新队列                                          |
| 取消/竞态             | 不支持               | CQ-09                                               |
| 重试/退避             | 不支持               | 无                                                  |
| 幂等键                | 不支持               | 无                                                  |
| 请求/响应 schema 校验 | 不支持               | 无                                                  |
| traceId/耗时上报      | 不支持               | 无                                                  |
| mock/真实切换         | 不支持               | mock 插件始终挂载                                   |

---

## 三、当前方案的局限性

### 3.1 GET 查询参数

| 编号 | 局限                 | 具体表现                                                     | 真实后端后果                                                                |
| ---- | -------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Q-01 | 数组序列化未声明     | axios 默认 `tags[]=a&tags[]=b`                               | Spring/DRF/FastAPI/Gin 普遍读不到；Express 需 `extended:true` 才认          |
| Q-02 | 多值格式不可选       | 无法切换到 `tags=a,b` 或 `tags=a&tags=b`                     | Spring `List` 支持逗号，DRF/Gin 多数只认重复键，靠猜                        |
| Q-03 | 嵌套对象无规范       | `page: { pageIndex, pageSize }` 默认变成 `page[pageIndex]=1` | Spring 需 `page.index` 点路径；FastAPI 一般不接收嵌套 query                 |
| Q-04 | 空值语义缺失         | `''`、`null`、`undefined` 都靠 axios 默认处理                | `Optional[int]` 收到 `field=` 会 422；Django 可能当空串入库                 |
| Q-05 | 布尔格式未定义       | 发送 `true/false`                                            | 部分后端/网关只认 `1/0`；Python 侧 `BooleanFilter` 对大小写敏感             |
| Q-06 | 日期格式与时区未定义 | `YYYY-MM-DD` 本地日期                                        | Spring `LocalDateTime` 需 ISO；Gin `time.Time` 需 RFC3339；跨时区会偏移     |
| Q-07 | 区间语义靠"重复两次" | `birthDate=2020-01-01&birthDate=2021-01-01`                  | 后端只能看到两个值，无法知道是区间；DRF 需 `__gte/__lte`，JPA 需 `From/To`  |
| Q-08 | 分页词汇与基数不统一 | `pageIndex` 从 1 开始、`pageSize`                            | Spring `page` 从 0 开始；FastAPI 常用 `skip/limit`；DRF 用 `page/page_size` |
| Q-09 | 排序无标准           | `sortTag/sortDir` 是本项目私有词                             | Spring 用 `sort=field,desc`；DRF 用 `ordering=-field`                       |
| Q-10 | 关键字搜索无语义     | 直接透传表单字段                                             | 后端可能是 `q`/`keyword`/`search`，且需要区分精确/模糊/前缀                 |
| Q-11 | URL 长度与敏感性     | 全部条件进 query                                             | 大量 id、长文本会触发 414/网关限制；条件进入访问日志                        |
| Q-12 | 编码细节不可控       | 中文、`+`、`%`、`&`、`#`、方括号                             | 网关二次解码、WAF 拦截、后端取到 `tags[]` 而非 `tags`                       |
| Q-13 | 无取消/去重          | 快速搜索/翻页                                                | 旧响应覆盖新结果（CQ-09）                                                   |
| Q-14 | 无缓存语义           | 无条件                                                       | 无法利用 `ETag/If-None-Match`，重复查询全量打后端                           |

其中 Q-01 已在既有检查中做过运行时探测：

```text
GET /api/users?tags=核心      -> total = 17
GET /api/users?tags[]=核心    -> total = 26（全量，过滤失效）
```

这不是"少传一个参数"，而是**查询条件静默失效**，用户和测试都不易察觉。

### 3.2 请求体与内容协商

- **只有 JSON 一条通道**。Spring 的 `@ModelAttribute`、Express 的 `express.urlencoded()`、Django 的 `request.POST`、Gin 的 `form` 绑定都需要 `application/x-www-form-urlencoded` 或 `multipart/form-data`，当前无法表达。
- **multipart 旁路**。`FormUpload` 用 antd 的 `action` 直传，无法复用 axios 的鉴权、超时、错误归一、profile、traceId。真实项目一旦后端要求签名头或网关 token，上传会单独失败。
- **PUT 语义与"局部更新"混用**。`src/api/model.ts:22` 注释写 "patch 合并"，实际发的是 PUT。真实后端若实现严格 PUT（全量替换），当前"编辑全量提交"尚可；若实现 PATCH（RFC 6902/7396），则需要 `application/json-patch+json` / `application/merge-patch+json`，当前无适配。
- **大整数精度**。Java `Long` / Go `int64` 序列化为 JSON number 后，超过 `2^53-1` 会在 JS 侧失真；雪花 ID 是常见踩坑点。当前 id 类型为 `number`，无字符串保护。
- **命名风格**。Spring/Express 常用 camelCase，Django/FastAPI 常用 snake_case，Go 常见 Pascal/camel。当前 payload key 直接来自前端字段名，无转换层。
- **无幂等键**。网络超时后重试 POST 可能重复创建。Stripe 风格 `Idempotency-Key` 未使用。
- **无 CSRF 处理**。如果真实后端用 Session/Cookie 鉴权（DRF `SessionAuthentication`、Spring Security 默认），非 GET 请求需要 CSRF token；当前只有 Bearer 占位。

### 3.3 响应与错误

- **壳假设过强**：`code/rows/total/data` 是本项目私有协议，不是行业标准。
- **业务码与 HTTP 状态混用**：拦截器先看 `code` 再看 HTTP 状态，真实后端常见"HTTP 200 + 业务失败"、"HTTP 400 + 字段错误数组"、"HTTP 422 + `detail[]`"，当前都无法精确映射。
- **字段级错误丢失**：DRF 的 `{ "name": ["必填"] }`、FastAPI 的 `{ detail: [{ loc, msg }] }` 会被压成一条 `message` 或直接落到 "HTTP 错误 422"。
- **401 无法恢复**：token 过期直接 toast，没有刷新队列，用户只能重新登录。
- **429/503 无退避**：不读取 `Retry-After`，可能放大故障。
- **重复提示**：并发请求同时失败会弹多条相同错误；业务错误与 HTTP 错误可能各弹一次。
- **空响应不容错**：`postCreate/putUpdate` 要求 `data.data !== undefined`；真实后端返回 `201 + Location` 无 body、`204 No Content` 时会误判。
- **无响应 schema 校验**：后端字段改名/类型变化只能靠页面报错暴露。
- **无 traceId 透出**：排障时无法把前端错误与后端日志关联。

### 3.4 工程能力

| 能力       | 现状            | 生产影响                     |
| ---------- | --------------- | ---------------------------- |
| 请求取消   | 无              | 竞态、内存泄漏、无效请求     |
| 重试与退避 | 无              | 瞬时网络抖动直接失败         |
| 鉴权刷新   | 无              | 401 即中断                   |
| 契约生成   | 无              | 手写类型与后端漂移           |
| 契约测试   | 无              | 换后端靠人肉回归             |
| 可观测     | 无              | 无耗时、成功率、traceId      |
| 多环境     | 只有 `/api`     | 测试/预发/生产切换需改代码   |
| mock 开关  | 始终挂载        | 真实联调时 mock 可能抢先拦截 |
| 超时粒度   | 全局 10s        | 上传/导出/报表需要不同超时   |
| 上传安全   | 无大小/类型限制 | XSS/DoS（既有 SEC-03）       |
| 请求去重   | 无              | 重复查询、重复提交           |

### 3.5 与工业界规范的差异

| 维度     | 当前实现                 | 工业界主流                              | 差距                       |
| -------- | ------------------------ | --------------------------------------- | -------------------------- |
| 接口描述 | 手写 + 注释              | OpenAPI 3.1 / JSON Schema               | 无法生成类型、无法契约测试 |
| 错误模型 | 自定义 `{code,message}`  | RFC 7807 Problem Details 或框架标准错误 | 前端无法通用解析           |
| 部分更新 | PUT 全量                 | PATCH + JSON Merge Patch / JSON Patch   | 语义不一致                 |
| 并发控制 | 无                       | `ETag/If-Match`、`version` 字段         | 覆盖更新风险               |
| 幂等     | 无                       | `Idempotency-Key`                       | 重试重复写入               |
| 分页     | `pageIndex/pageSize`     | `page/size`、`offset/limit`、cursor     | 每换后端都要改             |
| 多值     | 未定义                   | 按生态选择 repeat/comma/bracket         | 静默失效                   |
| 时间     | 本地日期字符串           | RFC 3339 / ISO 8601 + 时区              | 跨时区偏移                 |
| ID       | `number`                 | 字符串化 snowflake/UUID                 | 精度丢失                   |
| 鉴权     | localStorage Bearer 占位 | OAuth2/OIDC + 刷新 + CSRF               | 不安全且不可恢复           |
| 可观测   | 无                       | W3C `traceparent` + OpenTelemetry       | 无法排障                   |
| 限流     | 无                       | 429 + `Retry-After`                     | 故障放大                   |
| 缓存     | 无                       | `ETag/If-None-Match`、`Cache-Control`   | 重复流量                   |
| 版本     | 无                       | `/v1` 或媒体类型版本                    | 无法演进                   |

---

## 四、主流后端技术栈差异分析

### 4.1 差异总表

| 维度              | Spring Boot                                                      | Django / DRF                            | FastAPI                                 | Node / Express                        | Go / Gin                              |
| ----------------- | ---------------------------------------------------------------- | --------------------------------------- | --------------------------------------- | ------------------------------------- | ------------------------------------- |
| JSON body 解析    | `@RequestBody`，要求 `application/json`                          | `JSONParser`，要求 `application/json`   | Pydantic body，要求 JSON                | `express.json()` 只解析 JSON          | `ShouldBindJSON` / `Bind` 自动识别    |
| 错误 Content-Type | 415 Unsupported Media Type                                       | 415 Unsupported Media Type              | 常见 422（校验失败）                    | `req.body` 为 `undefined`             | `Bind` 返回 400 并 abort              |
| query 数组        | `?tags=a&tags=b`；单值逗号也会拆                                 | `?tags=a&tags=b`，`getlist`             | `?tags=a&tags=b`，`List[str] = Query()` | 需 `extended:true`，重复键或 `tags[]` | `c.QueryArray("tags")`，不认 `tags[]` |
| query 嵌套对象    | `page.index` 点路径绑定                                          | 不原生支持，需自定义 filter             | 不原生支持                              | `qs` 支持 `page[index]`               | 不原生支持                            |
| 区间查询          | 自定义 `From/To` 或 QueryDSL                                     | `field__gte/__lte`（django-filter）     | 自定义 `field_gte/field_lte`            | 自定义                                | 自定义                                |
| 排序              | `sort=field,desc`（Pageable）                                    | `ordering=-field`                       | 自定义                                  | 自定义                                | 自定义                                |
| 分页              | `page` 从 0 开始，`size`                                         | `page/page_size`，响应 `count/results`  | `skip/limit` 或自定义                   | 自定义                                | 自定义                                |
| 校验错误形态      | 默认 `{timestamp,status,error,path}`；`@ControllerAdvice` 可定制 | `{field:[msg], non_field_errors:[...]}` | `{detail:[{loc,msg,type}]}`             | 自定义（joi/zod/express-validator）   | `validator/v10` 文本，需自定义        |
| 状态码习惯        | 400/404/409/415/500                                              | 400/401/403/404/415                     | 422 为主                                | 自定义                                | 400 为主                              |
| 日期              | JavaTimeModule，ISO-8601；`java.util.Date` 需确认配置            | DRF 默认 ISO-8601                       | Pydantic 默认 ISO-8601                  | 自定义                                | `time.Time` 默认 RFC3339              |
| 命名风格          | camelCase                                                        | snake_case                              | snake_case                              | camelCase 常见                        | Pascal/camel 常见                     |
| 大整数            | `Long` 直接输出 number                                           | Python `int` 直接输出 number            | Python `int` 直接输出 number            | `number` 精度风险                     | `int64` 精度风险                      |
| CSRF              | Session 鉴权时需要                                               | `SessionAuthentication` 强制            | 默认无                                  | 默认无                                | 默认无                                |
| 请求体大小        | `max-http-form-post-size` / 容器限制                             | `DATA_UPLOAD_MAX_MEMORY_SIZE`           | 由 ASGI/代理限制                        | `express.json({limit})` 默认 100kb    | 默认无，靠代理                        |
| 尾斜杠            | 无强制                                                           | `APPEND_SLASH`，POST 可能直接报错       | 无强制                                  | 无强制                                | 无强制                                |

### 4.2 Spring Boot

关键行为：

1. `@RequestBody User user` 只接受 `application/json`（以及 `application/*+json`）。发送 `text/plain` 或 `x-www-form-urlencoded` → 415。
2. form 提交要用 `@ModelAttribute`；query 参数用 `@RequestParam` 或 `@ModelAttribute`。
3. `@RequestParam List<String> tags` 支持两种形式：
   - `tags=a&tags=b`（重复键）
   - `tags=a,b`（Spring 的 `StringToCollectionConverter` 会按逗号拆）
     但 **不认 `tags[]=a`**。
4. `Pageable` 约定：`page=0` 表示第一页，`size=20`，`sort=field,desc`；响应是 `content/totalElements/totalPages/number/size`。
5. Bean Validation：`@Valid` 失败抛 `MethodArgumentNotValidException`，默认 400；字段级错误需要 `@ControllerAdvice` 才能变成前端可用的结构。
6. Jackson 默认忽略未知字段（Spring Boot 关闭了 `FAIL_ON_UNKNOWN_PROPERTIES`），所以前端多传字段通常不报错，但不能依赖。
7. `Long` 序列化为 JSON number，超过 `2^53-1` 前端会精度丢失，常见解决是 `@JsonSerialize(using = ToStringSerializer.class)`。
8. 若使用 Session/Cookie 鉴权，POST/PUT/DELETE 需要 CSRF token；Bearer 模式不需要。

对前端的硬性要求：显式 JSON Content-Type、page 基数转换、数组用重复键或逗号、排序用 `sort`、日期用 ISO、ID 字符串化。

### 4.3 Django / DRF

关键行为：

1. DRF 的 parser 按 `Content-Type` 选择；没有匹配的 parser → 415。JSON 请求必须是 `application/json`。
2. `request.POST` 只对 `application/x-www-form-urlencoded` 和 `multipart/form-data` 有值；JSON 必须走 `request.data`。
3. query 数组：`request.query_params.getlist('tags')` 读取重复键；**不认 `tags[]`**。
4. `django-filter` 的约定是 `tags__in=a,b` 或 `field__gte/__lte`，与前端直接传字段名不同。
5. `PageNumberPagination` 默认响应 `{count,next,previous,results}`；`page_size_query_param` 默认是 `None`，客户端传 `page_size` 不会生效，必须显式配置。
6. 校验失败 → 400，结构为 `{field: ["消息"], non_field_errors: ["消息"]}`。
7. `SessionAuthentication` 对非安全方法强制 CSRF；JWT 方式不强制。
8. `APPEND_SLASH=True` 时，POST 到无尾斜杠 URL 可能抛 `RuntimeError`，而不是安全重定向（重定向会丢 body）。
9. 日期默认 ISO-8601；`BooleanFilter` 接受 `true/false`（大小写需确认配置）。

对前端的硬性要求：区分 JSON/form 通道、数组重复键、区间用 `__gte/__lte`、分页 `page/page_size`、错误字段数组解析、注意尾斜杠。

### 4.4 FastAPI

关键行为：

1. Pydantic body 需要 JSON；发送 form 需要 `python-multipart` 且显式声明 `Form()`。
2. query 数组：`tags: list[str] = Query(None)` 读取重复键；**不认 `tags[]`**。
3. query 嵌套对象不原生支持，通常要拆成 `page`、`size` 两个标量。
4. 校验失败 → 422，结构为：

```json
{
  "detail": [{ "loc": ["body", "name"], "msg": "field required", "type": "value_error.missing" }]
}
```

5. Pydantic v2 默认 lax 模式会把 `"1"` 转成 `1`、`"true"` 转成 `true`，但不要依赖隐式转换；严格模式下会直接 422。
6. 响应默认按 `response_model` 过滤字段；未声明时可能返回 ORM 对象序列化结果。
7. 日期用 ISO-8601，`datetime` 无时区时语义不明确。
8. Python `int` 无上限，但序列化到 JS number 仍有精度风险。

对前端的硬性要求：JSON Content-Type、数组重复键、分页 `skip/limit` 或自定义、错误 `detail[]` 解析、日期带时区。

### 4.5 Node.js / Express

关键行为：

1. `express.json()` 只解析 `application/json`；未挂载时 `req.body` 是 `undefined`，容易在业务层抛 `Cannot read properties of undefined`。
2. form 需要 `express.urlencoded({ extended: true })`；`extended: true` 使用 `qs`，支持 `tags[]=a` 和嵌套 `page[index]=1`；`extended: false` 使用 `querystring`，不支持嵌套。
3. `express.json()` 默认 limit 是 100kb，超出返回 413。
4. 没有内置校验/分页/错误规范，完全取决于团队选型（joi/zod/express-validator + 自定义 `errorHandler`）。
5. 错误响应形状不统一，常见 `{ message }`、`{ error }`、`{ errors: [] }`。
6. CSRF 默认无；如果用 cookie session，需要额外中间件。

对前端的硬性要求：显式 Content-Type、按后端选型决定数组格式、错误形状按项目 profile 配置、注意 body 大小限制。

### 4.6 Go / Gin

关键行为：

1. `c.ShouldBindJSON(&req)` 只接受 JSON；`c.Bind(&req)` 会按 `Content-Type` 自动选择 JSON/form/query，绑定失败自动 400 并 abort。
2. query 数组：`c.QueryArray("tags")` 读取重复键；**`tags[]` 会被当成另一个键名**。
3. 嵌套对象不原生支持，通常拆成标量。
4. `validator/v10` 的错误是文本，默认响应多为 `{ "error": "Key: 'X' Error:Field validation for 'X' failed on the 'required' tag" }`，前端无法结构化展示，需要后端包装。
5. `time.Time` 默认按 RFC3339 解析，`2026-11-26` 这种纯日期可能失败。
6. `int64` 序列化为 JSON number，前端同样有精度风险。
7. 默认无分页/排序规范，需项目自定义。

对前端的硬性要求：JSON Content-Type、数组重复键、日期 RFC3339、错误文本化处理、分页/排序按项目约定。

### 4.7 跨栈"最小公倍数"约束

从上面五套栈可以提炼出前端必须遵守的 10 条硬约束：

1. **Content-Type 必须显式且正确**：JSON 用 `application/json;charset=utf-8`，form 用 `application/x-www-form-urlencoded`，multipart 交给浏览器生成 boundary。
2. **数组格式必须可配置**：默认重复键，按 profile 切换逗号/方括号/JSON。
3. **空值必须可省略**：`undefined/null` 默认不发；`''` 是否发送由 profile 决定。
4. **日期必须可格式化**：默认 ISO-8601，带时区；纯日期与日期时间分开。
5. **ID 必须字符串化**：避免 `Long`/`int64` 精度丢失。
6. **分页/排序必须由 profile 编译**：不能把 `pageIndex/pageSize/sortTag/sortDir` 写死进页面。
7. **错误必须归一**：HTTP 状态、业务码、字段错误数组统一为 `ApiError`。
8. **空响应必须容错**：`204`、`201 + Location`、`200 + 空 body` 都不能当成异常。
9. **未知字段不能假设被忽略**：前端不应发送后端未声明的字段；响应也不能假设字段一定存在。
10. **重定向/尾斜杠/大小限制**：POST 不能依赖 301/302；大 body 要提前分片或走专门通道。

---

## 五、通用请求封装方案

### 5.1 设计目标与原则

目标：

- 页面/composable 只表达**业务语义**，不关心后端方言；
- 换后端只改一个 `profile`，不改页面；
- 所有请求走同一传输层（包括上传/下载）；
- 失败模式可预期、可观测、可恢复；
- 契约可验证，类型可从 OpenAPI 生成。

原则：

1. **单一传输层**：只有 `core/transport.ts` 创建 axios 实例。
2. **规范化输入**：`ListQuery` + business payload，而非任意 `Record<string, unknown>` 直接拼 URL。
3. **声明式适配**：profile 描述差异，函数式覆盖兜底。
4. **失败即类型**：所有错误是 `ApiError`，调用方按 `kind` 分支。
5. **默认安全**：不发空值、不重试非幂等请求、不在日志打印敏感字段。
6. **渐进迁移**：旧 `http.ts` 可以变成新 core 的薄封装，页面零改动。

### 5.2 分层架构

```text
页面 / composable
   │  业务输入（搜索表单值、表单 payload）
   ▼
Endpoint Spec（zod 校验 + 方法/路径/bodyType/超时/幂等）
   ▼
Request Core
   ├─ Query Compiler ──── profile.query（分页/排序/多值/区间/关键字）
   ├─ Body Encoder ────── json / form / multipart / text / binary
   ├─ Header Builder ──── Accept / Content-Type / Authorization / traceparent
   ├─ Cancel & Retry ──── AbortController / 退避 / Retry-After
   ▼
axios transport（唯一实例）
   ▼
Response Normalizer ──── unwrap / paginate / businessError
   ▼
Error Normalizer ─────── ApiError + 提示策略 + 上报
   ▼
Typed Result<T> / PageResult<T>
```

### 5.3 目录结构（建议）

```text
src/api/
  core/
    types.ts        # ListQuery / PageResult / BackendProfile / ApiError
    query.ts        # 查询编译器 + 序列化器
    body.ts         # body 编码与 Content-Type
    errors.ts       # ApiError 与归一化
    transport.ts    # axios 实例与拦截器
    endpoint.ts     # defineEndpoint + 校验
    cancel.ts       # 取消键与竞态
    retry.ts        # 退避策略
  profiles/
    mock.ts
    spring.ts
    drf.ts
    fastapi.ts
    express.ts
    gin.ts
    index.ts        # 按环境变量选择
  model.ts          # 现有业务模块，改为调用 endpoint
  types.ts          # 现有共享类型
```

### 5.4 规范化数据模型

```ts
// src/api/core/types.ts
export type Scalar = string | number | boolean

export type Filter =
  | { field: string; op: 'eq'; value: Scalar }
  | { field: string; op: 'in'; value: Scalar[] }
  | { field: string; op: 'like'; value: string }
  | { field: string; op: 'between'; value: [Scalar, Scalar] }

export interface ListQuery {
  /** 页码从 1 开始，与 UI 语义一致；由 profile 决定是否减 1 */
  page?: { index: number; size: number }
  /** 多字段排序，按数组顺序 */
  sort?: Array<{ field: string; order: 'asc' | 'desc' }>
  /** 全文关键字，独立于字段过滤 */
  keyword?: string
  /** 字段级过滤，显式表达 eq/in/like/between */
  filters?: Filter[]
}

export interface PageResult<T> {
  rows: T[]
  total: number
}
```

关键变化：**把"查询条件"从无类型的 `Record<string, unknown>` 升级为带 `op` 的 `Filter[]`**。这样：

- `between` 明确表达区间，不再靠"同键两次"；
- `in` 明确表达多值，profile 可选择 repeat/comma/bracket；
- 后端白名单过滤仍然有效，但语义不再靠猜。

兼容旧页面的过渡方案：

```ts
// 旧表单值 + 字段元数据 → 规范化查询
export function toListQuery(
  form: Record<string, unknown>,
  meta: Record<string, { kind: string }>,
  page: { index: number; size: number },
): ListQuery {
  const filters: Filter[] = []
  for (const [field, raw] of Object.entries(form)) {
    if (raw === '' || raw == null) continue
    const kind = meta[field]?.kind
    if (Array.isArray(raw)) {
      if (kind === 'date' || kind === 'datetime' || kind === 'number' || kind === 'money') {
        if (raw.length === 2) filters.push({ field, op: 'between', value: raw as [Scalar, Scalar] })
      } else {
        filters.push({ field, op: 'in', value: raw as Scalar[] })
      }
    } else if (kind === 'text' || kind === 'longtext') {
      filters.push({ field, op: 'like', value: String(raw) })
    } else {
      filters.push({ field, op: 'eq', value: raw as Scalar })
    }
  }
  return { page, filters }
}
```

### 5.5 Query 编译与序列化

`BackendProfile` 定义格式，序列化器负责编码：

```ts
// src/api/core/types.ts
export type ArrayFormat = 'repeat' | 'bracket' | 'comma' | 'json'
export type NestedFormat = 'dot' | 'bracket' | 'json'
export type BoolFormat = 'true-false' | '1-0'

export interface QueryProfile {
  arrayFormat: ArrayFormat
  nestedFormat: NestedFormat
  boolFormat: BoolFormat
  dateFormat: string // dayjs pattern
  datetimeFormat: string
  omitNull: boolean // 默认 true
  omitEmptyString: boolean // 默认 true
  /** 把规范化查询编译成后端方言键值对；不传走 defaultCompile */
  compile?: (query: ListQuery) => Record<string, unknown>
}
```

```ts
// src/api/core/query.ts
import dayjs from 'dayjs'
import type { ListQuery, QueryProfile } from './types'

const enc = encodeURIComponent

function keyFor(path: string, nested: QueryProfile['nestedFormat']): string {
  if (nested === 'dot') return enc(path)
  const [head, ...rest] = path.split('.')
  return [enc(head), ...rest.map((s) => `[${enc(s)}]`)].join('')
}

function scalarToParam(value: unknown, p: QueryProfile): string {
  if (typeof value === 'boolean')
    return p.boolFormat === '1-0' ? (value ? '1' : '0') : String(value)
  if (value instanceof Date) return dayjs(value).format(p.datetimeFormat)
  return String(value)
}

/** 把扁平键值编译成最终 query string */
export function serializeQuery(params: Record<string, unknown>, p: QueryProfile): string {
  const pairs: string[] = []

  const emit = (path: string, value: unknown) => {
    if (value === undefined || value === null) {
      if (p.omitNull) return
      pairs.push(`${keyFor(path, p.nestedFormat)}=`)
      return
    }
    if (value === '' && p.omitEmptyString) return

    if (Array.isArray(value)) {
      const items = value.filter((v) => v !== undefined && v !== null)
      if (items.length === 0) return
      const key = keyFor(path, p.nestedFormat)
      if (p.arrayFormat === 'repeat') {
        for (const item of items) pairs.push(`${key}=${enc(scalarToParam(item, p))}`)
      } else if (p.arrayFormat === 'bracket') {
        for (const item of items) pairs.push(`${key}[]=${enc(scalarToParam(item, p))}`)
      } else if (p.arrayFormat === 'comma') {
        pairs.push(`${key}=${items.map((i) => enc(scalarToParam(i, p))).join(',')}`)
      } else {
        pairs.push(`${key}=${enc(JSON.stringify(items))}`)
      }
      return
    }

    if (typeof value === 'object' && !(value instanceof Date)) {
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        emit(path ? `${path}.${k}` : k, v)
      }
      return
    }

    pairs.push(`${keyFor(path, p.nestedFormat)}=${enc(scalarToParam(value, p))}`)
  }

  for (const [k, v] of Object.entries(params)) emit(k, v)
  return pairs.join('&')
}
```

说明：序列化器只负责"结构"，不负责"语义"。字符串日期（如表单产出的 `2026-11-26`）应在上游 `compile` 中按字段元数据格式化；`Date` 实例才会走 `datetimeFormat`。这样避免序列化器依赖字段 schema。

默认编译器（把 `ListQuery` 变成后端方言）：

```ts
// src/api/core/query.ts
export function defaultCompile(q: ListQuery): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (q.page) out.page = { index: q.page.index, size: q.page.size } // 由 profile 覆盖
  if (q.sort?.length === 1) out.sort = `${q.sort[0].field},${q.sort[0].order}`
  if (q.sort && q.sort.length > 1) out.sort = q.sort.map((s) => `${s.field},${s.order}`)
  if (q.keyword) out.keyword = q.keyword
  for (const f of q.filters ?? []) {
    if (f.op === 'eq') out[f.field] = f.value
    else if (f.op === 'in') out[f.field] = f.value
    else if (f.op === 'like') out[f.field] = f.value
    else out[f.field] = f.value
  }
  return out
}
```

profile 可以完全覆盖 `compile`，例如 Spring：

```ts
compile: (q) => {
  const out: Record<string, unknown> = {}
  if (q.page) {
    out.page = q.page.index - 1 // 0-based
    out.size = q.page.size
  }
  if (q.sort?.length) out.sort = q.sort.map((s) => `${s.field},${s.order}`)
  if (q.keyword) out.q = q.keyword
  for (const f of q.filters ?? []) {
    if (f.op === 'between') {
      out[`${f.field}From`] = f.value[0]
      out[`${f.field}To`] = f.value[1]
    } else {
      out[f.field] = f.value
    }
  }
  return out
}
```

### 5.6 请求体编码与 Content-Type

```ts
// src/api/core/body.ts
export type BodyType = 'json' | 'form' | 'multipart' | 'text' | 'binary'

export interface EncodedBody {
  data: unknown
  contentType?: string // multipart 必须为 undefined，交给浏览器生成 boundary
}

export function encodeBody(input: unknown, type: BodyType): EncodedBody {
  switch (type) {
    case 'json':
      return { data: input, contentType: 'application/json;charset=utf-8' }
    case 'form': {
      const sp = new URLSearchParams()
      for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
        if (v === undefined || v === null) continue
        if (Array.isArray(v)) v.forEach((x) => sp.append(k, String(x)))
        else sp.append(k, String(v))
      }
      return { data: sp, contentType: 'application/x-www-form-urlencoded;charset=utf-8' }
    }
    case 'multipart': {
      const fd = new FormData()
      for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
        if (v === undefined || v === null) continue
        if (v instanceof Blob || v instanceof File) fd.append(k, v)
        else if (Array.isArray(v)) v.forEach((x) => fd.append(k, String(x)))
        else fd.append(k, String(v))
      }
      return { data: fd }
    }
    case 'text':
      return { data: String(input), contentType: 'text/plain;charset=utf-8' }
    case 'binary':
      return { data: input }
  }
}
```

注意：

- `multipart` **不能手动设置 `Content-Type`**，否则 boundary 丢失，后端解析失败。
- `URLSearchParams` 作为 axios body 时，浏览器会设置正确的 form Content-Type；但显式设置同值更稳妥。
- JSON Patch / Merge Patch 可通过 profile 的 `contentType` 扩展为 `application/json-patch+json` / `application/merge-patch+json`。

### 5.7 传输层与响应适配

```ts
// src/api/core/types.ts
export interface ResponseProfile {
  /** 业务错误判定：返回 null 表示成功 */
  businessError?: (raw: unknown, status: number) => { code: unknown; message: string } | null
  /** 单对象解包 */
  unwrap?: (raw: unknown) => unknown
  /** 列表解包 */
  paginate?: (raw: unknown) => { rows: unknown[]; total: number }
}

export interface BackendProfile {
  name: string
  baseURL: string
  timeout: number
  query: QueryProfile
  body: { type: BodyType }
  response: ResponseProfile
  auth?: { scheme: 'bearer' | 'cookie' | 'none'; tokenKey?: string }
  headers?: Record<string, string>
}
```

```ts
// src/api/core/transport.ts
import axios, { type AxiosInstance } from 'axios'
import { serializeQuery } from './query'
import { encodeBody } from './body'
import { ApiError, normalizeError } from './errors'
import type { BackendProfile } from './types'

export function createTransport(profile: BackendProfile): AxiosInstance {
  const instance = axios.create({
    baseURL: profile.baseURL,
    timeout: profile.timeout,
    paramsSerializer: (params) => serializeQuery(params as Record<string, unknown>, profile.query),
    headers: { Accept: 'application/json', ...profile.headers },
  })

  instance.interceptors.request.use((config) => {
    const bodyType = (config as { bodyType?: BodyType }).bodyType ?? profile.body.type
    if (config.data !== undefined) {
      const encoded = encodeBody(config.data, bodyType)
      config.data = encoded.data
      if (encoded.contentType) config.headers.set('Content-Type', encoded.contentType)
    }
    const token = localStorage.getItem(profile.auth?.tokenKey ?? 'token')
    if (token && profile.auth?.scheme === 'bearer') {
      config.headers.set('Authorization', `Bearer ${token}`)
    }
    config.headers.set('X-Request-Id', crypto.randomUUID())
    return config
  })

  instance.interceptors.response.use(
    (res) => {
      const raw = res.data
      const biz = profile.response.businessError?.(raw, res.status)
      if (biz) throw new ApiError({ kind: 'business', status: res.status, ...biz })
      return res
    },
    (err) => Promise.reject(normalizeError(err, profile)),
  )

  return instance
}
```

### 5.8 统一错误模型

```ts
// src/api/core/errors.ts
export type ApiErrorKind =
  'network' | 'timeout' | 'canceled' | 'http' | 'business' | 'validation' | 'contract' | 'unknown'

export interface ApiErrorInfo {
  kind: ApiErrorKind
  message: string
  status?: number
  code?: unknown
  details?: unknown
  traceId?: string
  cause?: unknown
}

export class ApiError extends Error {
  readonly info: ApiErrorInfo
  constructor(info: ApiErrorInfo) {
    super(info.message)
    this.name = 'ApiError'
    this.info = info
  }
}

export function normalizeError(err: any, profile: BackendProfile): ApiError {
  if (err instanceof ApiError) return err
  if (err?.code === 'ERR_CANCELED') {
    return new ApiError({ kind: 'canceled', message: '请求已取消', cause: err })
  }
  if (!err?.response) {
    const timeout = err?.code === 'ECONNABORTED'
    return new ApiError({
      kind: timeout ? 'timeout' : 'network',
      message: timeout ? '请求超时' : '网络异常',
      cause: err,
    })
  }

  const { status, data } = err.response
  const traceId = err.response.headers?.['x-request-id']

  if (status === 422 && Array.isArray(data?.detail)) {
    return new ApiError({
      kind: 'validation',
      status,
      code: 422,
      details: data.detail,
      message: data.detail.map((d: any) => d.msg).join('; '),
      traceId,
      cause: err,
    })
  }
  if (status === 400 && data && typeof data === 'object' && !data.message && !data.detail) {
    return new ApiError({
      kind: 'validation',
      status,
      code: 400,
      details: data,
      message: Object.entries(data)
        .map(([k, v]) => `${k}: ${String(v)}`)
        .join('; '),
      traceId,
      cause: err,
    })
  }
  return new ApiError({
    kind: 'http',
    status,
    code: data?.code,
    message: data?.message ?? data?.detail ?? `HTTP ${status}`,
    details: data,
    traceId,
    cause: err,
  })
}
```

提示策略（与业务解耦）：

| 错误类型            | 默认行为                       | 可覆盖 |
| ------------------- | ------------------------------ | ------ |
| `canceled`          | 不提示                         | 否     |
| `network`/`timeout` | 提示一次，可重试               | 是     |
| `http 401`          | 触发刷新队列，失败跳登录       | 是     |
| `http 403`          | 提示无权限                     | 是     |
| `http 404`          | 提示资源不存在                 | 是     |
| `http 409`          | 提示数据冲突，建议刷新         | 是     |
| `http 429`          | 读 `Retry-After`，提示稍后重试 | 是     |
| `http 5xx`          | 通用提示 + 上报                | 是     |
| `business`          | 展示后端 message               | 是     |
| `validation`        | 字段级展示，汇总 toast         | 是     |

去重：同一 message 在 1.5s 内只提示一次；`silent: true` 的请求不提示。

### 5.9 校验中间件

推荐引入 `zod`（或 `valibot`），在 endpoint 层声明请求/响应 schema：

```ts
// src/api/core/endpoint.ts
import type { ZodType } from 'zod'

export interface EndpointSpec<TReq, TRes> {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  path: string | ((input: TReq) => string)
  bodyType?: BodyType
  query?: (input: TReq) => ListQuery
  requestSchema?: ZodType<TReq>
  responseSchema?: ZodType<TRes>
  /** 仅幂等请求可重试 */
  idempotent?: boolean
  timeout?: number
  silent?: boolean
}
```

规则：

- **开发环境**：请求前校验必开，响应后校验必开，失败抛 `contract` 错误。
- **生产环境**：请求前校验保留（防止脏数据出站）；响应校验按采样开启（如 1%），避免性能开销。
- **未知字段**：请求 schema 用 `.strict()` 会在前端多传字段时报错，适合契约严格的项目；否则用默认 strip。
- **错误映射**：zod 的 `issues` 转成 `ApiError.details`，与后端 422 的 `detail[]` 同构。

```ts
function assertRequest<T>(schema: ZodType<T> | undefined, input: T): T {
  if (!schema) return input
  const parsed = schema.safeParse(input)
  if (!parsed.success) {
    throw new ApiError({
      kind: 'contract',
      message: '请求参数不符合契约',
      details: parsed.error.issues,
    })
  }
  return parsed.data
}
```

### 5.10 数据转换中间件

转换是双向的，建议按 profile 声明：

| 转换 | 出站（请求）                                 | 入站（响应）                          |
| ---- | -------------------------------------------- | ------------------------------------- |
| 命名 | camelCase → snake_case（Python/Go 项目）     | snake_case → camelCase                |
| 日期 | Date/dayjs → ISO-8601 或指定格式             | 字符串 → dayjs 对象（可选保留字符串） |
| ID   | number → string（大整数保护）                | string → 保留 string，展示层再格式化  |
| 金额 | 元 → 分（若后端存整数）                      | 分 → 元                               |
| 布尔 | `true/false` 或 `1/0`                        | 统一为 boolean                        |
| 空值 | 按字段 kind 归一（`''`/`[]`/`false`/`null`） | 缺失字段补默认值                      |
| 枚举 | 前端枚举 → 后端 code                         | 后端 code → 前端枚举                  |

实现方式：

```ts
// src/api/core/transform.ts
export type Direction = 'out' | 'in'

export function transformKeys<T>(value: T, direction: Direction, style: 'camel' | 'snake'): T {
  if (Array.isArray(value)) return value.map((v) => transformKeys(v, direction, style)) as T
  if (value && typeof value === 'object' && !(value instanceof Date) && !(value instanceof File)) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const key =
        style === 'camel'
          ? direction === 'in'
            ? toCamel(k)
            : toSnake(k)
          : direction === 'in'
            ? toSnake(k)
            : toCamel(k)
      out[key] = transformKeys(v, direction, style)
    }
    return out as T
  }
  return value
}
```

注意：命名转换会破坏与后端字段完全一致的映射（例如 `user_id` vs `userId`），必须在 profile 层显式开启，不能默认全量转换。更稳的做法是**只做 ID/日期/金额等语义转换，不做全量命名转换**，让 TypeScript 类型直接对齐后端。

### 5.11 取消、竞态与重试

取消：

```ts
// src/api/core/cancel.ts
const controllers = new Map<string, AbortController>()

export function signalFor(key: string): AbortSignal {
  controllers.get(key)?.abort()
  const c = new AbortController()
  controllers.set(key, c)
  return c.signal
}

export function release(key: string): void {
  controllers.delete(key)
}
```

表格集成：

```ts
// useCrudTable.run 的关键改动
let runSeq = 0
async function run(): Promise<void> {
  const seq = ++runSeq
  loading.value = true
  try {
    const res = await request(buildParams(), signalFor('table:' + tableKey))
    if (seq !== runSeq) return // latest-wins，旧响应直接丢弃
    const list = parseResponseImpl(res)
    dataSource.value = list.data
    total.value = list.limit
  } catch (err) {
    if (err instanceof ApiError && err.info.kind === 'canceled') return
    throw err
  } finally {
    if (seq === runSeq) loading.value = false
  }
}
```

重试：

- 只重试幂等请求（GET/HEAD/OPTIONS），或显式声明 `idempotent: true` 且带 `Idempotency-Key` 的写请求；
- 重试条件：网络错误、超时、502/503/504、429；
- 策略：指数退避 + 抖动，最多 2 次；
- 429 优先读 `Retry-After`；
- 取消信号触发时立即停止重试。

```ts
// src/api/core/retry.ts
export interface RetryPolicy {
  max: number
  baseMs: number
  retryOn: (err: ApiError) => boolean
}

export const defaultRetry: RetryPolicy = {
  max: 2,
  baseMs: 300,
  retryOn: (e) =>
    e.info.kind === 'network' ||
    e.info.kind === 'timeout' ||
    e.info.status === 429 ||
    (e.info.status ?? 0) >= 502,
}
```

### 5.12 上传/下载通道

上传必须回到统一传输层：

```ts
// 表单上传：替换 FormUpload 的 action 直传
const fd = new FormData()
fd.append('file', file)
const { url } = await request({
  method: 'POST',
  path: '/files',
  bodyType: 'multipart',
  data: fd,
  timeout: 60_000,
  onUploadProgress: (e) => {
    /* 进度 */
  },
})
```

同时补上：

- 大小限制（前端 + 后端双重）；
- MIME/扩展名白名单，禁止 SVG 同源直出；
- 上传值只存服务端返回的 URL，禁止把 antd `thumbUrl`（data URL）写回业务字段（既有 CQ-03）；
- 上传失败走统一 `ApiError`，不再依赖 antd 自己的错误提示。

下载：

```ts
const res = await request({
  method: 'GET',
  path: '/exports/orders',
  responseType: 'blob',
})
// filename 从 content-disposition 解析，兼容 RFC 5987: filename*=UTF-8''...
```

### 5.13 mock 与真实后端切换

用环境变量选择 profile，而不是改代码：

```ts
// src/api/profiles/index.ts
import { mockProfile } from './mock'
import { springProfile } from './spring'
import type { BackendProfile } from '../core/types'

const registry: Record<string, BackendProfile> = {
  mock: mockProfile,
  spring: springProfile,
  drf: drfProfile,
  fastapi: fastapiProfile,
  gin: ginProfile,
}

export const activeProfile =
  registry[import.meta.env.VITE_API_PROFILE ?? (import.meta.env.DEV ? 'mock' : 'spring')]
```

```ts
// vite.config.ts
server: {
  proxy: {
    '/api': {
      target: process.env.VITE_API_TARGET ?? 'http://localhost:8080',
      changeOrigin: true,
      // 真实后端若没有 /api 前缀则重写；有则删掉 rewrite
      rewrite: (p) => p.replace(/^\/api/, ''),
    },
  },
},
```

mock 插件只在显式开启时挂载：

```ts
plugins: [...(process.env.VITE_USE_MOCK === 'true' ? [mockServerPlugin()] : [])]
```

### 5.14 与页面层的接线

迁移后：

- `src/api/model.ts` 的 `createModelApi` 内部改为 `endpoint` 调用，签名不变；
- `useCrudTable` 的 `buildParams` 保留，但默认实现改为 `toListQuery`，并允许 `parseResponse` 继续覆盖；
- `useModelCrud.buildParams` 删除平铺特殊逻辑，统一走规范化查询；
- `FormUpload` 改为 `customRequest` + 统一传输层。

这样页面和组件 API 不变，迁移风险最低。

---

## 六、多后端适配层设计

### 6.1 BackendProfile 配置项

| 配置                     | 说明           | 示例                                                  |
| ------------------------ | -------------- | ----------------------------------------------------- |
| `baseURL`                | API 前缀       | `/api`、`/v1`                                         |
| `timeout`                | 默认超时       | 15s，上传单独 60s                                     |
| `query.arrayFormat`      | 数组格式       | `repeat` / `comma` / `bracket` / `json`               |
| `query.nestedFormat`     | 嵌套格式       | `dot` / `bracket` / `json`                            |
| `query.boolFormat`       | 布尔格式       | `true-false` / `1-0`                                  |
| `query.dateFormat`       | 日期格式       | `YYYY-MM-DD`                                          |
| `query.datetimeFormat`   | 日期时间格式   | `YYYY-MM-DDTHH:mm:ssZ`                                |
| `query.omitNull`         | 是否省略 null  | 默认 true                                             |
| `query.omitEmptyString`  | 是否省略空串   | 默认 true                                             |
| `query.compile`          | 自定义方言编译 | Spring/DRF 各自实现                                   |
| `body.type`              | 默认 body 类型 | `json`                                                |
| `response.businessError` | 业务错误判定   | mock: `code !== 0`                                    |
| `response.unwrap`        | 单对象解包     | mock: `raw.data`；Spring: `raw`                       |
| `response.paginate`      | 列表解包       | Spring: `content/totalElements`；DRF: `results/count` |
| `auth.scheme`            | 鉴权方式       | `bearer` / `cookie` / `none`                          |
| `headers`                | 额外头         | 租户、版本、locale                                    |

### 6.2 内置 Profile 示例

mock（现网兼容）：

```ts
export const mockProfile: BackendProfile = {
  name: 'mock',
  baseURL: '/api',
  timeout: 10_000,
  query: {
    arrayFormat: 'repeat',
    nestedFormat: 'dot',
    boolFormat: 'true-false',
    dateFormat: 'YYYY-MM-DD',
    datetimeFormat: 'YYYY-MM-DD HH:mm:ss',
    omitNull: true,
    omitEmptyString: true,
  },
  body: { type: 'json' },
  response: {
    businessError: (raw) =>
      raw && typeof raw === 'object' && typeof raw.code === 'number' && raw.code !== 0
        ? { code: raw.code, message: raw.message ?? '业务失败' }
        : null,
    unwrap: (raw) => (raw as { data?: unknown }).data,
    paginate: (raw) => {
      const r = raw as { rows?: unknown[]; total?: number }
      return { rows: r.rows ?? [], total: r.total ?? 0 }
    },
  },
  auth: { scheme: 'bearer', tokenKey: 'token' },
}
```

Spring：

```ts
export const springProfile: BackendProfile = {
  name: 'spring',
  baseURL: '/api',
  timeout: 15_000,
  query: {
    arrayFormat: 'repeat',
    nestedFormat: 'dot',
    boolFormat: 'true-false',
    dateFormat: 'YYYY-MM-DD',
    datetimeFormat: 'YYYY-MM-DDTHH:mm:ssZ',
    omitNull: true,
    omitEmptyString: true,
    compile: (q) => {
      const out: Record<string, unknown> = {}
      if (q.page) {
        out.page = q.page.index - 1
        out.size = q.page.size
      }
      if (q.sort?.length) out.sort = q.sort.map((s) => `${s.field},${s.order}`)
      if (q.keyword) out.q = q.keyword
      for (const f of q.filters ?? []) {
        if (f.op === 'between') {
          out[`${f.field}From`] = f.value[0]
          out[`${f.field}To`] = f.value[1]
        } else {
          out[f.field] = f.value
        }
      }
      return out
    },
  },
  body: { type: 'json' },
  response: {
    paginate: (raw) => {
      const p = raw as { content?: unknown[]; totalElements?: number }
      return { rows: p.content ?? [], total: p.totalElements ?? 0 }
    },
  },
  auth: { scheme: 'bearer', tokenKey: 'token' },
}
```

DRF：

```ts
export const drfProfile: BackendProfile = {
  name: 'drf',
  baseURL: '/api',
  timeout: 15_000,
  query: {
    arrayFormat: 'repeat',
    nestedFormat: 'dot',
    boolFormat: 'true-false',
    dateFormat: 'YYYY-MM-DD',
    datetimeFormat: 'YYYY-MM-DDTHH:mm:ssZ',
    omitNull: true,
    omitEmptyString: true,
    compile: (q) => {
      const out: Record<string, unknown> = {}
      if (q.page) {
        out.page = q.page.index
        out.page_size = q.page.size
      }
      if (q.sort?.length)
        out.ordering = q.sort.map((s) => (s.order === 'desc' ? `-${s.field}` : s.field))
      if (q.keyword) out.search = q.keyword
      for (const f of q.filters ?? []) {
        if (f.op === 'in') out[`${f.field}__in`] = f.value
        else if (f.op === 'between') {
          out[`${f.field}__gte`] = f.value[0]
          out[`${f.field}__lte`] = f.value[1]
        } else out[f.field] = f.value
      }
      return out
    },
  },
  body: { type: 'json' },
  response: {
    paginate: (raw) => {
      const r = raw as { results?: unknown[]; count?: number }
      return { rows: r.results ?? [], total: r.count ?? 0 }
    },
  },
  auth: { scheme: 'bearer', tokenKey: 'token' },
}
```

FastAPI / Express / Gin 同理，主要差异在 `compile` 与 `response.paginate`，不赘述重复代码。

### 6.3 查询参数映射规则

| 前端规范语义    | Spring                           | DRF                                           | FastAPI                                     | Express                 | Gin                     |
| --------------- | -------------------------------- | --------------------------------------------- | ------------------------------------------- | ----------------------- | ----------------------- |
| 页码（UI 从 1） | `page=index-1&size=n`            | `page=index&page_size=n`                      | `offset=(index-1)*n&limit=n` 或 `page&size` | `page=index&pageSize=n` | `page=index&pageSize=n` |
| 排序            | `sort=field,desc`                | `ordering=-field`                             | `sort=field&order=desc`（约定）             | `sort=field&order=desc` | 同左                    |
| 多值            | `tags=a&tags=b`                  | `tags__in=a,b` 或重复键                       | `tags=a&tags=b`                             | `tags=a&tags=b`         | `tags=a&tags=b`         |
| 区间            | `fieldFrom/fieldTo`（约定）      | `field__gte/__lte`                            | `field_gte/field_lte`（约定）               | `fieldStart/fieldEnd`   | 同左                    |
| 模糊            | `q` 或 `keyword`                 | `search`                                      | `q`（约定）                                 | `keyword`               | `keyword`               |
| 布尔            | `true/false`                     | `true/false`                                  | `true/false`                                | `true/false`            | `true/false`            |
| 日期            | ISO-8601 / `yyyy-MM-dd HH:mm:ss` | ISO-8601                                      | ISO-8601                                    | ISO-8601                | RFC3339                 |
| 批量删除        | `DELETE ?ids=1,2`（Spring 可拆） | `DELETE ?ids=1&ids=2` 或 `POST /batch-delete` | `POST /batch-delete {ids}`                  | `DELETE {ids}`          | `DELETE {ids}`          |
| ID              | 字符串                           | 字符串                                        | 字符串                                      | 字符串                  | 字符串                  |

### 6.4 响应映射规则

| 形状                                | 解包方式                                          | 备注              |
| ----------------------------------- | ------------------------------------------------- | ----------------- |
| `{ code, data }`                    | `unwrap = raw.data`，`businessError = code !== 0` | mock / 阿里系常见 |
| `{ code, rows, total }`             | `paginate = rows/total`                           | mock 列表         |
| Spring `Page<T>`                    | `paginate = content/totalElements`                | `page` 0-based    |
| DRF `{count,next,previous,results}` | `paginate = results/count`                        | `next` 可用于游标 |
| `{items,total}`                     | 配置 `rowsField/totalField`                       | 常见自定义        |
| 裸数组                              | `rows = raw`，`total = raw.length`                | FastAPI 常见      |
| `204 No Content`                    | 返回 `undefined`，不抛错                          | 删除/更新常见     |
| `201 + Location`                    | 返回 `undefined`，从 header 取 id                 | 创建常见          |
| RFC 7807                            | `message = detail/title`，`details = raw`         | 标准错误体        |

### 6.5 边界情况清单

| 编号 | 场景                 | 风险                           | 处理                                       |
| ---- | -------------------- | ------------------------------ | ------------------------------------------ |
| E-01 | 数组空值 `[]`        | 后端收到 `tags=` 当成空串过滤  | 默认不发送空数组                           |
| E-02 | 字符串空值 `''`      | 被当成有效过滤/入库            | 按字段 kind 决定省略或显式空               |
| E-03 | `null`               | 部分框架当字符串 `"null"`      | 默认省略；需要显式清空时用字段级规则       |
| E-04 | `0` / `false`        | 被 `if (v)` 误判为空           | 空值判断必须与"假值"分离                   |
| E-05 | 特殊字符 `+ % & # =` | 解码错乱                       | 统一 `encodeURIComponent`                  |
| E-06 | 中文查询             | 后端乱码                       | 显式 UTF-8；避免二次解码                   |
| E-07 | 方括号键             | 网关/WAF 拒绝                  | 默认重复键；bracket 仅在后端明确支持时启用 |
| E-08 | URL 过长             | 414/网关拒绝                   | 批量 id/长条件改 POST 查询                 |
| E-09 | 重复键               | 后端只取第一个                 | profile 明确格式；测试覆盖                 |
| E-10 | 尾斜杠重定向         | POST body 丢失                 | 统一路径规范；避免 301/302                 |
| E-11 | `204` 空响应         | JSON 解析报错                  | 传输层识别空 body                          |
| E-12 | `201 + Location`     | 前端拿不到 id                  | 从 Location/响应头取                       |
| E-13 | 大整数 ID            | 精度丢失                       | ID 全链路字符串                            |
| E-14 | 时区                 | 日期偏移一天                   | 统一 UTC 或显式时区                        |
| E-15 | 金额浮点             | 0.1+0.2 误差                   | 后端整数分/字符串 decimal                  |
| E-16 | 上传大文件           | 内存/超时                      | 分片/流式/独立超时                         |
| E-17 | multipart boundary   | 手动 Content-Type 导致解析失败 | 交给浏览器                                 |
| E-18 | SVG 上传             | 存储型 XSS                     | 白名单 + 独立域名 + `Content-Disposition`  |
| E-19 | 401 并发             | 多次刷新 token                 | 刷新队列 + 单飞                            |
| E-20 | 429                  | 无退避放大故障                 | 读 `Retry-After`                           |
| E-21 | 5xx                  | 用户重复提交                   | 禁用按钮 + 幂等键                          |
| E-22 | 请求取消             | 误报错误                       | `canceled` 不提示                          |
| E-23 | 并发覆盖             | 旧响应覆盖新结果               | 请求序号 + AbortController                 |
| E-24 | CSRF                 | 403                            | Session 模式读取 csrf token                |
| E-25 | CORS 预检            | 自定义头被拒                   | 后端允许 `Authorization`/`X-Request-Id`    |
| E-26 | 反向代理重写         | `/api` 前缀丢失/重复           | proxy rewrite 与 baseURL 只改一处          |
| E-27 | 字段改名             | 前端静默 undefined             | 响应 schema 校验（开发/采样）              |
| E-28 | 部分失败             | 批量操作半成功                 | 返回逐项结果，前端明确提示                 |

### 6.6 联调测试验证标准

#### 6.6.1 测试分层

| 层         | 工具                  | 验证内容                                                                         |
| ---------- | --------------------- | -------------------------------------------------------------------------------- |
| 序列化单测 | Vitest                | 每个 profile × 每种值类型（标量/数组/区间/空/布尔/日期/中文/特殊字符）的输出快照 |
| 契约测试   | OpenAPI + Prism / MSW | 请求/响应是否符合后端 schema；错误码是否覆盖                                     |
| 组件集成   | Vitest + MSW          | 列表查询、分页、排序、增删改、错误提示、401 刷新                                 |
| E2E        | Playwright            | 拦截网络断言 URL/body/headers；验证 UI 最终状态                                  |
| 真实联调   | 各后端测试环境        | 冒烟用例矩阵 + 日志/traceId 对齐                                                 |

#### 6.6.2 必测用例矩阵

| 编号 | 场景        | 期望请求                                                | 期望结果                   |
| ---- | ----------- | ------------------------------------------------------- | -------------------------- |
| T-01 | 多选标签    | `tags=a&tags=b`（repeat profile）                       | 列表 total 与手工查询一致  |
| T-02 | 日期区间    | `birthDateFrom=...&birthDateTo=...` 或 `__gte/__lte`    | 结果只含区间内             |
| T-03 | 分页第 2 页 | Spring `page=1`；DRF `page=2`                           | 返回第 2 页数据            |
| T-04 | 排序        | Spring `sort=createdAt,desc`；DRF `ordering=-createdAt` | 跨页顺序正确               |
| T-05 | 空条件      | 不发送空字段                                            | 返回全量/默认分页          |
| T-06 | 特殊字符    | `name=%E5%BC%A0%20%E4%B8%89`                            | 后端正确解码               |
| T-07 | 新增        | `POST` + JSON，Content-Type 正确                        | 201/200 + 新行 id          |
| T-08 | 编辑清空    | PUT/PATCH body 含 `''`/`null`/`[]`                      | 回读为空                   |
| T-09 | 删除        | `DELETE /:id`                                           | 204/200，列表刷新          |
| T-10 | 批量删除    | profile 对应格式                                        | 返回实际删除数             |
| T-11 | 校验失败    | 后端 400/422                                            | 字段级提示，表单不关闭     |
| T-12 | 401         | 过期 token                                              | 只刷新一次，队列请求重放   |
| T-13 | 网络超时    | 无响应                                                  | 提示超时，不重试非幂等请求 |
| T-14 | 快速翻页    | 连续 5 次                                               | 最终数据对应最后页码       |
| T-15 | 上传        | multipart，无手动 boundary                              | 返回 URL，字段只存 URL     |
| T-16 | 下载        | `responseType: blob`                                    | 文件名/内容正确            |
| T-17 | 204         | 无 body                                                 | 不报错，状态正确           |
| T-18 | 大整数 id   | `"9007199254740993"`                                    | 前后端 id 一致             |
| T-19 | 时区        | `2026-11-26T00:00:00+08:00`                             | 日期不偏移                 |
| T-20 | 429         | `Retry-After: 2`                                        | 按提示退避                 |

#### 6.6.3 验收口径

- 所有 P0 用例在 mock 与至少一个真实后端环境通过；
- 网络面板中不存在 `tags[]=`、空值字段、错误 Content-Type；
- 不存在未处理的 Promise rejection；
- 同一错误 1.5s 内只出现一次提示；
- 取消请求不产生错误提示；
- 换后端只改 profile 文件，页面与组件零改动；
- `type-check`、`lint`、单测、契约测试全部通过后才允许合并。

---

## 七、实施路线

### 7.1 阶段计划

| 阶段               | 目标                               | 交付物                                                                              | 验收标准                                              | 风险与回滚                         |
| ------------------ | ---------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------- |
| Phase 0 止血       | 关闭已知 P0，建立统一错误模型      | `paramsSerializer` 改为 profile 驱动；`ApiError`；响应解包骨架；FormUpload 走传输层 | CQ-01/02/03/09 对应用例通过                           | 改动集中在 `http.ts`，可单文件回滚 |
| Phase 1 传输层内核 | 建立唯一 axios 实例与 profile 机制 | `core/types.ts`、`query.ts`、`body.ts`、`errors.ts`、`transport.ts`；`mock` profile | 新 core 单测覆盖序列化矩阵；旧页面零改动跑通          | 新旧实例并存，按环境变量切换       |
| Phase 2 适配层     | 支持多后端                         | `spring/drf/fastapi/express/gin` profile；分页/排序/区间映射；响应解包              | 每个 profile 的契约测试通过；至少一个真实后端联调通过 | profile 独立文件，可逐个启用       |
| Phase 3 契约与校验 | 类型与运行时双重保障               | OpenAPI 类型生成；zod 请求/响应 schema；错误字段级展示                              | 前后端字段漂移能被 CI 发现                            | 响应校验可采样，避免性能问题       |
| Phase 4 观测与治理 | 生产可运维                         | traceId、耗时/成功率上报、重试/刷新队列、上传安全、mock 开关                        | 线上错误可关联后端日志；401 自动恢复                  | 上报异步、可降级                   |

不建议跳过 Phase 0 直接做 Phase 2：当前错误处理与响应解包是耦合的，先抽出 `ApiError` 与解包接口，后续 profile 才能干净接入。

### 7.2 迁移与回滚

1. **并存期**：新 `core` 上线后，旧 `http.ts` 改为 `export * from './core/legacy'`，内部使用 `mock` profile，页面不用改。
2. **影子校验（仅读接口）**：开发环境同时用新旧路径请求，比较结果差异，只记录不阻断。
3. **逐页切换**：优先切换读接口，再切换写接口；每次只切一个模块。
4. **回滚开关**：`VITE_API_PROFILE=legacy` 可瞬时回到旧实例。
5. **删除旧路径**：所有页面迁移完成且稳定后，删除旧函数与嵌套 `page` 默认值，避免长期双轨。

### 7.3 明确不做的事

- 不引入 GraphQL/gRPC 替代 REST；当前问题在适配层，不在协议本身。
- 不重写页面与组件结构；本次只动传输层与适配层。
- 不把"mock 同时兼容 `tags[]` 和 `tags`"作为最终方案；那只会让前端继续猜。
- 不在前端做后端业务规则校验；前端只做格式/必填/长度等即时校验，最终以后端为准。
- 不默认全量驼峰/下划线转换；命名映射必须显式开启，避免隐式破坏字段。

---

## 八、结论与建议

### 8.1 最终建议

1. **保留 axios**：项目已依赖，拦截器生态成熟，没必要引入第二套 HTTP 客户端。
2. **新增 `core + profiles` 两层**：core 负责传输/序列化/错误/校验，profiles 负责后端方言。
3. **规范化查询模型**：用 `ListQuery + Filter(op)` 取代裸 `Record<string, unknown>`，这是解决"GET 拼接不可表达语义"的根本手段。
4. **统一 `ApiError`**：所有失败按 `kind` 分支，提示策略集中，页面不再各自 catch。
5. **统一上传/下载**：`FormUpload` 改为 `customRequest`，消除旁路。
6. **契约优先**：有 OpenAPI 就生成类型 + Prism 契约测试；没有就先用 zod 手写关键接口 schema。
7. **ID 字符串化**：在接入真实后端前完成，避免雪花 ID 事故。
8. **mock 只作为 profile 之一**：不再让 mock 的宽松行为定义前端契约。

### 8.2 需要拍板的三个决策

| 决策                 | 选项                                   | 建议                                                 |
| -------------------- | -------------------------------------- | ---------------------------------------------------- |
| 是否引入 zod/valibot | 引入 / 手写轻量校验                    | 引入 zod，运行时校验与类型同源；包体积可接受         |
| 首批真实后端栈       | Spring / DRF / FastAPI / Express / Gin | 以实际联调后端为准，先落地一个 profile，其余按表配置 |
| ID 是否统一为 string | 是 / 否                                | 是；在 API 边界转换，UI 层按需展示                   |

### 8.3 成功判定

- 页面代码中不再出现 `pageIndex/pageSize/sortTag/sortDir` 等后端方言；
- 换后端只新增一个 profile 文件，页面 diff 为 0；
- 多选、区间、排序、分页在至少两个不同技术栈后端行为一致；
- 所有错误都有 `kind/status/code/traceId`，可在 5 分钟内定位到请求；
- `tags[]` 类静默失效不再可能发生（序列化单测 + 契约测试双重拦截）。

---

## 附录 A：建议新增/修改文件清单

| 文件                                            | 动作 | 说明                                               |
| ----------------------------------------------- | ---- | -------------------------------------------------- |
| `src/api/core/types.ts`                         | 新增 | `ListQuery/Filter/BackendProfile/ApiError` 等      |
| `src/api/core/query.ts`                         | 新增 | 查询编译与序列化                                   |
| `src/api/core/body.ts`                          | 新增 | JSON/form/multipart 编码                           |
| `src/api/core/errors.ts`                        | 新增 | 错误归一化与提示策略                               |
| `src/api/core/transport.ts`                     | 新增 | 唯一 axios 实例                                    |
| `src/api/core/endpoint.ts`                      | 新增 | endpoint 声明 + zod 校验                           |
| `src/api/core/cancel.ts`                        | 新增 | 取消键与竞态                                       |
| `src/api/core/retry.ts`                         | 新增 | 退避与重试                                         |
| `src/api/profiles/*.ts`                         | 新增 | 各后端方言                                         |
| `src/api/http.ts`                               | 修改 | 改为 core 的兼容薄封装                             |
| `src/api/model.ts`                              | 修改 | 改为 endpoint 调用，签名不变                       |
| `src/composables/useCrudTable.ts`               | 修改 | 接入取消/序号；默认 `buildParams` 改用规范查询     |
| `src/components/model-crud/useModelCrud.ts`     | 修改 | 删除平铺特殊逻辑，统一规范查询                     |
| `src/components/pro-controls/FormUpload.vue`    | 修改 | `customRequest` 走统一传输层，禁止 `thumbUrl` 回写 |
| `vite.config.ts`                                | 修改 | API proxy + mock 开关 + 环境变量                   |
| `docs/api-integration-assessment-2026-11-26.md` | 新增 | 本报告                                             |

## 附录 B：Profile 对照速查

| 能力     | mock                 | Spring                   | DRF               | FastAPI        | Express         | Gin             |
| -------- | -------------------- | ------------------------ | ----------------- | -------------- | --------------- | --------------- |
| 分页     | `pageIndex/pageSize` | `page(0)/size`           | `page/page_size`  | `skip/limit`   | `page/pageSize` | `page/pageSize` |
| 排序     | `sortTag/sortDir`    | `sort=field,desc`        | `ordering=-field` | `sort/order`   | `sort/order`    | `sort/order`    |
| 多值     | repeat               | repeat                   | `__in`            | repeat         | repeat          | repeat          |
| 区间     | repeat 两次          | `From/To`                | `__gte/__lte`     | `_gte/_lte`    | `Start/End`     | `Start/End`     |
| 列表响应 | `rows/total`         | `content/totalElements`  | `results/count`   | 裸数组/`items` | 自定义          | 自定义          |
| 单对象   | `data`               | 裸对象                   | 裸对象            | 裸对象         | 自定义          | 自定义          |
| 字段错误 | `message`            | `@ControllerAdvice` 定制 | `{field:[msg]}`   | `detail[]`     | 自定义          | 文本            |
| 日期     | `YYYY-MM-DD`         | ISO-8601                 | ISO-8601          | ISO-8601       | ISO-8601        | RFC3339         |
| 大整数   | 低风险（自造）       | 高风险                   | 高风险            | 高风险         | 中风险          | 高风险          |
