# CRUD 模板 · 第二轮需求设计

> 针对 `ProCrudPage` / `ProSearch` / `ProTable` / `useCrudTable` 模板体系的第二轮迭代。
> 当前基线：dev 分支 `0209980`（ProCrudPage + 四种搜索字段 + 属性全量透传已就绪）。
> 状态：**需求一已定案 ✓ / 需求二、三待逐条决策**。已定案部分按下列「设计定案」开工；未定案部分仍列「待拍板问题」。

---

## 总览

| #   | 需求           | 目标                       | 心智负担          | 依赖后端约定             | 状态    |
| --- | -------------- | -------------------------- | ----------------- | ------------------------ | ------- |
| 1a  | 列显隐         | 下拉勾选显示/隐藏列 + 记忆 | 中                | 无                       | ✅ 定案 |
| 1b  | 行排序         | 拖行/拖手柄调整行顺序      | 低（HTML5 DnD）   | 否（重排不落库，交页面） | ✅ 定案 |
| 1c  | 列宽调整       | resizable 拖列宽 + 记忆    | 低（1.5.5+ 自带） | 无                       | ✅ 定案 |
| 2   | request 适配器 | 换后端零改动接入           | 低（默认值=现状） | 有（分页抽参、返回解析） | ⏳ 待定 |
| 3   | sorter 透传    | 服务端排序/筛选事件可消费  | 低                | 有（排序参数形状）       | ⏳ 待定 |

**实施顺序**：① 需求一（1a → 1c → 1b，显隐为骨架，列宽/行排序后加）→ ② request 适配器 → ③ sorter 透传

---

## 需求一：表格自定义能力（列显隐 + 列宽 + 行排序）【已定案】

> 本需求扩为三块能力，全部落在 **`ProTable` 底层**，`ProCrudPage` 经既有 `$attrs` 透传零改动覆盖（页面层也直接可用）。
> 参考项目 `knorr_portal`：`dragger-table` 的 `onChangeColumns` + `checkcolumns.vue` 弹窗，CheckboxGroup 勾选列 key，localStorage 按路由名记忆 —— 交互形态在本需求中改为下拉，存储改为「隐藏集」。

### 1a · 列显隐（下拉勾选）

**目标**：表格工具栏提供「列设置」入口 → 下拉面板 → 复选框勾选显示/隐藏哪些列 → localStorage 记忆（刷新保留）。

**入口（定案：方案 A，放弃裸 select）**：

- `a-select` 是表单输入控件，心智是「选一个值」，与「列设置」这种**动作**语义错位，且 trigger 上无可展示的「值」，放在工具栏与按钮气质不符 → 弃用。
- 改用**普通按钮 + `a-popover`/`a-dropdown` 承载 checkbox 面板**：按钮符合工具栏动作语义，面板仍是用户要的「下拉 + checkbox 列名」形态。

```
[ ☰ 列设置 ▾ ]            ← 普通按钮（图形 + 文案），非 select
  ┌──────────────────────────────┐
  │ ☑ 姓名   ☑ 年龄   ☐ 地址  …  │   ← checkbox 列表，多选，勾选即生效（无需确定键）
  │ ──────────────────────────    │
  │ [恢复默认]     已隐藏 1 列     │   ← 一键还原 + 角标缓解「藏了找不到」
  └──────────────────────────────┘
```

**存储设计（定案：localStorage，存隐藏集）**：

- 存 **`hiddenKeys`（隐藏集）**而非可见集：新增列默认显示，不会因旧数据漏列。
- key：`columnSettings.storageKey ?? 'pro-crud:column:hidden:{routeName}'`；路由名取不到/同页多表时必须传 `storageKey` 区分。
- 持久化的心智是「用户偏好」，刷新保留；不担心「藏了找不到」——固定列不可隐藏 + 已隐藏角标兜底。

```
ProTable 新增可选 prop：
  showColumnSettings?: boolean  // 是否渲染「列设置」下拉（默认 false）
  columnSettings?: {
    storageKey?: string    // 本地记忆 key（默认用当前路由名）
    fixedKeys?: string[]   // 不可隐藏的列 key（如「操作」列）→ 面板中禁用
    resizable?: boolean    // 1c：是否启用列宽拖拽（默认 true）
  }
  v-model:columnHiddenKeys?: string[]   // 受控透出隐藏列（可选）

内部逻辑：
  hiddenKeys = ref<string[]>(初始化自 storage 或空集)
  effectiveColumns = computed(() => columns 过滤掉 hiddenKeys 命中的列)
  #toolbar：渲染「列设置」按钮（右侧最末，slot 之后）
  #popover：CheckboxGroup + 固定列禁用 + 恢复默认 + 已隐藏角标
  watch(hiddenKeys) → 写 storage
```

### 1b · 行排序（拖行 / 拖手柄）

**目标**：拖动行（或拖手柄）调整行顺序，即时重排展示。

**实现（定案：纯 HTML5 DnD + `onRow` 透传，零引库）**：

- antdv-next 的 `onRow` 返回对象**原样透传到 `<tr>`**，绑定原生 `dragstart/dragover/drop` 即可——组件自带能力，无需自定义拖拽库。与官方行排序 demo 同款。
- 两种模式由页面选：
  - **整行拖**：`onRow` 返回 `{ draggable: true, onDragstart, onDragover, onDrop }`（点行内任意处可拖）。
  - **手柄拖**：多设一列 `sort`，`bodyCell` 渲染可拖手柄（`::`），整行不 draggable，仅手柄可拖——适合「行不可误拖」场景。

```
ProTable 新增可选 prop：
  rowSortable?: boolean                 // 开启行拖拽排序
  rowSortByHandle?: boolean             // true=手柄模式（需页面配 sort 列）；默认 false=整行拖

事件：
  'rowSort': [params: { fromIndex: number; toIndex: number; sortedRows: Row[] }]
  // 内部 splice 重排展示数组，事件交给页面决定「调后端 / 存本地 / 忽略」

内部逻辑：
  dragKey = ref<RowKey | null>(null)
  onRow 注入 draggable + dragstart/dragover/drop → 从 fromIndex 移到 toIndex
  手柄模式：手柄在 bodyCell 中由页面渲染（drag-handle 样式属页面视觉，ProTable 不写死）
```

**边界（定案：不落 localStorage）**：行顺序变更通常是**业务动作**（需后端排序字段落库），ProTable 只负责「重排展示 + 抛事件」，持久化留给页面。与参考项目把排序也塞 storage 不同，刻意不越权。

### 1c · 列宽调整（resizable）

**目标**：拖表头边缘调整列宽，宽度记忆（刷新保留）。

**实现（定案：用 1.8.1 自带能力，顺手透传）**：

- `ColumnType.resizable?: boolean`（1.5.5+，`interface.d.ts:113`）开启列宽拖拽，松开触发表格 `resizeColumn` 事件 `(width, column, columnKey)`。
- 注意 1.8.1 机制：**resizable 只出代理线 + 事件，宽度是否生效需外部把 `width` 回写到 column**。故 ProTable 监听 `resizeColumn` → 回写对应列 `width` → 才真正落宽。

**存储**：列宽与显隐同对象一起持久化：

```
interface ColumnSettingsStorage {
  hiddenKeys: string[]                 // 1a
  columnWidths: Record<string, number> // 1c：columnKey -> width
}
```

初始化时把存过的 width 应用回 columns。

---

## 需求二：request 适配器（换后端零改动）

### 现状

`useCrudTable` 出参/回包形状是硬编码的，与 `knorr_portal` 后端约定绑定：

```ts
// 出参（params）
{ ...查询条件, page: { pageIndex, pageSize } }

// 回包（ListResult）
{ data: 行数组, limit: 总数 }
```

遇到分页平铺、页码从 0 起、`rows`/`total` 字段名的后端，页面只能在 `request` 函数里手工转换，模板能力帮不上忙。

### 目标

`useCrudTable` 增加**可选适配配置**，换后端时在页面一次配置即可，模板代码零改动。

### 设计草案

全部可选参数，**默认值 = 现状形状**（向后兼容，老代码不受影响）：

```ts
useCrudTable<Row>({
  request,
  // 自定义分页出参形状（默认如上——page 内嵌对象）
  buildPageParams?: (pageIndex: number, pageSize: number) => unknown,
  // 自定义响应解析（默认取 res.data / res.limit）
  parseResponse?: (res: unknown) => ListResult<Row>,
  // 页码从 0 起的后端（默认 false；true 时内部页码在 0 基与 1 基间转换）
  pageStartFromZero?: boolean,
})
```

### 待拍板问题

1. **默认出参形状**：保持现状（`page: { pageIndex, pageSize }` 内嵌对象）？
   - 这是 knorr_portal 的约定；若你的新后端普遍用平铺 `pageNum/pageSize`，可考虑改默认。
   - 我倾向：**保持现状为默认**，适配器只负责覆盖。
2. **适配器粒度**：要不要把「分页参数」和「查询条件」分开适配？
   - 例如某些后端要 `pageIndex` 平铺、某些要 `page` 嵌套。
   - 我看不必，`buildPageParams` 一个函数就能覆盖平铺/嵌套两种情况。

---

## 需求三：sorter 透传（服务端排序/筛选）

### 现状

`ProTable` 的 `@change` 只提取了 `current/pageSize`，**排序（sorter）与筛选（filters）被丢弃**：

```ts
function onTableChange(pager: TablePaginationConfig) {
  emit('change', pager?.current ?? 1, pager?.pageSize ?? ...)
  // sorter / filters 没有往外抛
}
```

目前表格排序只能用 antd 前端的 `column.sorter` 函数做本地排序，无法走服务端排序。

### 目标

- `ProTable` 把 sorter（以及筛选状态）抛出来，供页面消费；
- 页面可据此给后端发排序参数实现服务端排序。

### 设计草案

```
ProTable：
  @change 增加 sorter/filters 透传（保持 antd 原始对象形状，不重新包装）

useCrudTable：
  可选 sortable?: boolean —— 开启后自动把 sorter 并入查询参数，
  默认不开启（避免对老后端产生多余参数）
```

### 待拍板问题

1. **排序参数形状**：你的后端怎么收排序字段？
   - `sortField + sortOrder`（平铺）
   - `sort: { field, order }`（嵌套）——与 `page` 内嵌风格一致
   - 多列排序数组
   - 这决定默认写哪种，或干脆也走适配器。
2. **筛选要不要一起**：列 `filters` 的筛选状态是否也透传？
   - 排序 + 筛选在 antd 的 `@change` 事件里同源，一起抛成本几乎为零。

---

## 决策清单

### 需求一（已定案，2026-11-13 拍板）

- [x] 列显隐记忆：localStorage 持久化，**存「隐藏集」**（新增列默认显示）
- [x] 列显隐入口：**方案 A**——普通按钮 + a-popover/a-dropdown 承载 checkbox 面板（弃用裸 select）
- [x] 列显隐作用域：ProTable 底层，ProCrudPage 靠既有 $attrs 透传零改动
- [x] 列排序：**不做**（用户明确不需要，仅列显隐/行排序/列宽）
- [x] 行排序：本轮做，纯 HTML5 DnD + onRow 透传，零引库
- [x] 行排序模式：支持整行拖 / 手柄拖（手柄由页面 bodyCell 渲染）
- [x] 行排序持久化：**不落 localStorage**（属业务动作，ProTable 只重排+抛事件）
- [x] 列宽调整：用 1.8.1 `resizable` + `resizeColumn`，顺手透传
- [x] 列宽记忆：**进 localStorage**，与显隐同对象 `columnWidths`

### 需求二 / 需求三（待拍板）

- [ ] 需求二：默认出参形状保持现状？（Y/N）
- [ ] 需求三：服务端排序参数形状？（平铺 / 嵌套 / 数组）
- [ ] 需求三：筛选状态是否一并透传？（Y/N）
- [ ] 整体：需求二、三实施顺序（需求一定案后按 ②→③ 推进）

### 改动文件清单（需求一）

| 文件                                      | 改动                                                                               |
| ----------------------------------------- | ---------------------------------------------------------------------------------- |
| `src/components/pro-table/ProTable.vue`   | 列显隐下拉 + hiddenKeys 过滤 + resizable 注入/回写 + 行排序 onRow DnD + 工具栏按钮 |
| `src/components/pro-table/types.ts`       | `ColumnSettings` / `RowSortResult` / 存储结构类型                                  |
| `src/components/pro-crud/ProCrudPage.vue` | 基本不动（透传已覆盖），确认列的透传路径                                           |
| `src/locales/`                            | 「列设置 / 恢复默认 / 已隐藏 n 列」多语言 key                                      |
| `src/views/CrudDemoView.vue`              | 演示三件套（显隐 + 行排序 + 列宽）                                                 |

---

_生成时间：2026-11-13_
