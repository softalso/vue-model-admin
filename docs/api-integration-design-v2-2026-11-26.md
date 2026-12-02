# 前端与真实后端服务对接：评估与收敛版设计（v2）

- 报告日期：2026-11-26
- 版本：v2（收敛版）
- 前版：`docs/api-integration-assessment-2026-11-26.md`（保留不动，作为完整评估记录）
- 评估对象：`src/api/http.ts`、`src/api/model.ts`、`src/composables/useCrudTable.ts`、`src/components/pro-crud/ProCrudPage.vue`、`src/components/model-crud/useModelCrud.ts`、`src/components/pro-controls/FormUpload.vue`、`mock/routes.ts`、`vite.config.ts`
- 变更声明：本文只做评估与设计，不修改任何业务代码

> ⚠️ 文档状态（2026-12-02）：本文是 2026-11-26 的评估 / 设计基线。传输层收敛已落地（commit `2eea1f4` 及后续迭代），当前实现与未完成项以 [api-integration-review-2026-11-27.md](./api-integration-review-2026-11-27.md) 为准；下文“现状”章节描述改造前状态，仅作历史对照。

---

## 零、本文相对旧文档的收敛点

旧文档的评估结论保留，设计方案按讨论结果收敛：

| 主题       | 旧文档                                              | 本文                                                       |
| ---------- | --------------------------------------------------- | ---------------------------------------------------------- |
| 分层边界   | 传输层统一承担序列化、解包、错误提示                | 明确拆成"提交时语义整理 / 请求时协议编译 / 传输层编码"三层 |
| POST 链路  | 只在 body 编码一节提到                              | 补齐 `normalizePayload`，与 `normalizeSearch` 对等         |
| 多后端适配 | 5 个 profile 文件（spring/drf/fastapi/express/gin） | 收为 1 份 config + 1 个 preset 示例 + 2 个函数逃生口       |
| 实例划分   | 未明确                                              | 基座工厂 + 场景 helper；不按业务场景新建 axios 实例        |
| 特殊请求   | 散落在边界情况                                      | 独立"逃生口"清单，明确 core 不限制特殊请求                 |
| 测试与路线 | 完整保留                                            | 保留，交付物按收敛版调整                                   |

一句话结论：

> 前端只产出**规范化查询**和**规范化载荷**；请求层把规范模型**编译成目标后端方言**；传输层只负责**编码与可靠性**。后端差异用一份配置描述，特殊接口用单请求覆盖，不用为每个框架建一套适配器。

---

## 一、结论摘要

先纠正一个前提：**当前项目并不是"只有 GET 参数拼接"**。写操作（POST/PUT/DELETE）已经通过 axios 发送 JSON body，响应也有统一响应壳和拦截器。真正的问题是：

> 这套实现是**与自带 mock 一一对齐的私有演示契约**，不是**可与任意真实后端对接的传输层**。

GET 数组序列化（`tags[]=x` vs `tags=x`）只是最容易被发现的症状，不是问题全貌。

核心结论：

| #   | 结论                                                | 代码证据                                                                                                                                   | 影响                                                    |
| --- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| 1   | 传输层没有协议适配概念，序列化策略依赖 axios 默认值 | `src/api/http.ts:39-42` 只配置 `baseURL`/`timeout`                                                                                         | 数组、嵌套、布尔、日期、空值全部"未定义"                |
| 2   | 同一仓库存在两套分页入参契约                        | `useCrudTable.ts:181-182` 默认 `{...query, page:{pageIndex,pageSize}}`；`useModelCrud.ts:161-165` 使用平铺 `pageIndex/pageSize`            | 换后端时需要分别适配，容易漏改                          |
| 3   | 响应解包存在三套并行约定                            | `http.ts:82-86` 认 `rows/total`；`useCrudTable.ts:71-99` 探测 `data/rows/list` + `limit/total/count`；`useModelCrud.ts:168-172` 再映射一次 | 接不住 `content/totalElements`、`results/count`、裸数组 |
| 4   | mock 的宽松性掩盖真实差异                           | `mock/routes.ts:195-211` 不校验 `Content-Type`；未知 query 键静默忽略                                                                      | "mock 跑通"不等于"真实后端跑通"                         |
| 5   | POST/上传链路没有统一归宿                           | `useModelCrud.ts:251-288` 组装 payload；`FormUpload.vue:99-100` 由 antd 直传                                                               | POST 空值语义分散；上传绕过鉴权/超时/错误归一           |
| 6   | 缺少取消、重试、鉴权刷新、契约校验、可观测          | `useCrudTable.ts:196-206` 无请求序号；`http.ts:45-49` 只做 token 占位                                                                      | 竞态覆盖、401 无法恢复、问题难定位                      |

### 1.1 与既有 CQ-01 修复方案的关系

旧检查给出的修复是：

```ts
paramsSerializer: {
  indexes: null
}
```

这条修复**必要但不充分**：它只解决重复键一种数组格式，无法表达区间、嵌套、分页基数、排序、错误结构。本文的设计向下兼容它——默认配置就是重复键，落地后 CQ-01 自然关闭，且不需要为下一个后端再改传输层。

---

## 二、现状盘点（代码级）

### 2.1 传输层

`src/api/http.ts` 当前能力：

- 单例 `axios.create({ baseURL: '/api', timeout: 10_000 })`，无 `paramsSerializer`、无 `Accept`、无 `withCredentials`、无重试、无取消、无追踪头。
- 请求拦截器只从 `localStorage` 注入 `Authorization: Bearer <token>`。
- 响应拦截器识别 `body.code`，非 0 统一 toast + reject；HTTP 错误按 `status` toast + reject。
- 成功响应不拆壳，保留 `{ code, message, rows, total, data }` 外层。
- 业务函数 `fetchList/postCreate/putUpdate/removeOne/removeMany` 直接依赖这套壳。

结论：传输层同时承担了 **HTTP 客户端 + 序列化 + 解包 + 错误提示 + 业务契约** 五种职责。

### 2.2 两条请求构造路径

| 路径         | 代码位置                  | 实际入参形状                                     |
| ------------ | ------------------------- | ------------------------------------------------ |
| 通用 CRUD 页 | `useCrudTable.ts:181-182` | `{ ...查询条件, page: { pageIndex, pageSize } }` |
| 模型 CRUD 页 | `useModelCrud.ts:161-165` | `{ ...查询条件, pageIndex, pageSize }`           |

`ProCrudPage.vue:184-191` 把页面的 `buildParams` 透传给 `useCrudTable`，所以模型页能覆盖默认嵌套形状。这意味着仓库里没有唯一分页契约；新页面若忘记传 `buildParams`，会得到嵌套 `page`，而 mock 只认平铺参数，请求会静默退化为默认分页。

### 2.3 响应解析：三套约定并存

| 层                        | 期望形状                               | 位置                      |
| ------------------------- | -------------------------------------- | ------------------------- |
| `fetchList`               | `{ code, rows, total }`                | `http.ts:82-86`           |
| `useCrudTable` 默认探测器 | `data/rows/list` + `limit/total/count` | `useCrudTable.ts:71-99`   |
| `useModelCrud.request`    | 再要求 `{ rows, total }`               | `useModelCrud.ts:168-172` |

真实后端常见形状：

| 后端                       | 列表响应                                                       |
| -------------------------- | -------------------------------------------------------------- |
| Spring Data `Page<T>`      | `{ content, totalElements, totalPages, number, size }`         |
| DRF `PageNumberPagination` | `{ count, next, previous, results }`                           |
| FastAPI 常见写法           | 裸数组 `[...]` 或自定义 `{ items, total }`                     |
| Express / Gin 自定义       | 无统一约定，可能是裸数组、`{ data, total }`、`{ list, count }` |

当前探测器覆盖不了 `content`、`results`、`items`，也覆盖不了 `totalElements`、`count`；而模型页走 `fetchList`，只认 `rows/total`，探测器根本不生效。

### 2.4 mock 的宽松性掩盖真实差异

- `readBody`（`mock/routes.ts:195-211`）只按 JSON 解析，**不检查 `Content-Type`**。真实 Spring `@RequestBody` 在 `text/plain` 下直接 415。
- 查询过滤只遍历白名单字段，未知键静默忽略。
- `tags[]` 读不到但不报错，只是过滤条件失效，属于**静默错误**。
- `pageIndex` 非数字回退 1，`pageSize` 超过 200 截断；真实后端可能 400 或抛类型转换异常。
- 业务失败时 `code` 与 HTTP `status` 同值；真实后端可能 `HTTP 200 + 业务码`、`HTTP 400 + 字段错误`、`HTTP 422 + detail[]`。
- 没有响应 schema 校验。

### 2.5 能力矩阵

| 能力                  | 当前状态             | 说明                                     |
| --------------------- | -------------------- | ---------------------------------------- |
| GET 标量查询          | 支持                 | axios 默认序列化                         |
| GET 数组查询          | 名义支持，实际不可控 | 默认 `tags[]=a`，与 mock 不符            |
| GET 嵌套对象          | 未定义               | 默认 `page[index]=1`，后端未必识别       |
| GET 区间查询          | 未定义语义           | 靠"同键重复两次"隐式表达                 |
| GET 排序              | 部分支持             | 列表接口有 `sortTag/sortDir`，表格未接线 |
| POST/PUT JSON         | 支持                 | 依赖 axios 默认 `application/json`       |
| form-urlencoded       | 不支持               | 无编码通道                               |
| multipart             | 旁路支持             | antd Upload 直连，绕过拦截器             |
| 下载/Blob             | 不支持               | 无 `responseType` 统一处理               |
| 响应解包              | 私有壳               | 不支持 Spring/DRF/FastAPI 形状           |
| 业务错误归一          | 部分支持             | 只认 `code !== 0`                        |
| 字段级校验错误        | 不支持               | DRF/FastAPI 错误数组无法展示             |
| 401 刷新              | 不支持               | 无刷新队列                               |
| 取消/竞态             | 不支持               | 旧响应可能覆盖新结果                     |
| 重试/退避             | 不支持               | 无                                       |
| 幂等键                | 不支持               | 无                                       |
| 请求/响应 schema 校验 | 不支持               | 无                                       |
| traceId/耗时上报      | 不支持               | 无                                       |
| mock/真实切换         | 不支持               | mock 插件始终挂载                        |

---

## 三、当前方案的局限性

### 3.1 GET 查询参数（列表搜索）

| 编号 | 局限                 | 具体表现                                                 | 真实后端后果                                                  |
| ---- | -------------------- | -------------------------------------------------------- | ------------------------------------------------------------- |
| Q-01 | 数组序列化未声明     | axios 默认 `tags[]=a&tags[]=b`                           | Spring/DRF/FastAPI/Gin 普遍读不到；Express 需 `extended:true` |
| Q-02 | 多值格式不可选       | 无法切换 `tags=a,b` 或 `tags=a&tags=b`                   | Spring `List` 支持逗号，DRF/Gin 多数只认重复键                |
| Q-03 | 嵌套对象无规范       | `page: { pageIndex, pageSize }` 变成 `page[pageIndex]=1` | Spring 需 `page.index` 点路径；FastAPI 一般不接收嵌套 query   |
| Q-04 | 空值语义缺失         | `''`、`null`、`undefined` 靠 axios 默认处理              | `Optional[int]` 收到 `field=` 会 422                          |
| Q-05 | 布尔格式未定义       | 发送 `true/false`                                        | 部分后端/网关只认 `1/0`                                       |
| Q-06 | 日期格式与时区未定义 | `YYYY-MM-DD` 本地日期                                    | Spring `LocalDateTime` 需 ISO；Gin `time.Time` 需 RFC3339     |
| Q-07 | 区间语义靠"重复两次" | `birthDate=a&birthDate=b`                                | 后端无法知道是区间；DRF 需 `__gte/__lte`                      |
| Q-08 | 分页词汇与基数不统一 | `pageIndex` 从 1 开始、`pageSize`                        | Spring `page` 从 0 开始；FastAPI 常用 `skip/limit`            |
| Q-09 | 排序无标准           | `sortTag/sortDir` 是私有词                               | Spring 用 `sort=field,desc`；DRF 用 `ordering=-field`         |
| Q-10 | 关键字搜索无语义     | 直接透传表单字段                                         | 后端可能是 `q`/`keyword`/`search`                             |
| Q-11 | URL 长度与敏感性     | 全部条件进 query                                         | 大量 id、长文本触发 414/网关限制；条件进入访问日志            |
| Q-12 | 编码细节不可控       | 中文、`+`、`%`、`&`、`#`、方括号                         | 网关二次解码、WAF 拦截                                        |
| Q-13 | 无取消/去重          | 快速搜索/翻页                                            | 旧响应覆盖新结果                                              |
| Q-14 | 无缓存语义           | 无条件                                                   | 无法利用 `ETag/If-None-Match`                                 |

其中 Q-01 已有运行时证据：

```text
GET /api/users?tags=核心      -> total = 17
GET /api/users?tags[]=核心    -> total = 26（全量，过滤失效）
```

### 3.2 POST/PUT 请求体（新增、编辑、上传）

| 编号 | 局限               | 具体表现                                                     | 真实后端后果                                                                                 |
| ---- | ------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| B-01 | 只有 JSON 一条通道 | 无 form-urlencoded / multipart 编码入口                      | Spring `@ModelAttribute`、Express `urlencoded`、Django `request.POST`、Gin form 绑定无法对接 |
| B-02 | 上传旁路           | `FormUpload` 的 `action` 直传                                | 鉴权头、超时、错误归一、环境切换全部失效                                                     |
| B-03 | 空值语义分散       | `buildCreatePayload` 省略空值，`buildUpdatePayload` 显式空值 | 换后端或换表单时需要复制同一逻辑                                                             |
| B-04 | 类型转换分散       | 日期、金额、布尔、枚举、ID 无统一 `toWire`                   | 每个模型页各自处理，容易漏                                                                   |
| B-05 | PUT/PATCH 混用     | 注释写 patch，实际发 PUT                                     | 严格 PUT 后端会全量替换；Merge Patch 后端需要 `application/merge-patch+json`                 |
| B-06 | 大整数精度         | `id: number`                                                 | Java `Long`/Go `int64` 超过 `2^53-1` 会失真                                                  |
| B-07 | 命名风格           | payload key 直接来自前端字段                                 | Django/FastAPI 常要 snake_case                                                               |
| B-08 | 无幂等键           | 超时重试可能重复创建                                         | 重复数据                                                                                     |
| B-09 | 无 CSRF            | 只有 Bearer 占位                                             | Session 模式后端 403                                                                         |
| B-10 | 空响应不容错       | `postCreate` 要求 `data.data !== undefined`                  | `201 + Location` 无 body、`204` 会误判                                                       |

### 3.3 响应与错误

- **壳假设过强**：`code/rows/total/data` 是私有协议，不是行业标准。
- **业务码与 HTTP 状态混用**：真实后端常见"HTTP 200 + 业务失败"、"HTTP 400 + 字段错误数组"、"HTTP 422 + `detail[]`"。
- **字段级错误丢失**：DRF 的 `{ "name": ["必填"] }`、FastAPI 的 `{ detail: [{ loc, msg }] }` 会被压成一条 message。
- **401 无法恢复**：无刷新队列。
- **429/503 无退避**：不读 `Retry-After`。
- **重复提示**：并发失败会弹多条相同错误。
- **空响应不容错**：`204`、`201 + Location`、`200 + 空 body`。
- **无响应 schema 校验**：字段改名只能靠页面报错暴露。
- **无 traceId 透出**：无法关联后端日志。

### 3.4 工程能力

| 能力       | 现状            | 生产影响                     |
| ---------- | --------------- | ---------------------------- |
| 请求取消   | 无              | 竞态、内存泄漏、无效请求     |
| 重试与退避 | 无              | 瞬时抖动直接失败             |
| 鉴权刷新   | 无              | 401 即中断                   |
| 契约生成   | 无              | 手写类型与后端漂移           |
| 契约测试   | 无              | 换后端靠人肉回归             |
| 可观测     | 无              | 无耗时、成功率、traceId      |
| 多环境     | 只有 `/api`     | 测试/预发/生产切换需改代码   |
| mock 开关  | 始终挂载        | 真实联调时 mock 可能抢先拦截 |
| 超时粒度   | 全局 10s        | 上传/导出/报表需要不同超时   |
| 上传安全   | 无大小/类型限制 | XSS/DoS                      |
| 请求去重   | 无              | 重复查询、重复提交           |

### 3.5 与工业界规范的差异

| 维度     | 当前实现                 | 工业界主流                              | 差距                       |
| -------- | ------------------------ | --------------------------------------- | -------------------------- |
| 接口描述 | 手写 + 注释              | OpenAPI 3.1 / JSON Schema               | 无法生成类型、无法契约测试 |
| 错误模型 | 自定义 `{code,message}`  | RFC 7807 Problem Details 或框架标准错误 | 前端无法通用解析           |
| 部分更新 | PUT 全量                 | PATCH + JSON Merge Patch / JSON Patch   | 语义不一致                 |
| 并发控制 | 无                       | `ETag/If-Match`、`version`              | 覆盖更新风险               |
| 幂等     | 无                       | `Idempotency-Key`                       | 重试重复写入               |
| 分页     | `pageIndex/pageSize`     | `page/size`、`offset/limit`、cursor     | 每换后端都要改             |
| 多值     | 未定义                   | 按生态选择 repeat/comma/bracket         | 静默失效                   |
| 时间     | 本地日期字符串           | RFC 3339 / ISO 8601 + 时区              | 跨时区偏移                 |
| ID       | `number`                 | 字符串化 snowflake/UUID                 | 精度丢失                   |
| 鉴权     | localStorage Bearer 占位 | OAuth2/OIDC + 刷新 + CSRF               | 不安全且不可恢复           |
| 可观测   | 无                       | W3C `traceparent` + OpenTelemetry       | 无法排障                   |
| 限流     | 无                       | 429 + `Retry-After`                     | 故障放大                   |
| 缓存     | 无                       | `ETag/If-None-Match`、`Cache-Control`   | 重复流量                   |

---

## 四、跨后端差异（保留评估，压缩表述）

### 4.1 差异总表

| 维度              | Spring Boot                                  | Django / DRF                           | FastAPI                                 | Node / Express                        | Go / Gin                              |
| ----------------- | -------------------------------------------- | -------------------------------------- | --------------------------------------- | ------------------------------------- | ------------------------------------- |
| JSON body 解析    | `@RequestBody`，要求 `application/json`      | `JSONParser`，要求 `application/json`  | Pydantic body，要求 JSON                | `express.json()` 只解析 JSON          | `ShouldBindJSON` / `Bind` 自动识别    |
| 错误 Content-Type | 415                                          | 415                                    | 常见 422                                | `req.body` 为 `undefined`             | `Bind` 返回 400 并 abort              |
| query 数组        | `?tags=a&tags=b`；单值逗号也会拆             | `?tags=a&tags=b`，`getlist`            | `?tags=a&tags=b`，`List[str] = Query()` | 需 `extended:true`，重复键或 `tags[]` | `c.QueryArray("tags")`，不认 `tags[]` |
| query 嵌套        | `page.index` 点路径                          | 不原生支持                             | 不原生支持                              | `qs` 支持 `page[index]`               | 不原生支持                            |
| 区间              | 自定义 `From/To`                             | `field__gte/__lte`                     | 自定义 `field_gte/field_lte`            | 自定义                                | 自定义                                |
| 排序              | `sort=field,desc`                            | `ordering=-field`                      | 自定义                                  | 自定义                                | 自定义                                |
| 分页              | `page` 从 0 开始，`size`                     | `page/page_size`，响应 `count/results` | `skip/limit` 或自定义                   | 自定义                                | 自定义                                |
| 校验错误          | 默认 `{timestamp,status,error,path}`；可定制 | `{field:[msg]}`                        | `{detail:[{loc,msg,type}]}`             | 自定义                                | 文本，需包装                          |
| 状态码习惯        | 400/404/409/415/500                          | 400/401/403/404/415                    | 422 为主                                | 自定义                                | 400 为主                              |
| 日期              | ISO-8601                                     | ISO-8601                               | ISO-8601                                | 自定义                                | RFC3339                               |
| 命名              | camelCase                                    | snake_case                             | snake_case                              | camelCase 常见                        | Pascal/camel                          |
| 大整数            | `Long` 输出 number                           | Python int 输出 number                 | 同左                                    | number 精度风险                       | `int64` 精度风险                      |
| CSRF              | Session 时需要                               | Session 时强制                         | 默认无                                  | 默认无                                | 默认无                                |
| body 限制         | 容器配置                                     | `DATA_UPLOAD_MAX_MEMORY_SIZE`          | ASGI/代理                               | `express.json({limit})` 默认 100kb    | 靠代理                                |
| 尾斜杠            | 无强制                                       | `APPEND_SLASH`，POST 可能报错          | 无强制                                  | 无强制                                | 无强制                                |

### 4.2 同一请求的五种结果

```text
POST /api/users
Content-Type: text/plain
{"name":"张"}
```

- Spring：415 Unsupported Media Type
- DRF：415 Unsupported Media Type
- FastAPI：常见 422（body 校验失败）
- Express：`req.body` 为 `undefined`
- Gin：`Bind` 返回 400 并 abort

```text
GET /api/users?tags[]=核心
```

- mock：静默失效，返回全量
- Spring / DRF / FastAPI / Gin：读不到 `tags`
- Express `extended:true`：可以读到

```text
GET /api/users?tags=a,b
```

- Spring `List<String>`：按逗号拆成两个值
- DRF / FastAPI / Gin / Express：通常当成一个字符串 `"a,b"`

这就是为什么"数组格式、Content-Type、分页基数"必须可配置，而不能靠猜。

### 4.3 跨栈"最小公倍数"约束

1. **Content-Type 必须显式且正确**：JSON 用 `application/json;charset=utf-8`，form 用 `application/x-www-form-urlencoded`，multipart 交给浏览器生成 boundary。
2. **数组格式必须可配置**：默认重复键，按配置切换逗号/方括号/JSON。
3. **空值必须可省略**：`undefined/null` 默认不发；`''` 是否发送由策略决定。
4. **日期必须可格式化**：默认 ISO-8601；纯日期与日期时间分开。
5. **ID 必须字符串化**：避免 `Long`/`int64` 精度丢失。
6. **分页/排序必须由请求层编译**：不能把 `pageIndex/pageSize/sortTag/sortDir` 写死进页面。
7. **错误必须归一**：HTTP 状态、业务码、字段错误数组统一为 `ApiError`。
8. **空响应必须容错**：`204`、`201 + Location`、`200 + 空 body`。
9. **未知字段不能假设被忽略**：前端不发后端未声明的字段，响应也不假设字段一定存在。
10. **重定向/尾斜杠/大小限制**：POST 不依赖 301/302；大 body 提前分片或走专门通道。

---

## 五、分层设计

### 5.1 三层边界

这是本文与旧文档最大的差异：**不是所有"整理"都放在提交时，也不是都放在发请求时**。

| 阶段        | 输入                        | 输出                    | 职责                                                    | 明确不负责                           |
| ----------- | --------------------------- | ----------------------- | ------------------------------------------------------- | ------------------------------------ |
| 提交 / 回填 | 表单值 + 字段元数据         | `ListQuery` / `Payload` | 去空、类型化、区间、多选、枚举、create/edit 空值策略    | 后端分页基数、数组格式、Content-Type |
| 请求发起    | 规范模型 + 分页/排序 + 配置 | `params` / `body`       | 分页编译、排序编译、字段名映射、bodyType 选择           | UI 校验、业务规则                    |
| 传输        | `params` / `body` + headers | HTTP 请求               | 编码、Content-Type、鉴权、traceId、取消、重试、错误归一 | 表格/表单语义                        |

对应到代码：

```text
ProSearch.onFinish
  └─ normalizeSearch(values, fields)          // 提交时：语义整理
       └─ ListQuery

useCrudTable.run
  └─ compileListRequest(query, page, sort, config)  // 请求时：协议编译
       └─ { params, body }

request()
  └─ encodeQuery / encodeBody                  // 传输时：编码
       └─ axios
```

### 5.2 为什么不在提交时完成全部拼接

你的直觉对了一半：**业务语义确实应该在提交时整理好**。但协议方言不能提前固化，因为下面这些路径都不会重新提交表单，却都要带同样的查询：

- 翻页、修改 pageSize
- 删除后刷新当前页
- 导出全部（复用当前筛选）
- 刷新页面后从 URL / localStorage 还原
- 批量操作、程序化调用
- 同一份查询被多个组件复用

如果提交时就把最终 URL 参数写死，这些路径要么复制拼接逻辑，要么使用旧值。更严重的是，表单会知道"Spring 的 page 从 0 开始"这种后端细节，换后端要改所有表单。

准确的说法是：

> 提交时产出**规范化模型**（可序列化、可存 URL、可复用）；请求时把规范模型**编译成目标后端方言**；传输层只做编码。

如果某个后端要求 `POST /search` + 嵌套 DSL，只换编译函数，表单零改动。

### 5.3 规范化查询模型

```ts
export type Scalar = string | number | boolean

export type Filter =
  | { field: string; op: 'eq'; value: Scalar }
  | { field: string; op: 'in'; value: Scalar[] }
  | { field: string; op: 'like'; value: string }
  | { field: string; op: 'between'; value: [Scalar, Scalar] }

export interface ListQuery {
  /** 页码从 1 开始，与 UI 语义一致；由配置决定是否减 1 */
  page?: { index: number; size: number }
  /** 多字段排序，按数组顺序 */
  sort?: Array<{ field: string; order: 'asc' | 'desc' }>
  /** 全文关键字，独立于字段过滤 */
  keyword?: string
  /** 字段级过滤，显式表达 eq/in/like/between */
  filters?: Filter[]
}
```

关键变化：查询条件从无类型的 `Record<string, unknown>` 升级为带 `op` 的 `Filter[]`：

- `between` 明确表达区间，不再靠"同键两次"；
- `in` 明确表达多值，由配置选择 repeat/comma/bracket；
- 后端白名单过滤仍然有效，但语义不再靠猜。

### 5.4 规范化载荷模型

POST/PUT 与查询是两条对等链路，不能只做 query。

```ts
export type FormMode = 'create' | 'edit'
export type EmptyPolicy = 'omit' | 'null' | 'empty-string'

export interface PayloadOptions {
  mode: FormMode
  empty: EmptyPolicy
}
```

空值规则：

| 字段 kind                               | 新增（create）       | 编辑（edit） |
| --------------------------------------- | -------------------- | ------------ |
| text / longtext                         | 省略，交给后端默认值 | `''`         |
| tag                                     | 省略                 | `[]`         |
| boolean                                 | 省略                 | `false`      |
| number / money / percent                | 省略                 | `null`       |
| date / datetime / select / file / image | 省略                 | `null`       |
| 有效值 `0` / `false`                    | 原样保留             | 原样保留     |

注意：**空值判断必须与"假值"分离**。`0`、`false`、`[]` 是有效值，不能用 `if (value)` 判断。

### 5.5 core 最小能力集

core 只做五件事：

1. 创建唯一 axios 实例（工厂）。
2. 注入鉴权、traceId、Accept、Content-Type。
3. 编码 query 和 body。
4. 归一化业务错误和 HTTP 错误。
5. 提供取消键和重试包装。

core **不做**：

- 不认识 table、分页、rows/total
- 不强制所有响应都有 `code`
- 不强制所有请求都写 schema
- 不自动 toast 所有错误（按 `silent` 和错误类型决定）
- 不把解包逻辑写进拦截器

### 5.6 基座实例 + 场景 helper

分层不等于分实例。推荐结构：

```text
createHttp(config)                    // 唯一工厂
   └─ baseInstance                    // 唯一基座：鉴权、traceId、编码、错误归一
        ├─ tableApi                  // helper：编译分页/排序/过滤
        ├─ crudApi                   // helper：create/update/remove
        ├─ uploadApi                 // helper：multipart + 进度
        └─ downloadApi               // helper：blob + 文件名

createHttp(thirdPartyConfig)          // 真正需要时才建第二个实例
```

判定规则：

| 场景                                  | 是否新建实例                   | 原因                                         |
| ------------------------------------- | ------------------------------ | -------------------------------------------- |
| 同一后端的 table / 表单 / 上传 / 下载 | 否，同一实例 + helper          | 鉴权、401 刷新、错误提示、取消、重试必须单点 |
| 老接口用 form-urlencoded              | 否，单请求 `bodyType: 'form'`  | 只是编码差异                                 |
| 复杂查询改 `POST /search`             | 否，单请求 `placement: 'body'` | 只是 query/body 位置差异                     |
| 第三方开放平台                        | 是，用同一工厂 + 不同 config   | baseURL、鉴权、错误体都不同                  |
| SSE / WebSocket                       | 不走 axios，独立客户端         | 协议不同                                     |
| 多环境 / 多租户                       | 否，baseURL 可覆盖             | 只是配置差异                                 |

不建议为 table 单独建实例：

1. 多实例各自装拦截器，会出现重复 toast、401 并发刷新打架、错误模型不一致。
2. table 不是传输层概念；"导出当前筛选结果"、"批量删除"用哪个实例会变成新问题。
3. 现在 `fetchList` 把 table 语义塞进传输层已经是限制；再建 table 实例等于固化耦合。

### 5.7 逃生口清单

core 不限制特殊请求，通过以下口子兜底：

| 需求                   | 逃生口                                                         |
| ---------------------- | -------------------------------------------------------------- |
| 需要完整 AxiosResponse | `request({ raw: true })`                                       |
| 特殊响应结构           | 单请求 `config.response.paginate/unwrap` 覆盖                  |
| 老接口 form 提交       | 单请求 `body: { type: 'form' }`                                |
| 某接口返回裸数组       | 单请求 `paginate: (raw) => ({ rows: raw, total: raw.length })` |
| 关闭校验/重试/提示     | `validate: false` / `retry: false` / `silent: true`            |
| 第三方 API             | `createHttp(thirdPartyConfig)`                                 |
| GraphQL                | `graphqlApi` helper，`POST` + `{ query, variables }`           |
| SSE / WebSocket        | 独立模块，不走 axios                                           |
| 上传/下载              | `bodyType: 'multipart'` / `responseType: 'blob'`               |
| 极端特殊请求           | 直接使用导出的 axios 实例                                      |

### 5.8 统一错误模型

```ts
export type ApiErrorKind =
  'network' | 'timeout' | 'canceled' | 'http' | 'business' | 'validation' | 'contract' | 'unknown'

export class ApiError extends Error {
  kind: ApiErrorKind
  status?: number
  code?: unknown
  details?: unknown
  traceId?: string
}
```

提示策略：

| 错误类型              | 默认行为                       |
| --------------------- | ------------------------------ |
| `canceled`            | 不提示                         |
| `network` / `timeout` | 提示一次，可重试               |
| `http 401`            | 触发刷新队列，失败跳登录       |
| `http 403`            | 提示无权限                     |
| `http 409`            | 提示数据冲突，建议刷新         |
| `http 429`            | 读 `Retry-After`，提示稍后重试 |
| `http 5xx`            | 通用提示 + 上报                |
| `business`            | 展示后端 message               |
| `validation`          | 字段级展示 + 汇总提示          |

去重：同一 message 在 1.5s 内只提示一次；`silent: true` 不提示。

### 5.9 取消、竞态与重试

取消按 key 管理：

```ts
const controllers = new Map<string, AbortController>()

function signalFor(key: string): AbortSignal {
  controllers.get(key)?.abort()
  const c = new AbortController()
  controllers.set(key, c)
  return c.signal
}
```

表格竞态用请求序号兜底：

```ts
let runSeq = 0

async function run() {
  const seq = ++runSeq
  const res = await request({ ..., signal: signalFor('table:users') })
  if (seq !== runSeq) return   // latest-wins
  // 回填数据
}
```

重试规则：

- 只重试幂等请求（GET/HEAD/OPTIONS），或显式 `idempotent: true` 且带 `Idempotency-Key` 的写请求；
- 重试条件：网络错误、超时、502/503/504、429；
- 指数退避 + 抖动，最多 2 次；
- 429 优先 `Retry-After`，单次等待上限 30s；
- 重试次数非法（`NaN` / `±Infinity`）按 0 处理，`baseDelay` 非法回退 300ms；
- 取消时立即停止重试。

重试放在 `request()` 包装层，不放在 axios 拦截器，避免与取消、幂等键、业务错误判断纠缠。

### 5.10 上传与下载

上传统一走传输层：

```ts
const form = new FormData()
form.append('file', file)

await request({
  method: 'POST',
  url: '/files',
  body: form,
  bodyType: 'multipart',
  timeout: 60_000,
  onUploadProgress: (e) => {
    /* 进度 */
  },
})
```

同时补上：

- 大小限制（前端 + 后端双重）；
- MIME/扩展名白名单，禁止 SVG 同源直出；
- 只存服务端返回的 URL，禁止把 antd `thumbUrl`（data URL）写回业务字段；
- 上传失败走统一 `ApiError`。

下载：

```ts
const blob = await request({
  method: 'GET',
  url: '/exports/orders',
  responseType: 'blob',
  raw: false,
})
```

文件名从 `content-disposition` 解析，兼容 RFC 5987 的 `filename*=UTF-8''...`。

### 5.11 mock 与真实后端切换

用环境变量选择配置，不改代码：

```ts
const config = resolveConfig(
  defaultConfig,
  import.meta.env.VITE_API_PRESET === 'spring' ? springConfig : {},
)
```

```ts
// vite.config.ts
server: {
  proxy: {
    '/api': {
      target: process.env.VITE_API_TARGET ?? 'http://localhost:8080',
      changeOrigin: true,
      rewrite: (p) => p.replace(/^\/api/, ''),
    },
  },
},
```

mock 插件开发期默认开启（当前无真实后端，保证开箱即可调试）；联调 / 接真实后端时显式设 `VITE_USE_MOCK=false` 关闭并走上方代理，避免 mock 抢先拦截真实请求：

```ts
// vite.config.ts（与实现一致：loadEnv 读取，显式 'false' 才关闭）
const useMock = env.VITE_USE_MOCK !== 'false'
plugins: [...(useMock ? [mockServerPlugin()] : [])]
```

---

## 六、配置与伪代码

配置分三级覆盖：**全局默认 → 环境 preset → 单请求覆盖**。配置只描述差异，不描述业务。

### 6.1 配置形状

```ts
interface ApiConfig {
  baseURL: string
  timeout: number

  query: {
    arrayFormat: 'repeat' | 'comma' | 'bracket'
    pagination: 'pageIndex' | 'page' | 'offset' | ((p: PageInput) => Record<string, unknown>)
    sort: 'sortTag' | 'sort' | 'ordering' | ((s: SortInput[]) => Record<string, unknown>)
    boolean: 'true-false' | '1-0'
    date: string
    datetime: string
  }

  body: {
    type: 'json' | 'form' | 'multipart'
    empty: 'omit' | 'null' | 'empty-string'
  }

  response: {
    unwrap?: (raw: unknown) => unknown
    paginate?: (raw: unknown) => { rows: unknown[]; total: number }
    businessError?: (raw: unknown) => { code: unknown; message: string } | null
  }

  auth: {
    type: 'bearer' | 'cookie' | 'none'
    tokenKey?: string
  }

  headers?: Record<string, string>
}
```

### 6.2 默认配置（对齐当前 mock，页面零改动）

```ts
const defaultConfig: ApiConfig = {
  baseURL: '/api',
  timeout: 15_000,

  query: {
    arrayFormat: 'repeat',
    pagination: 'pageIndex',
    sort: 'sortTag',
    boolean: 'true-false',
    date: 'YYYY-MM-DD',
    datetime: 'YYYY-MM-DDTHH:mm:ssZ',
  },

  body: { type: 'json', empty: 'omit' },

  response: {
    businessError: (raw) =>
      raw?.code != null && raw.code !== 0
        ? { code: raw.code, message: raw.message ?? '业务失败' }
        : null,
    unwrap: (raw) => raw?.data ?? raw,
    paginate: (raw) => ({
      rows: raw?.rows ?? [],
      total: raw?.total ?? 0,
    }),
  },

  auth: { type: 'bearer', tokenKey: 'token' },
}
```

### 6.3 一个 preset 示例（Spring）

只保留一个示例，其余后端差异写在文档表格里，需要时用函数口子传入。

```ts
const springConfig: Partial<ApiConfig> = {
  query: {
    arrayFormat: 'repeat',
    pagination: 'page',
    sort: 'sort',
    boolean: 'true-false',
    date: 'YYYY-MM-DD',
    datetime: 'YYYY-MM-DDTHH:mm:ssZ',
  },
  body: { type: 'json', empty: 'omit' },
  response: {
    unwrap: (raw) => raw,
    paginate: (raw) => ({
      rows: raw?.content ?? [],
      total: raw?.totalElements ?? 0,
    }),
  },
}
```

### 6.4 三级覆盖

```ts
function resolveConfig(base: ApiConfig, ...overrides: ApiConfigOverride[]): ApiConfig {
  // 按 section 浅合并，不深合并函数
  return overrides.reduce(
    (acc, o) => ({
      ...acc,
      ...o,
      query: { ...acc.query, ...o.query },
      body: { ...acc.body, ...o.body },
      response: { ...acc.response, ...o.response },
      auth: { ...acc.auth, ...o.auth },
    }),
    base,
  )
}
```

单请求覆盖：

```ts
await request({
  method: 'POST',
  url: '/legacy/search',
  query: listQuery,
  config: {
    query: { arrayFormat: 'comma' },
    body: { type: 'form' },
  },
})
```

### 6.5 分页与排序编译

```ts
function compilePagination(mode: ApiConfig['query']['pagination'], page: PageInput) {
  switch (mode) {
    case 'pageIndex':
      return { pageIndex: page.index, pageSize: page.size }
    case 'page':
      return { page: page.index - 1, size: page.size }
    case 'offset':
      return { offset: (page.index - 1) * page.size, limit: page.size }
    default:
      return mode(page)
  }
}

function compileSort(mode: ApiConfig['query']['sort'], sort: SortInput[]) {
  if (!sort.length) return {}
  switch (mode) {
    case 'sortTag':
      return { sortTag: sort[0].field, sortDir: sort[0].order }
    case 'sort':
      return { sort: sort.map((s) => `${s.field},${s.order}`) }
    case 'ordering':
      return { ordering: sort.map((s) => (s.order === 'desc' ? `-${s.field}` : s.field)) }
    default:
      return mode(sort)
  }
}
```

### 6.6 提交时：normalizeSearch

```ts
function normalizeSearch(values: Record<string, unknown>, fields: FieldDef[]): ListQuery {
  const filters: Filter[] = []
  let keyword: string | undefined

  for (const field of fields) {
    const value = values[field.prop]
    if (isBlank(value)) continue

    if (field.prop === 'keyword') {
      keyword = String(value)
      continue
    }

    if (Array.isArray(value)) {
      if (field.kind === 'tag') {
        filters.push({ field: field.prop, op: 'in', value: value as Scalar[] })
      } else if (value.length === 2) {
        filters.push({ field: field.prop, op: 'between', value: value as [Scalar, Scalar] })
      } else {
        filters.push({ field: field.prop, op: 'in', value: value as Scalar[] })
      }
      continue
    }

    if (field.kind === 'text' || field.kind === 'longtext') {
      filters.push({ field: field.prop, op: 'like', value: String(value) })
    } else {
      filters.push({ field: field.prop, op: 'eq', value: value as Scalar })
    }
  }

  return { filters, keyword }
}
```

注意：`page` 和 `sort` 不在这里产生，它们是表格状态，在请求时合并。

### 6.7 提交时：normalizePayload

```ts
function normalizePayload(
  values: Record<string, unknown>,
  fields: FieldDef[],
  opts: { mode: 'create' | 'edit'; empty: EmptyPolicy },
) {
  const out: Record<string, unknown> = {}

  for (const field of fields) {
    const value = values[field.prop]

    if (isBlank(value)) {
      if (opts.mode === 'create' && opts.empty === 'omit') continue
      out[field.prop] = emptyFor(field.kind)
      continue
    }

    out[field.prop] = toWire(field, value)
  }

  return out
}

function emptyFor(kind: FieldKind) {
  if (kind === 'text' || kind === 'longtext') return ''
  if (kind === 'tag') return []
  if (kind === 'boolean') return false
  return null
}
```

`toWire` 是显式扩展点，负责：

- 日期 → ISO-8601 或配置格式
- 金额 → 分（如果后端存整数）
- 大整数 ID → string
- 枚举 → code（如果表单存的是 label）
- 文件 → URL（如果表单存的是 file 对象）

不做全量 camelCase/snake_case 转换；命名映射只在配置显式开启时做，避免隐式破坏字段。

### 6.8 传输层：body 编码

```ts
function encodeBody(body: unknown, type: ApiConfig['body']['type']) {
  if (type === 'json') {
    return { data: body, contentType: 'application/json;charset=utf-8' }
  }
  if (type === 'form') {
    return {
      data: toURLSearchParams(body),
      contentType: 'application/x-www-form-urlencoded;charset=utf-8',
    }
  }
  // multipart：不设置 Content-Type，交给浏览器生成 boundary
  return { data: toFormData(body) }
}
```

注意：手动设置 `multipart/form-data` 会丢失 boundary，后端解析直接失败。

### 6.9 请求时：table helper

同一份编译结果，由 `placement` 决定放 URL 还是 body：

```ts
function createTableApi(
  http: AxiosInstance,
  path: string,
  config: ApiConfig,
  listRequest: { method: 'GET' | 'POST'; placement: 'query' | 'body' },
) {
  return {
    list(query: ListQuery) {
      const params = {
        ...compileFilters(query, config),
        ...compilePagination(config.query.pagination, query.page!),
        ...compileSort(config.query.sort, query.sort ?? []),
      }

      const req =
        listRequest.method === 'GET'
          ? http.get(path, { params })
          : http.post(path, listRequest.placement === 'body' ? params : {})

      return req.then((res) => {
        const body = res.data
        const biz = config.response.businessError?.(body)
        if (biz) throw new ApiError({ kind: 'business', ...biz })
        return config.response.paginate?.(body) ?? { rows: [], total: 0 }
      })
    },

    create(payload: unknown) {
      return http.post(path, payload).then((res) => config.response.unwrap?.(res.data) ?? res.data)
    },

    update(id: string | number, payload: unknown) {
      return http
        .put(`${path}/${id}`, payload)
        .then((res) => config.response.unwrap?.(res.data) ?? res.data)
    },

    remove(id: string | number) {
      return http.delete(`${path}/${id}`)
    },
  }
}
```

### 6.10 单请求覆盖：奇奇怪怪的接口

```ts
// 老接口：form 提交 + 裸数组返回
await request({
  method: 'POST',
  url: '/legacy/search',
  body: { keyword: '张' },
  config: {
    body: { type: 'form', empty: 'omit' },
    response: {
      paginate: (raw) => ({ rows: raw as unknown[], total: (raw as unknown[]).length }),
    },
  },
})
```

```ts
// 完整响应 + 不提示错误
const res = await request({
  method: 'GET',
  url: '/health',
  raw: true,
  silent: true,
})
```

```ts
// GraphQL
await request({
  method: 'POST',
  url: '/graphql',
  body: { query, variables },
  config: { response: { businessError: (raw) => raw?.errors?.[0] ?? null } },
})
```

### 6.11 何时新建实例

| 场景                         | 结论                               |
| ---------------------------- | ---------------------------------- |
| 同一后端的不同业务           | 同一实例 + helper                  |
| 不同 baseURL / 鉴权 / 错误体 | 新实例，但用同一 `createHttp` 工厂 |
| 需要不同底层客户端           | 新客户端（如 fetch/SSE）           |
| 只是编码/返回结构不同        | 单请求覆盖，不新建实例             |

---

## 七、边界情况清单

| 编号 | 场景                 | 风险                           | 处理                                      |
| ---- | -------------------- | ------------------------------ | ----------------------------------------- |
| E-01 | 数组空值 `[]`        | 后端收到 `tags=` 当成空串过滤  | 默认不发送空数组                          |
| E-02 | 字符串空值 `''`      | 被当成有效过滤/入库            | 按字段 kind 和 create/edit 策略处理       |
| E-03 | `null`               | 部分框架当字符串 `"null"`      | 默认省略；需要清空时用字段级规则          |
| E-04 | `0` / `false`        | 被 `if (v)` 误判为空           | 空值判断与"假值"分离                      |
| E-05 | 特殊字符 `+ % & # =` | 解码错乱                       | 统一 `encodeURIComponent`                 |
| E-06 | 中文查询             | 后端乱码                       | 显式 UTF-8；避免二次解码                  |
| E-07 | 方括号键             | 网关/WAF 拒绝                  | 默认重复键；bracket 仅在明确支持时启用    |
| E-08 | URL 过长             | 414/网关拒绝                   | 批量 id/长条件改 POST 查询                |
| E-09 | 尾斜杠重定向         | POST body 丢失                 | 统一路径规范；避免 301/302                |
| E-10 | `204` 空响应         | JSON 解析报错                  | 传输层识别空 body                         |
| E-11 | `201 + Location`     | 前端拿不到 id                  | 从 Location/响应头取                      |
| E-12 | 大整数 ID            | 精度丢失                       | ID 全链路字符串                           |
| E-13 | 时区                 | 日期偏移一天                   | 统一 UTC 或显式时区                       |
| E-14 | 金额浮点             | `0.1+0.2` 误差                 | 后端整数分/字符串 decimal                 |
| E-15 | 上传大文件           | 内存/超时                      | 分片/流式/独立超时                        |
| E-16 | multipart boundary   | 手动 Content-Type 导致解析失败 | 交给浏览器                                |
| E-17 | SVG 上传             | 存储型 XSS                     | 白名单 + 独立域名 + `Content-Disposition` |
| E-18 | 401 并发             | 多次刷新 token                 | 刷新队列 + 单飞                           |
| E-19 | 429                  | 无退避放大故障                 | 读 `Retry-After`                          |
| E-20 | 5xx                  | 用户重复提交                   | 禁用按钮 + 幂等键                         |
| E-21 | 请求取消             | 误报错误                       | `canceled` 不提示                         |
| E-22 | 并发覆盖             | 旧响应覆盖新结果               | 请求序号 + AbortController                |
| E-23 | CSRF                 | 403                            | Session 模式读取 csrf token               |
| E-24 | CORS 预检            | 自定义头被拒                   | 后端允许 `Authorization`/`X-Request-Id`   |
| E-25 | 代理重写             | `/api` 前缀丢失/重复           | proxy rewrite 与 baseURL 只改一处         |
| E-26 | 字段改名             | 前端静默 undefined             | 响应 schema 校验（开发/采样）             |
| E-27 | 批量部分成功         | 半成功状态                     | 返回逐项结果，前端明确提示                |

---

## 八、联调测试验证标准

### 8.1 测试分层

| 层         | 工具                  | 验证内容                                                                     |
| ---------- | --------------------- | ---------------------------------------------------------------------------- |
| 序列化单测 | Vitest                | 每个配置 × 每种值类型（标量/数组/区间/空/布尔/日期/中文/特殊字符）的输出快照 |
| 载荷单测   | Vitest                | create/edit 空值策略、日期/金额/ID 转换                                      |
| 契约测试   | OpenAPI + Prism / MSW | 请求/响应是否符合后端 schema                                                 |
| 组件集成   | Vitest + MSW          | 列表查询、分页、排序、增删改、错误提示、401 刷新                             |
| E2E        | Playwright            | 拦截网络断言 URL/body/headers；验证 UI 最终状态                              |
| 真实联调   | 后端测试环境          | 冒烟用例矩阵 + traceId 对齐                                                  |

### 8.2 必测用例矩阵

| 编号 | 场景        | 期望请求                                       | 期望结果                   |
| ---- | ----------- | ---------------------------------------------- | -------------------------- |
| T-01 | 多选标签    | `tags=a&tags=b`（repeat 配置）                 | 列表 total 与手工查询一致  |
| T-02 | 日期区间    | `fieldFrom/fieldTo` 或 `__gte/__lte`           | 结果只含区间内             |
| T-03 | 分页第 2 页 | Spring `page=1`；默认 `pageIndex=2`            | 返回第 2 页数据            |
| T-04 | 排序        | `sort=createdAt,desc` 或 `ordering=-createdAt` | 跨页顺序正确               |
| T-05 | 空条件      | 不发送空字段                                   | 返回全量/默认分页          |
| T-06 | 特殊字符    | URL 编码正确                                   | 后端解码正确               |
| T-07 | 新增        | `POST` + JSON，Content-Type 正确               | 201/200 + 新行 id          |
| T-08 | 编辑清空    | body 含 `''`/`null`/`[]`                       | 回读为空                   |
| T-09 | 删除        | `DELETE /:id`                                  | 204/200，列表刷新          |
| T-10 | 批量删除    | 按配置格式                                     | 返回实际删除数             |
| T-11 | 校验失败    | 后端 400/422                                   | 字段级提示，表单不关闭     |
| T-12 | 401         | 过期 token                                     | 只刷新一次，队列请求重放   |
| T-13 | 网络超时    | 无响应                                         | 提示超时，非幂等请求不重试 |
| T-14 | 快速翻页    | 连续 5 次                                      | 最终数据对应最后页码       |
| T-15 | 上传        | multipart，无手动 boundary                     | 返回 URL，字段只存 URL     |
| T-16 | 下载        | `responseType: blob`                           | 文件名/内容正确            |
| T-17 | 204         | 无 body                                        | 不报错，状态正确           |
| T-18 | 大整数 id   | `"9007199254740993"`                           | 前后端 id 一致             |
| T-19 | 时区        | `2026-11-26T00:00:00+08:00`                    | 日期不偏移                 |
| T-20 | 429         | `Retry-After: 2`                               | 按提示退避                 |

### 8.3 验收口径

- 所有 P0 用例在 mock 与至少一个真实后端环境通过；
- 网络面板中不存在 `tags[]=`、空值字段、错误 Content-Type；
- 不存在未处理的 Promise rejection；
- 同一错误 1.5s 内只出现一次提示；
- 取消请求不产生错误提示；
- 换后端只改配置，页面与组件零改动；
- `type-check`、`lint`、单测、契约测试全部通过后才允许合并。

---

## 九、实施路线

| 阶段             | 目标                                | 交付物                                                                                               | 验收标准                                 | 风险与回滚                                           |
| ---------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------- |
| Phase 0 止血     | 关闭已知 P0，建立统一错误与配置骨架 | 默认配置 + `paramsSerializer`；`ApiError`；POST 空值策略抽成 `normalizePayload`；FormUpload 走传输层 | CQ-01/02/03/09 对应用例通过              | 改动集中在 `http.ts` 与 `useModelCrud`，可单文件回滚 |
| Phase 1 基座     | 唯一实例 + query/body 编码          | `createHttp`、`encodeQuery`、`encodeBody`、`request`、取消/重试                                      | 序列化与载荷单测通过；旧页面零改动跑通   | 新旧实例并存，按环境变量切换                         |
| Phase 2 配置化   | 一份配置覆盖常见后端                | `defaultConfig`、`springConfig` 示例、`compilePagination/compileSort`、单请求覆盖                    | 至少一个真实后端联调通过；换后端只改配置 | 配置独立文件，可逐项启用                             |
| Phase 3 契约     | 类型与运行时双重保障                | OpenAPI 类型生成（可选）；关键接口 zod schema；字段级错误展示                                        | 前后端字段漂移能被 CI 发现               | 响应校验可采样，避免性能问题                         |
| Phase 4 观测治理 | 生产可运维                          | traceId、耗时/成功率上报、401 刷新队列、上传安全、mock 开关、CI 门禁                                 | 线上错误可关联后端日志；401 自动恢复     | 上报异步、可降级                                     |

不建议跳过 Phase 0 直接做 Phase 2：当前错误处理与响应解包耦合，先抽出 `ApiError` 与配置骨架，后续编译/解包才能干净接入。

### 9.1 迁移与回滚

1. **并存期**：新 core 上线后，旧 `http.ts` 改为兼容薄封装，内部使用默认配置，页面不改。
2. **影子校验（仅读接口）**：开发环境同时用新旧路径请求，比较结果差异，只记录不阻断。
3. **逐页切换**：先读接口，再写接口；每次只切一个模块。
4. **回滚开关**：`VITE_API_PRESET=legacy` 可瞬时回到旧实例。
5. **删除旧路径**：所有页面迁移完成且稳定后，删除旧函数与嵌套 `page` 默认值。

### 9.2 明确不做的事

- 不引入 GraphQL/gRPC 替代 REST；问题在适配层，不在协议本身。
- 不为 Spring/DRF/FastAPI/Express/Gin 各建一个 profile 文件；差异写文档、用配置和函数口子表达。
- 不按业务场景新建多个 axios 实例；实例只按连接配置分。
- 不重写页面与组件结构；本次只动传输层、配置层和必要的提交入口。
- 不把"mock 同时兼容 `tags[]` 和 `tags`"作为最终方案。
- 不在前端做后端业务规则校验；前端只做格式/必填/长度，最终以后端为准。
- 不默认全量驼峰/下划线转换；命名映射必须显式开启。

---

## 十、结论与决策

### 10.1 最终建议

1. **保留 axios**：项目已依赖，拦截器生态成熟，没必要引入第二套 HTTP 客户端。
2. **三层边界**：提交时整理语义，请求时编译方言，传输层只编码。
3. **POST 与 GET 对等**：`normalizeSearch` 和 `normalizePayload` 两条链路共享同一传输层。
4. **一份配置**：默认配置对齐当前 mock；需要一个 Spring 示例即可，不建五套适配器。
5. **基座 + helper**：一个实例，多个组合函数；实例只按连接配置分。
6. **逃生口优先**：任何特殊请求都能通过单请求覆盖或 `raw` 模式绕开，不被迫改 core。
7. **统一 `ApiError`**：所有失败按 `kind` 分支，提示策略集中，页面不再各自 catch。
8. **ID 字符串化**：接入真实后端前完成，避免雪花 ID 事故。
9. **mock 只作为默认配置**：不再让 mock 的宽松行为定义前端契约。

### 10.2 需要拍板的三个决策

| 决策                 | 选项                                   | 建议                                           |
| -------------------- | -------------------------------------- | ---------------------------------------------- |
| 是否引入 zod/valibot | 引入 / 手写轻量校验                    | 引入 zod，运行时校验与类型同源；仅用于关键接口 |
| 首批真实后端栈       | Spring / DRF / FastAPI / Express / Gin | 以实际联调后端为准，先落地一个 preset          |
| ID 是否统一为 string | 是 / 否                                | 是；在 API 边界转换，UI 层按需展示             |

### 10.3 成功判定

- 页面代码中不再出现 `pageIndex/pageSize/sortTag/sortDir` 等后端方言；
- 换后端只改配置或加单请求覆盖，页面 diff 为 0；
- 多选、区间、排序、分页在至少两个不同技术栈后端行为一致；
- POST create/edit 的空值语义只有一处实现，模型页不再各自复制；
- 所有错误都有 `kind/status/code/traceId`；
- `tags[]` 类静默失效不再可能发生（序列化单测 + 契约测试双重拦截）。

---

## 附录 A：收敛版文件清单

| 文件                                           | 动作 | 说明                                                                                                               |
| ---------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------ |
| `src/api/core/types.ts`                        | 新增 | `ListQuery`/`Filter`/`ApiConfig`/`ApiError`/`RequestOptions`                                                       |
| `src/api/core/query.ts`                        | 新增 | query 编码与分页/排序编译                                                                                          |
| `src/api/core/body.ts`                         | 新增 | JSON/form/multipart 编码                                                                                           |
| `src/api/core/errors.ts`                       | 新增 | `ApiError` 与归一化                                                                                                |
| `src/api/core/http.ts`                         | 新增 | `createHttp` 工厂 + `request`                                                                                      |
| `src/api/core/cancel.ts`                       | 新增 | 取消键                                                                                                             |
| `src/api/core/retry.ts`                        | 新增 | 退避与重试                                                                                                         |
| `src/api/config.ts`                            | 新增 | `defaultConfig` + `springConfig` 示例                                                                              |
| `src/api/normalize.ts`                         | 新增 | `normalizeSearch` / `normalizePayload` / `toWire`                                                                  |
| `src/api/table.ts`                             | 新增 | `createTableApi` helper                                                                                            |
| `src/api/http.ts`                              | 修改 | 改为 core 的兼容薄封装                                                                                             |
| `src/api/model.ts`                             | 修改 | 改为调用 `createTableApi`，签名不变                                                                                |
| `src/composables/useCrudTable.ts`              | 修改 | 接入取消/序号/排序状态；新增 `createListQueryParams` 规范查询构建器（旧嵌套 `page` 默认值保留至迁移完成，见 §9.1） |
| `src/components/model-crud/useModelCrud.ts`    | 修改 | 使用 `normalizePayload` + `createListQueryParams`，删除重复空值/查询拼接逻辑                                       |
| `src/components/pro-table/ProTable.vue`        | 修改 | `change` 事件上抛列排序（标准化为 `SortInput[]`）                                                                  |
| `src/components/pro-crud/ProCrudPage.vue`      | 修改 | 排序变化接入 `crud.onSortChange`，分页逻辑不变                                                                     |
| `src/components/pro-search/ProSearch.vue`      | 修改 | `onFinish` 调用 `normalizeSearch`（或由页面调用）                                                                  |
| `src/components/pro-controls/FormUpload.vue`   | 修改 | `customRequest` 走统一传输层，禁止 `thumbUrl` 回写                                                                 |
| `vite.config.ts`                               | 修改 | API proxy + mock 开关 + 环境变量                                                                                   |
| `docs/api-integration-design-v2-2026-11-26.md` | 新增 | 本文                                                                                                               |

## 附录 B：配置速查

| 能力     | 默认配置（mock）     | Spring 示例             | 特殊接口               |
| -------- | -------------------- | ----------------------- | ---------------------- |
| 分页     | `pageIndex/pageSize` | `page(0)/size`          | 函数覆盖               |
| 排序     | `sortTag/sortDir`    | `sort=field,desc`       | 函数覆盖               |
| 多值     | repeat               | repeat                  | 单请求 `arrayFormat`   |
| 区间     | `field=a&field=b`    | `fieldFrom/fieldTo`     | 函数覆盖               |
| 列表响应 | `rows/total`         | `content/totalElements` | 单请求 `paginate`      |
| 单对象   | `data`               | 裸对象                  | 单请求 `unwrap`        |
| 请求体   | JSON                 | JSON                    | 单请求 `bodyType`      |
| 错误     | `code !== 0`         | HTTP 状态 + 自定义体    | 单请求 `businessError` |

---

## 附录 C：与旧文档的对应关系

| 旧文档章节       | 本文处理                                |
| ---------------- | --------------------------------------- |
| 一、结论摘要     | 保留并更新证据（新增 POST/上传）        |
| 二、现状盘点     | 保留并压缩                              |
| 三、局限性       | 保留，拆成 GET/POST 两节                |
| 四、跨栈差异     | 保留总表与硬约束，压缩每栈细节          |
| 五、通用封装方案 | 重写为三层边界 + core 最小能力 + 逃生口 |
| 六、多后端适配层 | 收敛为一份配置 + 一个 preset + 函数口子 |
| 七、实施路线     | 保留阶段，交付物按收敛版调整            |
| 附录             | 文件清单与速查表同步收敛                |
