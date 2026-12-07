# vue3-ts-starter 项目系统性检查报告

- 检查日期：2026-11-24
- 检查范围：`src/`、`mock/`、`docs/`、构建与质量配置、依赖与 Git 状态
- 检查方式：全量代码阅读 + `vue-tsc` / ESLint / 生产构建 + 关键链路运行时探测 + Git 与依赖核查
- 适用前提：当前项目定位是「可运行的中后台模板 / 演示工程」。本报告把「模板演示可接受」与「生产可用」分开判断；标注为生产级风险的项，在模板直接对外部署时会升级为 P0。

> ⚠️ 文档状态（2026-12-02）：本文是 2026-11-24 的初次检查快照。CQ-01 ~ CQ-14、ENG-01/02/05/09/12 等条目已随迭代修复或关闭，具体进度见 §4.1、§7、§8.1 的进度说明；未关闭项（如 CQ-16、FT-02 导入导出、SEC-01/02/03）仍按表中描述跟踪。
>
> ✅ 进度（2026-12-04）：P0 #4「Mock API 无认证/授权」已关闭——权限码已进入菜单/路由/按钮/Mock 接口四层消费，方案与验收见 `docs/rbac/rbac-permission-closure-plan-2026-12-04.md`；AR-08 的 404 兜底与权限路由守卫均已就位。上传安全（SEC-03、R7）与 Cookie/CSRF（R9）仍按原文跟踪。

## 一、结论摘要

整体评价：**代码整洁度、类型约束和模板层设计明显高于普通脚手架，当前可以稳定运行和演示；但距离生产级仍有明显差距，主要集中在数据契约、编辑语义、上传安全、测试与 CI 五块。**

已验证通过的项：

- `npm run type-check` 通过
- `npm run lint` 通过
- `npm run build` 通过
- 未发现 `v-html` / `innerHTML` 等直接 DOM 注入点
- 模型引擎分层清晰，字段字典驱动的思路可扩展

最需要优先处理的问题：

| 排名 | 问题                                                               | 影响                                       | 级别           |
| ---- | ------------------------------------------------------------------ | ------------------------------------------ | -------------- |
| 1    | 数组查询参数被序列化为 `tags[]=x`，mock 只识别 `tags=x`            | 标签多选、日期区间等查询静默失效           | P0 / 严重      |
| 2    | 编辑时清空字段不会提交空值                                         | 用户无法删除已有内容，PATCH 合并后旧值残留 | P0 / 严重      |
| 3    | `FormUpload` 可能把 antd 生成的 `thumbUrl`（data URL）写回业务字段 | 数据库存 base64、URL 不可复用、JSON 膨胀   | P0 / 高        |
| 4    | Mock API 无认证/授权，权限只在前端按钮层                           | 一旦对外暴露，所有数据可被任意读写         | P0（对外部署） |
| 5    | 上传无大小/类型限制，SVG 同源直出，且 Upload 绕过 axios 鉴权头     | 存储型 XSS、内存 DoS、后续鉴权失效         | P0（启用上传） |
| 6    | 模型页列显隐受控值覆盖了 localStorage 记忆                         | 「列设置记忆」刷新后失效                   | P1 / 高        |
| 7    | 表头排序只排当前页，未接后端 `sortTag/sortDir`                     | 分页数据排序结果错误，用户被误导           | P1 / 高        |
| 8    | 没有任何自动化测试与 CI                                            | 回归风险高，重构无安全网                   | P1 / 高        |

如果只能先做五件事：

1. 修复数组查询参数序列化（CQ-01）。
2. 修复编辑清空字段的提交语义（CQ-02）。
3. 修复上传值序列化并加上传安全边界（CQ-03、SEC-03）。
4. 明确「模板 / 生产」边界：要么补齐认证与授权，要么在文档中强提示不可直接部署（SEC-01、SEC-02）。
5. 建立最小测试集与 CI 门禁（ENG-01、ENG-02）。

## 二、验证结果与证据

| 验证项              | 结果              | 说明                                                                                                        |
| ------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------- |
| 类型检查            | 通过              | `vue-tsc -b` 无错误                                                                                         |
| ESLint              | 通过              | `eslint .` 无错误                                                                                           |
| 生产构建            | 通过，有体积告警  | 最大 chunk `common-*.js` 682.82 kB（gzip 177.54 kB），超过 500 kB                                           |
| 构建产物            | 已代码分割        | 各模型页 1–4 kB，`table` 328.94 kB，`vue-i18n` 324.88 kB                                                    |
| 数组查询运行时探测  | **不匹配**        | `GET /api/users?tags=核心` 返回 total=17；`GET /api/users?tags[]=核心` 返回 total=26                        |
| Mock 数据版本库状态 | **已被 Git 跟踪** | `git ls-files mock/data` 返回 `orders.json`、`products.json`、`users.json`，`.gitignore` 只对未跟踪文件生效 |
| 测试 / CI           | **缺失**          | `package.json` 无 `test` 脚本，无测试框架依赖，无 `.github/` 工作流                                         |
| 依赖声明            | 存在幻影依赖      | 源码从 `@antdv-next/icons` 导入，但 `package.json` 未声明；`npm ls` 显示它是 `antdv-next` 的传递依赖        |

体积告警原文：

```text
(!) Some chunks are larger than 500 kB after minification.
dist/assets/common-3ppeGX4Y.js    682.82 kB │ gzip: 177.54 kB
dist/assets/table-D6ViOThD.js     328.94 kB │ gzip:  89.39 kB
dist/assets/vue-i18n-BAe1GORY.js  324.88 kB │ gzip: 114.75 kB
```

## 三、严重度与优先级定义

| 字段   | 取值 | 含义                                         |
| ------ | ---- | -------------------------------------------- |
| 严重度 | 严重 | 主流程错误、数据错误、可直接利用的安全问题   |
| 严重度 | 高   | 明显功能缺陷、重要数据不一致、生产环境高风险 |
| 严重度 | 中   | 边界场景、可维护性、体验或性能问题           |
| 严重度 | 低   | 代码整洁度、局部优化、长期改进               |
| 优先级 | P0   | 立即修复，建议阻断合并/发布                  |
| 优先级 | P1   | 当前迭代内修复，进入下一版发布前必须处理     |
| 优先级 | P2   | 近期规划，随功能迭代逐步处理                 |
| 优先级 | P3   | 长期优化，不阻塞发布                         |

## 四、代码质量问题

### 4.1 问题清单

| 编号  | 位置                                                                                                                                                      | 问题与影响                                                                                                                                                                                                                           | 严重度 | 优先级 |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | ------ |
| CQ-01 | `src/api/http.ts:39-42`、`src/api/http.ts:82-86`、`mock/routes.ts:236-266`                                                                                | axios 默认把数组序列化为 `tags[]=a&tags[]=b`，mock 用 `params.getAll('tags')` 读取，标签多选、日期区间、时间区间查询全部静默失效。运行时已验证：`tags=核心` 命中 17 条，`tags[]=核心` 返回全量 26 条。                               | 严重   | P0     |
| CQ-02 | `src/components/model-crud/useModelCrud.ts:229-250`                                                                                                       | 提交时过滤掉 `'' / undefined / null`。编辑态把文本、日期、文件清空后，字段从 payload 消失，后端 PATCH 合并后旧值仍然存在，用户无法真正清空字段。                                                                                     | 严重   | P0     |
| CQ-03 | `src/components/pro-controls/FormUpload.vue:146-156`、`:192-212`                                                                                          | 序列化时优先使用 `thumbUrl`。antd 在 picture/picture-card 模式会为本地图片生成 data URL 并写入 `thumbUrl`，当前实现存在把 base64 写进业务字段的高风险，导致数据库膨胀、其他端无法复用 URL。                                          | 高     | P0     |
| CQ-04 | `src/components/model-crud/useModelCrud.ts:157-158`、`src/components/model-crud/ModelCrudPage.vue:18-32`、`src/components/pro-table/ProTable.vue:230-239` | 模型页始终把 `column-hidden-keys` 作为受控值传入，初始值只来自 schema 的 `hidden`，并未读取 ProTable 的 localStorage。用户隐藏列后刷新页面，隐藏状态丢失，README 宣称的「列显隐记忆」在模型页实际失效。                              | 高     | P1     |
| CQ-05 | `src/components/pro-table/ProTable.vue:441-446`、`src/modules/products/model.ts:67,76,81`                                                                 | `columnProps.sorter: true` 只触发 antd 当前页本地排序；`onTableChange` 丢弃 sorter，`useCrudTable` 也没有 `sortTag/sortDir` 状态。服务端分页场景下，排序仅对当前页生效，跨页结果错误。                                               | 高     | P1     |
| CQ-06 | `src/models/fields.ts:97-109`、`src/components/model-crud/form/ModelFormField.vue:166-203`                                                                | 选项优先级实现不一致：`toSearchFields` 用 `base.options = field.options` 覆盖显式 `searchOptions.options`；`mergedFormProps` 又让 `formOptions.props.options` 压过远程统一源。商品分类的注释期望「远程结果覆盖静态」，实际静态优先。 | 中     | P1     |
| CQ-07 | `src/components/layout/useTabs.ts:27-46`                                                                                                                  | `[...tabs, newTab].slice(-MAX_TABS)` 在超过 12 个页签时会把固定首页一起淘汰，与「首页固定置顶、不可关闭」的约定冲突。                                                                                                                | 中     | P1     |
| CQ-08 | `src/components/model-crud/useModelCrud.ts:253-270`、`src/composables/useCrudTable.ts:210-226`、`src/components/pro-table/ProTable.vue:409-417`           | 单删后没有把被删 key 从勾选集移除；切换查询条件时 `search` 也不清空勾选。批量操作条可能显示过期数量，批量删除可能包含当前视图之外或已删除的记录。                                                                                    | 中     | P1     |
| CQ-09 | `src/composables/useCrudTable.ts:196-206`                                                                                                                 | 没有请求序号或取消机制。快速连续搜索/翻页时，先发的请求可能后返回并覆盖最新结果；`loading` 也会被较早完成的请求提前置为 false。                                                                                                      | 中     | P1     |
| CQ-10 | `src/components/model-crud/form/ModelFormModal.vue:144-171`                                                                                               | `effect` 使用 `watchEffect` 直接执行异步函数，没有取消/序号控制；快速切换省份等依赖字段时，级联请求可能乱序返回。`fieldStates` 在弹窗关闭后不清空，条件分支未调用 `setState` 时会残留上一次状态。                                    | 中     | P1     |
| CQ-11 | `src/components/pro-crud/ProCrudPage.vue:254-256`                                                                                                         | `void crud.load()` 没有 catch。列表请求失败时 axios 拦截器已提示，但 Promise rejection 仍会形成未处理拒绝；也没有重试/错误占位。                                                                                                     | 中     | P2     |
| CQ-12 | `src/components/pro-table/ProTable.vue:301-313`                                                                                                           | 列显隐防抖定时器没有在组件卸载时清理，极端情况下会在卸载后写一次 localStorage。                                                                                                                                                      | 低     | P3     |
| CQ-13 | `src/components/model-crud/cell/ModelCellValue.vue:121-140`、`:70-76`                                                                                     | 每个单元格注册 `watchEffect` 并可能对大对象执行 `JSON.stringify`；详情态直接渲染完整 JSON。大表格/大嵌套字段会产生不必要的计算和 DOM 体积。                                                                                          | 低     | P2     |
| CQ-14 | `src/components/model-crud/useModelCrud.ts:202,238`                                                                                                       | 用 `if (editingId.value)` 判断编辑态，主键为 `0` 或 `NaN` 时会被误判为新增。当前 id 从 1 开始，暂时不触发，但属于潜在边界错误。                                                                                                      | 低     | P3     |
| CQ-15 | `src/components/pro-search/ProSearch.vue:91,175-181`                                                                                                      | `initialValues` 只在初始化时合并，后续变化不会同步；`ProCrudPage` 重置时又调用了一次 `resetFields`，属于重复但无害。                                                                                                                 | 低     | P3     |
| CQ-16 | `src/modules/users/model.ts`、`src/modules/orders/model.ts`                                                                                               | CQ-05 已接通服务端排序，但 users / orders 模型均未声明 `columnProps.sorter`，页面表头没有排序入口。两个 P0/P1 模块的用户无法使用后端排序能力，T19 的 orders「排序」链路只能由表格状态驱动。                                          | 中     | P2     |

> 说明：本节表格为 2026-11-24 初次检查快照；修复进度见下方按日期追加的进度说明。
>
> 进度（2026-11-30）：CQ-14 已修复并补回归用例（T11：`editingId = 0` 走 update，`null` 走 create）。
>
> 进度（2026-12-01）：CQ-10 已修复（T15：effect 按次序号丢弃迟到 `setState`，关闭弹窗清空状态并停止监听），回归用例见 `tests/components/ModelFormModal.spec.ts`。CQ-06 表单侧「远程覆盖静态」已由 `tests/components/ModelFormField.spec.ts` 锁定；搜索侧保持现状。CQ-07 已修复（T16：首页固定置顶并占 1 个名额，其余只保留最近 `MAX_TABS - 1` 个），回归用例见 `tests/unit/useTabs.spec.ts`。
>
> 进度（2026-12-01，T19）：新增 CQ-16，由 users / orders 模块补测发现。经评审本轮只记录不修复，避免把补测 PR 扩大为功能改造；修复方案为在 `users.balance`、`orders.amount` 等列补 `columnProps.sorter`，并补页面入口用例。
>
> 进度（2026-12-01，T20）：CQ-05 / CQ-06 回归用例已补齐并可定位。
> CQ-05（products 服务端排序）：`tests/unit/products.model.spec.ts`「CQ-05 回归：售价 / 库存 / 销量声明列排序」+ `tests/integration/products.list-flow.spec.ts`「分类筛选 → 售价排序 → 跨页保持」。
> CQ-06（选项优先级）：`tests/unit/products.model.spec.ts` 的「CQ-06 回归」两条 + `tests/integration/products.list-flow.spec.ts`「CQ-06 回归：品类远程选项进入搜索区」。
>
> 进度（2026-12-02，全量复核）：CQ-01 / CQ-02 / CQ-03 已修复——数组查询由 `apiConfig.query.arrayFormat='repeat'` 编译，编辑态空值按 `normalizePayload(mode:'edit')` 显式提交，上传值只取服务端 `url`、`thumbUrl` 仅用于预览；CQ-04 已修复（T18 列显隐记忆）；CQ-09 已由 `useCrudTable.runSeq` 实现 latest-wins；CQ-12 已由 `ProTable` 卸载时清理防抖定时器修复。CQ-16 仍为已知缺口（users/orders 无排序入口），未在本轮修复。

### 4.2 P0/P1 重点修复方案

#### CQ-01 数组查询参数（P0）

根因在 axios 实例没有声明数组序列化策略，mock 侧按重复键读取。

建议修复：

```ts
// src/api/http.ts
const instance = axios.create({
  baseURL: '/api',
  timeout: 10_000,
  // 关键：数组序列化为重复键 tags=a&tags=b，
  // 与 mock/routes.ts 的 params.getAll(field) 对齐。
  paramsSerializer: { indexes: null },
})
```

验证结果（已在本机确认）：

```text
axios.getUri({ params: { tags: ['a', 'b'] } })                    // tags[]=a&tags[]=b（错误）
axios.getUri({ params: { tags: ['a', 'b'] }, paramsSerializer: { indexes: null } })
// tags=a&tags=b（正确）
```

验收标准：

- 标签多选查询发出的 URL 为 `tags=a&tags=b`。
- 日期区间查询发出的 URL 为 `birthDate=2020-01-01&birthDate=2021-01-01`。
- 集成测试覆盖「多选标签」「日期区间」「时间区间」三类查询。
- `GET /api/users?tags=核心` 与页面勾选「核心」后的结果总数一致。

备选方案：在 mock 侧同时兼容 `field` 与 `field[]`。但这会让前后端同时承担两种协议，不推荐作为唯一修复。

#### CQ-02 编辑清空字段（P0）

当前逻辑：

```ts
for (const field of formFields.value) {
  const v = formModel[field.prop]
  if (v !== '' && v !== undefined && v !== null) payload[field.prop] = v
}
```

建议按「新增 / 编辑」区分语义：

```ts
const isEdit = editingId.value !== null
const payload: Record<string, unknown> = {}

for (const field of formFields.value) {
  const v = formModel[field.prop]

  if (isEdit) {
    // 编辑态：空值必须显式提交，才能覆盖后端旧值。
    // 具体用 null 还是 '' 需与后端契约统一；mock 的 PATCH 合并可直接接受 null。
    payload[field.prop] = v === undefined ? null : v
  } else if (v !== '' && v !== undefined && v !== null) {
    // 新增态：空值不提交，交给服务端默认值。
    payload[field.prop] = v
  }
}
```

验收标准：

- 编辑用户，把「备注」清空后保存，重新打开详情为空。
- 编辑商品，移除附件后保存，重新打开无附件。
- 编辑日期字段，清空后保存，后端值为 `null` 而不是旧日期。
- 新增时未填写的可选字段仍然不提交，服务端默认值生效。

#### CQ-03 文件值序列化（P0）

问题代码位置：

```ts
const url = isImageUrl(f) && f.thumbUrl ? f.thumbUrl : (f.url as string)
```

`thumbUrl` 是展示用缩略图，可能是 antd 生成的 data URL；业务值必须只取上传接口返回的 URL。

建议修复：

```ts
function toFileItem(f: UploadFile): FileItem | undefined {
  // 只信任上传接口回填的真实 url；thumbUrl 仅用于展示，禁止入库。
  if (typeof f.url !== 'string' || !f.url) return undefined
  return {
    url: f.url,
    name: f.name,
    size: f.size,
    ext: f.url.includes('.') ? f.url.split('.').pop() : undefined,
  }
}
```

`currentValueOf` 与 `onUploadChange` 两处都要统一使用该函数；`thumbUrl` 只保留在 `fileList` 中供 `<img>` 预览。

验收标准：

- 上传图片后，业务值为 `/api/files/<hash>.<ext>`，不包含 `data:image/`。
- 刷新页面后图片仍可预览，其他客户端也能通过 URL 访问。
- `mock/data/*.json` 中不出现 base64 大字段。

#### CQ-04 列显隐记忆（P1）

模型页的受控值与 ProTable 的记忆逻辑冲突。建议二选一：

方案 A（推荐）：让模型页成为唯一状态源，初始化时读取与 ProTable 相同的 storage key。

```ts
// useModelCrud.ts
const storageKey = `pro-crud:column:${route.name}` // route 由调用方传入或由页面注入
const hiddenKeys = ref<string[]>(readHiddenKeys(storageKey, model.value.fields))
```

方案 B：模型页不传 `column-hidden-keys`，让 ProTable 自己维护 localStorage；页面只在需要批量重置时通过 ref 调 `resetColumnSettings`。

验收标准：

- 隐藏「余额」列后刷新，仍然隐藏。
- 新增字段默认显示。
- `fixedKeys` 中的操作列/拖拽列不可隐藏。

#### CQ-05 服务端排序（P1）

建议扩展 ProTable 与数据流，而不是让 `sorter: true` 只排当前页：

```ts
// ProTable.vue
const emit = defineEmits<{
  // ...
  sortChange: [sorter: { field?: string; order?: 'ascend' | 'descend' }]
}>()

function onTableChange(pagination, filters, sorter) {
  emit('sortChange', {
    field: typeof sorter.field === 'string' ? sorter.field : undefined,
    order: sorter.order,
  })
}
```

`ProCrudPage` / `useCrudTable` 增加 `sortTag/sortDir` 状态，`buildParams` 时拼入：

```ts
const params = {
  ...query,
  pageIndex,
  pageSize,
  ...(sortTag.value ? { sortTag: sortTag.value, sortDir: sortDir.value } : {}),
}
```

如果暂不实现，建议先移除模型里的 `sorter: true`，避免「点了排序只排当前页」的错误预期。

验收标准：

- 商品按售价排序时，请求包含 `sortTag=price&sortDir=asc|desc`。
- 跨页排序结果全局正确，而不是仅当前页。
- 排序状态与分页、搜索条件组合时行为稳定。

#### CQ-06 选项优先级（P1）

当前三处解析逻辑不一致，建议抽成一个唯一解析函数，并明确优先级后同时被 ProSearch / ModelFormField / ModelCellValue 使用。建议优先级：

```text
effect 动态 options（最高）
  > 层专属 request 已加载结果
  > formOptions.options / searchOptions.options（显式静态）
  > 字段级 optionsRequest 已加载结果
  > field.options（兜底静态）
```

同时修正 `toSearchFields` 的覆盖问题：

```ts
// 不要无条件覆盖显式 searchOptions.options
base.options ??= field.options ?? []
```

验收标准：

- 商品分类表单中，远程 `categories` 加载完成后，radio-group 选项来自远程结果。
- 搜索区显式 `searchOptions.options` 不被字段 `options` 覆盖。
- 表格标签、搜索下拉、表单选项三处展示一致。
- 增加一个覆盖优先级的单元测试矩阵。

#### CQ-07 页签上限（P1）

> 进度（2026-12-01）：已修复（T16），回归用例见 `tests/unit/useTabs.spec.ts`。

```ts
watch(
  () => route.fullPath,
  () => {
    const titleKey = route.meta?.titleKey
    if (!titleKey) return
    const key = route.path
    const rest = tabs.value.filter((t) => t.key !== HOME_TAB.key && t.key !== key)
    const next = [...rest, { key, titleKey }].slice(-(MAX_TABS - 1))
    tabs.value = [HOME_TAB, ...next]
  },
  { immediate: true },
)
```

验收标准：

- 连续打开 13 个以上页面，首页始终在第一项。
- 首页不可关闭，其余页签按上限淘汰最旧项。
- 关闭当前页后仍跳到相邻页。

#### CQ-08 勾选状态（P1）

> 进度（2026-11-30）：CQ-08 已修复（`search` 清空勾选 + 单删移除 key），回归用例见 T05 / T11。

- 单删成功后：从 `selectedRowKeys` 中移除该 key。
- 查询条件变化时：默认清空勾选；如确实需要保留，提供 `preserveSelectionOnSearch` 显式开关。
- 批量删除后：确认清空或只保留仍然存在的 key。

验收标准：

- 勾选 3 行，单删其中 1 行，批量条显示 2 项。
- 勾选后修改搜索条件，批量条不再包含旧结果中的行。
- 批量删除只影响当前勾选集合，不误删不可见记录。

#### CQ-09/CQ-10 竞态（P1）

`useCrudTable` 推荐最小改动：

```ts
let requestSeq = 0

async function run() {
  const seq = ++requestSeq
  loading.value = true
  try {
    const res = await request(buildParams())
    if (seq !== requestSeq) return // 丢弃过期结果
    const list = parseResponseImpl(res)
    dataSource.value = list.data
    total.value = list.limit
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}
```

`effect` 侧同样为每个字段维护运行序号，或在级联请求中使用 `AbortController`。`fieldStates` 在 `openCreate` / `openEdit` 时重置，避免跨弹窗残留。

验收标准：

- 快速连续切换分页，最终表格显示最后一次请求的数据。
- 快速切换省份，城市选项始终对应最后一次省份。
- 关闭再打开弹窗，字段显隐/禁用状态回到默认逻辑。

## 五、架构与设计问题

### 5.1 问题清单

| 编号  | 位置                                                                                                                                                          | 问题与影响                                                                                                                                                                                | 严重度 | 优先级 |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| AR-01 | `src/router/index.ts:8-83`、`src/components/layout/useMenu.ts:31-52`、`src/locales/zh-CN.ts:13-22`、`src/models/index.ts:23-43`                               | 数据表注册分散在路由、菜单、语言包、模型注册表四处；其中 `MODEL_BUNDLES` / `MODEL_KEYS` 实际未被消费。新增一张表至少要改 4 个文件，且容易出现路由有页面、菜单没入口或标题漏翻的情况。     | 中     | P1     |
| AR-02 | `src/api/model.ts:16-27`、`src/components/model-crud/useModelCrud.ts:187,202,238`                                                                             | `ModelApi<Row extends { id: number }>`、`editingId: number`、`remove(id: number)` 把主键写死为数字 id；`ModelDef.rowKey` 虽然可配置，但引擎无法支持 UUID/字符串主键。                     | 中     | P1     |
| AR-03 | `src/api/types.ts:1-13`、`mock/types.ts:1-182`                                                                                                                | 前端派生行类型与 mock 手写行类型双份维护，注释也承认「各维护一份、只保证形状一致」。字段增删时极易漂移，且没有 OpenAPI / schema 校验兜底。                                                | 中     | P2     |
| AR-04 | `src/models/types.ts:16-46`、`src/models/fields.ts`、`src/components/model-crud/form/ModelFormField.vue`、`src/components/model-crud/cell/ModelCellValue.vue` | 「新增一种字段类型只需扩一处」并不成立：实际要同时改 FieldKind、列/搜索映射、表单控件分支、单元格渲染，可能还要改 ModelFormModal 的布局与校验。扩展点分散。                               | 中     | P2     |
| AR-05 | `src/components/pro-table/ProTable.vue:1-471`                                                                                                                 | 列显隐、列宽、行拖拽、勾选、分页、工具栏全部集中在一个组件里，职责偏多；后续增加服务端排序/筛选、虚拟滚动、列固定配置时会继续膨胀。                                                       | 低     | P2     |
| AR-06 | `src/models/fields.ts:97-143`、`src/components/model-crud/form/ModelFormField.vue:158-203`                                                                    | 搜索区与表单各自维护一份 kind → 控件 / 选项解析逻辑，已经出现 CQ-06 这类不一致；长期会继续分叉。                                                                                          | 中     | P2     |
| AR-07 | `src/models/index.ts:23-43`、`src/models/types.ts:288`、`src/api/model.ts:9-13`、`src/api/types.ts:7`、`src/components/pro-controls/uploadValue.ts:94-102`    | 存在未使用代码/配置：`MODEL_BUNDLES`、`MODEL_KEYS`、`ModelDef.listPath`、`ModelQuery`、`RowStatus`、`resolvePreviewUrl`，以及 `useCrudTable` 的 `rowKey` 选项未被实际消费。增加理解成本。 | 低     | P2     |
| AR-08 | `src/router/index.ts:8-83`                                                                                                                                    | 没有 404 兜底路由，也没有基于权限的路由守卫；未知路径会渲染空内容区，越权用户可直接访问任意模型页。                                                                                       | 中     | P2     |
| AR-09 | `vite.config.ts:65`、`package.json:19`                                                                                                                        | mock 只在 `configureServer` 挂载，`vite preview` 不生效；预览生产构建时所有 `/api` 请求都会失败。                                                                                         | 中     | P2     |
| AR-10 | `src/modules/products/model.ts:9-12`、`mock/routes.ts:364-366`、`mock/seed.ts:145-146`                                                                        | 商品分类/品牌等枚举值在模型、mock 选项、种子数据中多处重复；改一处容易漏改，导致筛选项与行数据不一致。                                                                                    | 低     | P2     |
| AR-11 | `src/models/options.ts:22-41`                                                                                                                                 | `optionStore` 是全局 Map，key 由调用方保证唯一；不同模型使用同名 key 时会共享错误结果，缺少命名空间或 key 校验。                                                                          | 低     | P3     |

### 5.2 架构改进建议

1. **建立单一「表清单」manifest**：一个文件声明 `key / route / menu group / icon / titleKey / model / view`，由它生成路由、菜单、页签和语言 key。可以直接复用目前闲置的 `MODEL_BUNDLES`/`MODEL_KEYS`，或者删除它们并在文档中明确「新增表需改 4 处」。
2. **放宽主键类型**：把 `ModelApi`、`editingId`、删除接口统一到 `string | number`，让 `rowKey` 真正可用；这也会为后续接入真实后端（UUID 主键）留出空间。
3. **建立 API 契约层**：短期用 zod/valibot 定义行 schema，同时从 schema 派生 TS 类型和 mock 校验；长期由 OpenAPI 生成客户端。至少不要让 `mock/types.ts` 与前端类型继续手写漂移。
4. **把字段 kind 扩展收敛为渲染注册表**：`FieldKind → { column, search, form, cell }` 的映射表，避免每加一种类型改 4 个组件分支。当前模板规模下可以先不改，但应在文档中如实描述扩展成本。
5. **ProTable 拆分**：把列显隐、行拖拽、分页选择拆成 composable，ProTable 只负责组合与透传；这样服务端排序、列固定、虚拟滚动可以独立演进。
6. **明确「演示 / 生产」边界**：如果这个仓库要继续作为模板，建议在 README 顶部增加「安全边界」章节，明确 mock API、前端权限、localStorage token 都不是生产实现，避免使用者直接部署。

## 六、可改进的功能点

> 本节为 2026-11-24 初次检查快照；FT-02 导入/导出仍为占位提示，其余项按后续迭代推进。

| 编号  | 方向              | 现状与缺口                                                                                       | 建议                                                                            | 优先级 |
| ----- | ----------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- | ------ |
| FT-01 | 认证与登录        | 只有占位用户菜单，没有登录页、token 刷新、路由守卫                                               | 增加 `/login` 免壳路由、auth store、401 跳转、登出清理；与后端权限码对齐        | P1     |
| FT-02 | 导入/导出         | `permissions` 已声明 `import/export`，但按钮只提示「尚未接入」                                   | 明确导出范围（当前页/全部/勾选）、异步任务与文件格式；导入做字段映射与校验报告  | P1     |
| FT-03 | 服务端筛选/排序   | 后端已支持 `sortTag/sortDir`，前端只做当前页排序                                                 | 接入 CQ-05，并把筛选、排序、分页统一进 URL query，支持刷新还原                  | P1     |
| FT-04 | 表单体验          | 没有未保存离开确认、草稿、提交防重复                                                             | 增加 dirty 检测、关闭确认、提交中禁用所有入口、可选草稿                         | P2     |
| FT-05 | 文件能力          | 无大小/类型限制、无进度聚合、无孤儿文件清理、无 docx/xlsx 预览                                   | 先补大小/类型/进度/失败重试；孤儿文件由后端定时清理；预览能力按需分层           | P2     |
| FT-06 | 表格体验          | 缺刷新按钮、密度切换、错误重试、跨页全选、空状态引导                                             | 增加工具栏刷新/密度、错误占位与重试、`selectAll` 跨页语义说明                   | P2     |
| FT-07 | 详情体验          | 单列铺满，长 JSON 直接展开                                                                       | 支持字段分组、复制值、打印、长文本折叠/展开、JSON 树形查看                      | P2     |
| FT-08 | 国际化完整性      | 壳层已中英切换，但模型字段 label、选项、布尔「是/否」、上传按钮、About/Home 文案仍是中文或硬编码 | 为模型元数据增加 `labelKey/optionKey`，或明确「数据字典仅中文」并在 README 说明 | P2     |
| FT-09 | 可访问性          | 页签关闭用 `span` 点击、拖拽手柄是 `span`、图片缺少 alt                                          | 改为可聚焦按钮、补键盘操作与 ARIA、图片提供 alt/空 alt；为拖拽提供上移/下移按钮 | P2     |
| FT-10 | 移动端            | 左栏固定 64px 收起态，窄屏仍占位；表格横向滚动依赖 `max-content`                                 | 小屏改为抽屉/遮罩式菜单，表格增加横向滚动提示与列优先策略                       | P2     |
| FT-11 | 数字区间搜索      | 后端支持两个值的范围匹配，但搜索区数字/金额只有单输入框                                          | 增加 number-range 控件或 min/max 双输入，避免用户只能精确匹配                   | P2     |
| FT-12 | 列设置/排序持久化 | 列设置受 CQ-04 影响；行排序不持久化                                                              | 列设置按用户 + 表持久化；行排序如需持久化，增加 `sortIndex` 字段与保存接口      | P2     |
| FT-13 | 用户菜单          | 个人中心/偏好设置点击无反馈                                                                      | 至少补占位提示；接入登录后跳转真实页面                                          | P3     |
| FT-14 | 主题体验          | 左栏折叠状态不持久化，主题切换动画在部分浏览器降级                                               | 折叠状态写 localStorage；为不支持 View Transitions 的浏览器保留轻量过渡         | P3     |

## 七、安全隐患

> 说明：以下 SEC-01/02/03 在「仅本地开发、mock 数据」场景下是演示级风险；一旦把该模板部署到公网或接入真实数据，即升级为 P0。

| 编号   | 位置                                                                                                                     | 风险与影响                                                                                                                                                                                                                 | 严重度 | 优先级         |
| ------ | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------------- |
| SEC-01 | `mock/routes.ts:440-503`、`src/components/model-crud/useModelCrud.ts:102-119`、`src/models/types.ts:183-206`             | mock API 对所有 `/api/:table` 的增删改查完全开放，没有认证、授权、租户隔离和速率限制；`permissions` 只控制前端按钮，直接请求接口即可绕过。对外部署会导致全量数据可读写。                                                   | 严重   | P0（对外部署） |
| SEC-02 | `src/api/http.ts:44-49`、`index.html:1-25`                                                                               | token 存在 `localStorage`，且页面没有 CSP。任何 XSS（包括上传 SVG 直出）都可以读取 token 并调用 API；没有 HttpOnly Cookie / 短期 token / 刷新机制。                                                                        | 高     | P0（对外部署） |
| SEC-03 | `mock/files.ts:25-51,73-119,168-183`、`mock/routes.ts:169-211`、`src/components/pro-controls/FormUpload.vue:2-17,57-104` | 上传链路缺少大小限制、类型白名单、内容嗅探和鉴权；`parseMultipart` 把整个请求体读入内存；`.svg` 以 `image/svg+xml` 同源直出，可形成存储型 XSS；`a-upload` 使用独立 XHR，绕过 axios 拦截器，未来加了 token 也不会自动携带。 | 高     | P0（启用上传） |
| SEC-04 | `src/components/model-crud/cell/ModelCellValue.vue:27-39`                                                                | 文件/图片 URL 直接绑定到 `href` / `src`，没有协议白名单。若后端或手工编辑的 JSON 中出现 `javascript:` URL，点击文件链接会在同源执行脚本。                                                                                  | 中     | P1             |
| SEC-05 | `mock/routes.ts:309-330`、`src/components/model-crud/useModelCrud.ts:229-250`                                            | 服务端没有字段级 schema 校验、必填校验、长度/枚举校验和字段白名单；`create` 直接展开 payload，`update` 直接合并任意字段，存在 mass assignment 与脏数据风险。                                                               | 中     | P1             |
| SEC-06 | `.gitignore:38-39`、`mock/data/*.json`                                                                                   | `.gitignore` 忽略了 `mock/data/`，但已有 3 个 JSON 文件被 Git 跟踪；示例手机号、邮箱、余额等数据会随仓库分发，且运行时数据可能污染提交。                                                                                   | 中     | P1             |
| SEC-07 | `index.html`、部署配置                                                                                                   | 没有 CSP、`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy` 等安全头；SPA 部署后缺少兜底防线。                                                                                                                | 中     | P2             |
| SEC-08 | `.mcp.json:1-9`、`.claude/settings.local.json:1-8`                                                                       | `.mcp.json` 使用 `npx -y @antdv-next/cli` 未固定版本，项目设置又启用了全部项目 MCP server；供应链污染或误执行风险。                                                                                                        | 低     | P2             |
| SEC-09 | `mock/files.ts:158-191`                                                                                                  | `safeBase` 对 `..` 等特殊名没有最终路径归属校验；当前读取目录会报错而非泄露，但建议用 `resolve` 后确认仍在 `UPLOAD_DIR` 内。                                                                                               | 低     | P3             |
| SEC-10 | `mock/routes.ts:195-211`                                                                                                 | JSON 请求体没有大小限制，极端情况下可被大 body 消耗内存；文件上传同理。                                                                                                                                                    | 中     | P2             |

### 7.1 安全整改建议

1. **认证/授权边界**：真实后端必须做登录态校验、资源级权限校验和数据范围隔离；前端 `permissions` 只作为 UI 展示，不作为安全边界。若短期不接后端，README 必须显著标注「禁止公网部署」。
2. **token 策略**：优先 HttpOnly + Secure + SameSite Cookie；若必须用 Bearer，改为内存存储 + 刷新 token，并加 CSP 降低 XSS 收益。上传组件需要与 axios 共享鉴权头，建议用 `customRequest` 走统一请求实例，或显式传入 `headers`。
3. **上传加固**：
   - 前端：`accept`、`maxCount`、单文件大小、总大小、图片尺寸校验。
   - 服务端：`Content-Length` 上限、扩展名 + MIME 双重白名单、图片重编码（去除 SVG 脚本）、随机文件名、独立域名/对象存储、`Content-Disposition: attachment` 用于非图片。
   - 禁止把用户上传内容与主站同源直出；至少对 SVG/HTML 强制下载。
4. **URL 协议白名单**：所有来自数据的 `href/src` 统一经过 `safeUrl()`，只允许 `http:`、`https:`、同源相对路径和 `data:image/*`（仅图片），拒绝 `javascript:`、`vbscript:`、`file:`。
5. **服务端校验**：用 zod/valibot 或后端 DTO 做字段白名单、类型、长度、枚举、必填校验；`create` 忽略未知字段，`update` 只允许可编辑字段。
6. **安全头与数据**：部署层加 CSP、`nosniff`、`frame-ancestors`、`Referrer-Policy`；执行 `git rm --cached mock/data/*.json`，保留 `.gitignore`，避免示例数据继续入库。

## 八、工程化问题

> 本节为 2026-11-24 初次检查快照；ENG-01/02/05/09/12 的状态更新见 §8.1 末尾注记。

| 编号   | 位置                                                                         | 问题与影响                                                                                                                                                             | 严重度 | 优先级 |
| ------ | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| ENG-01 | `package.json:15-25`、仓库文件清单                                           | 没有任何测试脚本、测试框架或测试文件；`useCrudTable`、`useTabs`、`uploadValue`、`fields` 映射、mock 路由、模型 CRUD 全链路都没有回归保护。                             | 高     | P1     |
| ENG-02 | 仓库根目录                                                                   | 没有 CI 配置（无 `.github/workflows`）；lint、type-check、format:check、build 只靠本地钩子，PR 阶段没有统一门禁。                                                      | 高     | P1     |
| ENG-03 | `tsconfig.node.json:1-23`                                                    | 该工程没有 `strict: true`，也没有继承严格基础配置；`mock/` 和 `vite.config.ts` 处于非严格类型检查下，容易漏掉 null/undefined 错误。                                    | 中     | P1     |
| ENG-04 | `vite.config.ts:65`、`package.json:19`                                       | mock 只挂 dev server，`npm run preview` 无法使用；预览构建后所有请求 404/失败，容易误判为构建问题。                                                                    | 中     | P1     |
| ENG-05 | `package.json:26-36`、`src/components/pro-table/ProTable.vue:90` 等          | `@antdv-next/icons` 被 4 个文件直接导入，但未在 `dependencies` 声明，只靠 `antdv-next` 的传递依赖；上游升级或提升策略变化时构建会断。                                  | 中     | P1     |
| ENG-06 | 构建输出、`vite.config.ts:50-68`                                             | 最大 chunk 682 kB（gzip 177 kB），`vue-i18n` 325 kB，`table` 329 kB；没有 manualChunks、按需语言包或体积预算，首屏成本偏高。                                           | 中     | P2     |
| ENG-07 | `src/api/http.ts:39-42`、`src/components/pro-controls/FormUpload.vue:100`    | API baseURL 和上传地址硬编码为 `/api` / `/api/files`，没有 `.env.example` 或环境配置；多环境部署要改源码。                                                             | 中     | P2     |
| ENG-08 | `src/main.ts:12-17`                                                          | 没有 `app.config.errorHandler`、`window.onerror` / `unhandledrejection` 兜底，也没有错误上报；生产环境只能靠控制台。                                                   | 中     | P2     |
| ENG-09 | 已关闭（原 `docs/model-form-file.md` / `docs/model-form-linkage.md` 已移除） | 文档与实现漂移问题随文档清理关闭；`view` 权限注释已同步为「详情弹窗已实现」，文件字段实现以 `src/components/pro-controls/` 与 README 为准。                            | 中     | 已关闭 |
| ENG-10 | `package.json:60-66`                                                         | `lint-staged` 的 `*.vue` 同时命中两条规则，Prettier 可能执行两次；无 `packageManager` 字段，Node/npm 版本复现性不足；`browserslist` 与 Vite 构建 target 没有显式对齐。 | 低     | P3     |
| ENG-11 | 仓库                                                                         | 没有 `npm audit` / Dependabot / Renovate 等依赖安全扫描；锁文件使用镜像源，供应链风险缺少持续监控。                                                                    | 中     | P2     |
| ENG-12 | 仓库                                                                         | 没有可访问性、视觉回归或 E2E 检查；中后台关键路径（登录、CRUD、上传、权限）没有端到端保障。                                                                            | 中     | P2     |

### 8.1 最小工程化落地方案

> 以下为 2026-11-24 初次检查时的建议方案；当前已按 [测试体系建设路线图](./test-strategy-roadmap-2026-11-30.md) 落地，保留作历史参考。

#### 测试分层建议

| 层级            | 工具建议                                | 优先覆盖                                                                               |
| --------------- | --------------------------------------- | -------------------------------------------------------------------------------------- |
| 纯函数单测      | Vitest                                  | `uploadValue` 五种 valueMode、`fields` 的 kind→列/搜索映射、选项优先级、`useTabs` 上限 |
| Composable 单测 | Vitest + @vue/test-utils                | `useCrudTable` 请求竞态/分页/清空勾选、`useModelCrud` 新增/编辑 payload 语义           |
| Mock 路由集成   | Vitest + 直接调用 handler 或启动 server | 数组查询、分页、批删、只读表 405、上传下载                                             |
| E2E             | Playwright                              | 登录（接入后）、列表查询、编辑清空、上传、批量删除、语言/主题切换                      |

> 进度（2026-12-02）：E2E 已接入 Playwright（T22 前置），`users` / `orders` 两条链路为真实浏览器用例；ENG-12 的“无 E2E”部分已关闭，可访问性 / 视觉回归仍为后续项。
>
> 进度（2026-12-02）：ENG-01 / ENG-02 / ENG-05 已关闭——已建立 Vitest 四层测试体系与 CI 六 job 门禁；`@antdv-next/icons` 已列入 `dependencies`。ENG-09 涉及的 `docs/model-form-*.md` 已移除，源码注释与当前实现同步，条目关闭。

建议先写 6 个高杠杆用例：

1. 标签多选查询命中正确条数（CQ-01）。
2. 编辑清空备注/日期/文件后重新读取为空（CQ-02）。
3. 上传图片后值为 `/api/files/...`，不含 `data:`（CQ-03）。
4. 13 个页签后首页仍在（CQ-07）。
5. 快速翻页只保留最后一次结果（CQ-09）。
6. 选项优先级矩阵（CQ-06）。

#### CI 门禁示例

```yaml
name: ci

on:
  push:
  pull_request:

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npm run format:check
      - run: npm run type-check
      - run: npm run test -- --run
      - run: npm run build
```

验收标准：

- PR 必须通过 lint、format:check、type-check、test、build 才能合并。
- 至少覆盖上述 6 个高杠杆用例。
- CI 中执行 `npm audit --omit=dev` 或接入 Dependabot 告警。

#### 类型与配置加固

```json
// tsconfig.node.json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true
  }
}
```

如果一次打开 `noUncheckedIndexedAccess` 产生大量 mock 报错，可以先只开 `strict`，再逐步开启更严格选项。

#### 环境配置建议

```text
.env.example
VITE_API_BASE_URL=/api
VITE_UPLOAD_URL=/api/files
```

`src/api/http.ts` 与 `FormUpload.vue` 统一从环境配置读取，禁止在业务代码里散落硬编码地址。

#### 依赖治理

- 把 `@antdv-next/icons` 加入 `dependencies`，或统一改用 `@ant-design/icons-vue`，避免两套图标库同时进入产物。
- 在 `package.json` 增加 `packageManager` 字段，固定包管理器版本。
- 定期执行 `npm audit`，并对 antdv-next / vue-i18n / vite 等核心依赖设置升级观察。

## 九、实施路线图

> 以下为 2026-11-24 初次检查时的建议路线图；实际执行以 [测试体系建设路线图](./test-strategy-roadmap-2026-11-30.md) 与 [测试阶段总结](./archive/phase-summaries/test-phase-2026-11.md) 为准。

### 阶段 0：阻断性修复（P0）

- CQ-01：数组查询参数序列化。
- CQ-02：编辑态空值提交。
- CQ-03：文件值只存真实 URL。
- SEC-03：上传大小/类型/同源直出/鉴权整改。
- SEC-01/SEC-02：如果对外部署，先补认证、授权、token 与 CSP；如果不对外，README 加显著安全边界声明。
- 为以上修复补回归测试（至少 CQ-01/02/03）。

### 阶段 1：主流程与工程质量（P1）

- CQ-04：列显隐持久化。
- CQ-05：服务端排序接入或移除误导性 sorter。
- CQ-06：选项优先级统一。
- CQ-07：首页页签固定。
- CQ-08：勾选状态与查询/删除联动。
- CQ-09/CQ-10：请求与 effect 竞态。
- AR-01/AR-02：表清单与主键类型。
- SEC-04/SEC-05/SEC-06：URL 白名单、服务端校验、mock 数据移出版本库。
- ENG-01/02/03/04/05：测试、CI、mock strict、preview mock、图标依赖。
- FT-01/FT-02/FT-03：认证、导入导出、服务端筛选排序。

### 阶段 2：体验与性能（P2）

- FT-04 至 FT-12：表单 dirty、文件能力、表格体验、详情体验、i18n 完整性、可访问性、移动端、数字区间、持久化。
- CQ-11/13、AR-03/04/05/06/08/09、SEC-07/08/10、ENG-06/07/08/09/11/12。
- 建立体积预算与按需加载策略，补充错误监控。

### 阶段 3：长期优化（P3）

- CQ-12/14/15、AR-07/11、FT-13/14、SEC-09、ENG-10。
- 清理死代码、统一图标库、补充更细的可访问性与视觉回归。

## 十、回归验证清单

> 以下为初次检查时的回归清单，当前由 `tests/` 分层用例持续覆盖；未勾选不代表待办项，仅保留原始记录。

修复后建议按以下清单回归：

- [ ] 标签多选、日期区间、时间区间查询均生效，切换查询条件后结果正确。
- [ ] 编辑文本/日期/文件字段并清空，保存后重新打开为空。
- [ ] 上传图片/附件后，业务值为 `/api/files/...`，JSON 中无 `data:image/`。
- [ ] 隐藏列后刷新页面，隐藏状态保持；首页始终存在且不可关闭。
- [ ] 单删/批删/查询切换后，勾选数量与实际一致。
- [ ] 快速翻页/快速切换级联条件，最终显示最后一次请求结果。
- [ ] 服务端排序跨页正确，或排序能力未启用时不再出现可点击表头。
- [ ] 中英文切换后，壳层、表单提示、空状态、上传按钮等关键文案一致。
- [ ] 404、无权限、接口失败均有明确页面/提示，不出现空白或未处理 rejection。
- [ ] `npm run lint`、`npm run type-check`、`npm run test -- --run`、`npm run build` 全部通过。

## 十一、附：本次检查未覆盖的内容

- 未接入真实后端，无法验证真实接口契约、鉴权中间件、网关限流与数据权限。
- 未进行真实浏览器兼容性、性能压测、渗透测试与可访问性审计。
- 未评估业务层面的字段合理性与流程正确性，仅从代码与前端行为判断。
- 未对 `node_modules` 中第三方实现做完整安全审计；上传 `thumbUrl` 结论基于 antdv-next 当前实现的源码阅读与运行机制判断。

---

报告结论：**当前项目作为「Vue 3 中后台模板」质量良好，适合继续迭代和演示；但在数据正确性（CQ-01/02/03）、安全边界（SEC-01/02/03）和工程质量（ENG-01/02）上尚不具备直接生产部署条件。建议按阶段 0 → 1 → 2 的顺序推进，先把 P0 修复与回归测试落地，再扩展功能。**
