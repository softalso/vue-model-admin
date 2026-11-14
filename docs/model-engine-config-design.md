# 模型引擎「灵活配置」设计文档

> 状态：设计文档（未执行）。讨论稿整理于 2026-11，用于规划 `ModelCrudPage` 引擎从「纯字段派生」演进为「可配置覆盖」的能力清单与落地顺序。

---

## 1. 背景与目标

当前 8 张业务表共用 `src/components/model-crud/ModelCrudPage.vue` 引擎：`ModelDef.fields`（字段字典）经 `src/models/fields.ts` 的 kind 映射，**自动派生**出三处渲染——表格列（`toColumns`）、搜索区控件（`toSearchFields`）、新增/编辑表单控件。

这套模型的优点是「一份 schema → 三处一致」，但**没有用户级覆盖点**：

| 需求                                                | 现状                     |
| --------------------------------------------------- | ------------------------ |
| 某列表改名字/宽度/默认隐藏                          | ✅ schema 一处即可       |
| 某字段不进搜索 / 换控件                             | ✅ `searchable` / `kind` |
| 某列想要 `customRender` / 本地 `sorter` / `filters` | ❌ 做不到                |
| 搜索区加一个自定义控件（级联/树/远程搜索）          | ❌ 做不到                |
| 某张表想要一套完全独立的列定义                      | ❌ 做不到                |
| 默认分页大小 / 默认排序 / 初始查询条件              | ❌ 硬编码                |

**目标**：为「高频确定性需求」提供**集中配置覆盖**，为「每次渲染才由页面决定的特殊需求」提供 **Slot 口子**；缺省一律回退现有自动派生，四张已有表零改动。

---

## 2. 现状架构速览

```
src/components/model-crud/ModelCrudPage.vue   ← 引擎（唯一消费点）
   ├─ searchFields = toSearchFields(model.fields)   → ProSearch
   ├─ columns      = [dragsort?] + toColumns(fields) + [action?]  → ProTable
   ├─ bodyCell     = ModelCell 按 kind 渲染
   ├─ formFields   = fields.filter(editable) → a-modal 表单
   ├─ request      = api.list({ ...query, pageIndex, pageSize })
   └─ strict 删除/批删 经 api.* + modal.confirm
src/models/fields.ts     ← kind → 列/搜索/表单 三路映射（唯一类型边界）
src/models/types.ts      ← FieldDef / ModelDef（schema 类型）
src/models/*.ts          ← 8 张表的字段字典 + createModelApi 实例
src/api/model.ts         ← ModelApi：list/create/update/remove/batchRemove
```

引擎对 `ProCrudPage` 的透传属性目前只用了固定值（`page-size=10`、`scroll-y=480`、`bordered`、`show-column-settings`），没有从 `ModelDef` 取。

---

## 3. 设计原则

1. **配置围绕确定集**：有明确枚举集 / 宽窄两态 / 开关心态 → 做成集中配置（字段级或模型级）。
2. **Slot 围绕渲染判断**：「这一格渲染成什么」「这一行要不要显示某按钮」这类每次渲染都要决定的事 → 交给页面 Slot。
3. **缺省回退**：所有新增配置都可选；页面不提供时 == 现在行为，四张表零迁移。
4. **单点改动全局生效**：新配置先落到 `ModelDef`/`FieldDef` 类型，再在 `fields.ts`/引擎 computed 里读一次；想加新 kind 只扩 `FieldKind` 联合 + 映射。
5. **不破坏已有模型 schema**：全部新字段为可选，旧 schema 保持可读。

---

## 4. 配置候选清单

### 4.1 字段级（`FieldDef` 扩：成本极低，一处改全表生效）

```ts
interface FieldDef {
  // —— 已有 ——
  prop: string // 字段名 / 行 key / 表单 model key
  label: string // 表头 / 表单标签
  kind: FieldKind // text | longtext | number | money | percent
  //      | select | status | tag | boolean
  //      | date | datetime | avatar | image | json
  options?: ModelOption[] // select/status/tag 选项（可带 color）
  searchable?: boolean // 是否进搜索区（默认 true，媒体/嵌套强制 false）
  editable?: boolean // 是否进新增/编辑表单
  required?: boolean // 表单必填
  width?: number // 列宽（缺省按 kind 推）
  hidden?: boolean // 默认折叠列（列设置面板可重开）
  rows?: number // longtext textarea 行数

  // —— 建议新增（纯声明）——
  fixed?: 'left' | 'right' // 列固定：id 常驻左 / 操作列钉右
  sorter?: boolean // 本地表头排序：点击对当前页数据排序（antd 原生）
  filters?: ModelOption[] // 本地筛选：表头下拉（antd 原生，当前页过滤）
  rules?: Rule[] // 表单校验规则透传（pattern/长度/自定义），超越二元必填
  exportable?: boolean // 该列是否参与「导出 CSV」（配合模型级 export）
}
```

收益：`fixed` 是后台表格刚需；`sorter`/`filters` 把本地表格操作也收进声明层，无需再写 `columnOverrides`。

### 4.2 模型级（`ModelDef` 扩：成本低）

```ts
interface ModelDef {
  key: string
  title: string
  desc: string
  rowKey?: string // 默认 'id'
  fields: FieldDef[]
  editableModel?: boolean // logs 等只读表 false（默认 true）
  sortable?: boolean // 行拖拽排序（当前为纯本地重排）

  // —— 建议新增 ——
  /** 自定义搜索区：提供则完全替换自动派生（级联/树/远程搜索等） */
  searchFields?: SearchField[]
  /** 逐列覆盖：按 prop 提供原生 antd 列定义（customRender/sorter/filters/width…），缺省字段仍按 kind 自动派生 */
  columnOverrides?: Record<string, TableColumnType>
  /** 分页：默认每页条数与可选项（缺省 10 / [10,20,50,100]） */
  pageSize?: number
  pageSizeOptions?: number[]
  /** 进页面默认服务端排序：{ field: 'createdAt', order: 'desc' }（拼 sortTag/sortDir） */
  defaultSort?: { field: string; order: 'asc' | 'desc' }
  /** 进页面初始查询条件（如订单默认查「待支付」） */
  defaultQuery?: Record<string, unknown>
  /** 表格高度 / 固定表头 */
  scrollY?: string | number
  /** 是否勾选行（默认跟随 editableModel） */
  selectable?: boolean
  /** 操作列按钮集：{ key, label, danger?, hidden? }[]，默认 [编辑, 删除] 可扩展「查看/复制」 */
  rowActions?: RowActionDef[]
  /** 列显隐记忆的 localStorage key（多表/路由名冲突时必传） */
  columnStorageKey?: string
  /** 底部合计行：对指定列输出汇总（金额/数量） */
  summary?: Array<{ prop: string; render: (vals: number[]) => number }>
  /** 导出 CSV（true / 或配文件名） */
  export?: boolean | { filename?: string }
}
```

### 4.3 行为钩子（函数配置：成本中，最实用的一组）

```ts
interface ModelDef {
  // —— 建议新增（可选函数）——
  /** 请求前改写参数（默认平铺 { ?query, pageIndex, pageSize }） */
  transformParams?: (
    query: Record<string, unknown>,
    pageIndex: number,
    pageSize: number,
  ) => Record<string, unknown>
  /** 新建表单初始值（比静态 createDefaults 灵活） */
  createDefaultRow?: () => Record<string, unknown>
  /** 提交前加工 payload（格式化 / 级联字段 / 补默认值），返回最终提交体 */
  beforeSubmit?: (
    payload: Record<string, unknown>,
    editingId: number | null,
  ) => Record<string, unknown>
  /** 行操作回调：自定义 rowActions 的 onOk 需要写死逻辑时用（否则引擎内置编辑/删除） */
  onAction?: (action: string, record: Record<string, unknown>) => void
}
```

典型场景：订单新增时 `beforeSubmit` 里根据标题/数量补一个默认订单号；contacts 新增预填当前登录人公司。

### 4.4 引擎开 Slot / 留口子（成本中，最灵活，按需再开）

| Slot                            | 用途                                                                                               |
| ------------------------------- | -------------------------------------------------------------------------------------------------- |
| `#search-extra`                 | 搜索行尾部插入自定义控件（级联 / 树 / 远程搜索框），与自动派生搜索并存                             |
| `#cell` override                | 任意列完全自定义渲染：`<template #cell="{ column, record, default }">`，`default()` 回退 kind 渲染 |
| `#form-footer`                  | 弹窗底部自定义（「保存并继续」「重置」等）                                                         |
| `#toolbar-extra>`               | 工具栏右侧更多按钮（导出、刷新、导入…）                                                            |
| `#batch-actions`                | 批量区自定义动作（现在已有）                                                                       |
| `#detail` / `detail: true` 字段 | 行「查看详情」抽屉/弹窗：展示字段字典中 `detail: true` 的长文本、嵌套 JSON 字段                    |

注意事项：

- Slot 与「集中配置」的边界：`fixed`/`sorter`/`filters`/`summary` 是确定集 → 配置；而"单元格画成什么"是渲染决定 → `#cell` Slot。
- 引擎已向 `ProCrudPage` 透出 `toolbar` / `batch-actions` / `bodyCell`，新增 Slot 在其上叠加，互不破坏。

---

## 5. 落地顺序建议（按性价比分三梯队）

### 第一梯队（先做：解决最高频的「特殊渲染 / 特殊搜索 / 本地表格操作」）

1. `columnOverrides` + `searchFields` —— 特殊列渲染与特殊搜索
   - 改动点：`ModelDef` + `ModelCrudPage.vue` 两个 computed（提供即优先，缺省回退）
2. 字段级 `fixed` / `sorter` / `filters`
   - 改动点：`FieldDef` + `fields.ts toColumns` 里读（sorter/filters 直接透传给 antd 列定义，`fixed` 进列对象）

### 第二梯队（每个后台列表都想要的默认行为）

3. `pageSize` / `pageSizeOptions` —— 引擎取值从硬编码改为 `model.pageSize ?? 10`
4. `defaultSort` —— `buildParams` 里拼 `sortTag/sortDir`
5. `defaultQuery` —— `initialSearch` 注入 ProSearch

### 第三梯队（按需）

6. `beforeSubmit` / `createDefaultRow` —— 表单预填与提交加工
7. `selectable` / `rowActions` / `storageKey` —— 勾选、操作列、列显隐记忆
8. `summary` / `export` —— 合计行与导出
9. Slot 组（`#cell` / `#form-footer` / `#toolbar-extra` / `#detail`）

> 前三梯队互相独立，均可单发小步落地；均不破坏四张表现状。建议每梯队一个 commit（feat/model-crud）。

---

## 6. 相关文件索引

| 文件                                          | 角色                                            |
| --------------------------------------------- | ----------------------------------------------- |
| `src/components/model-crud/ModelCrudPage.vue` | 引擎（搜索/列/表单/操作的唯一消费点）           |
| `src/components/model-crud/ModelCell.vue`     | 单元格渲染（kind → 组件）                       |
| `src/models/fields.ts`                        | kind → 列/搜索/表单 三路映射                    |
| `src/models/types.ts`                         | `FieldDef` / `ModelDef`（schema 类型）          |
| `src/models/common.ts`                        | 公共字段工厂（id/status/status/gender/avatar…） |
| `src/models/index.ts`                         | 8 表注册表 + 导航顺序                           |
| `src/components/pro-crud/ProCrudPage.vue`     | 底层模板（搜索 + 表格 + useCrudTable）          |
| `src/components/pro-table/ProTable.vue`       | 表格（列显隐/拖宽/行排序/勾选）                 |
| `src/components/pro-search/ProSearch.vue`     | 搜索区（字段规则驱动）                          |
| `src/api/model.ts`                            | 模型统一 CRUD api                               |
| `src/api/http.ts`                             | axios 实例 / 拦截器                             |
| `mock/routes.ts`                              | mock 后端（过滤/排序/分页）                     |
