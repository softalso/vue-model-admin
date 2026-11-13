# CRUD 模板 · 第二轮需求设计

> 针对 `ProCrudPage` / `ProSearch` / `ProTable` / `useCrudTable` 模板体系的第二轮迭代。
> 当前基线：dev 分支 `0209980`（ProCrudPage + 四种搜索字段 + 属性全量透传已就绪）。
> 状态：**待逐条决策**。每项下面都列出了「待拍板问题」，方案确认后再开工。

---

## 总览

| #   | 需求           | 目标                      | 心智负担          | 依赖后端约定             |
| --- | -------------- | ------------------------- | ----------------- | ------------------------ |
| 1   | 列显隐         | 显示/隐藏列弹窗 + 记忆    | 中                | 无                       |
| 2   | request 适配器 | 换后端零改动接入          | 低（默认值=现状） | 有（分页抽参、返回解析） |
| 3   | sorter 透传    | 服务端排序/筛选事件可消费 | 低                | 有（排序参数形状）       |

**建议实施顺序**：① 列显隐 → ② request 适配器 → ③ sorter 透传
（① 视觉直观、② 复用面最广、③ 最轻但依赖你对后端约定的确认）

---

## 需求一：列显隐（显示字段设置）

### 现状

- `ProCrudPage` 的列由外部 `<ProCrudPage :columns>` 传入，`ProTable` 原样透传给 `a-table`。
- 列是「纯展示」：总列数 = 传入列数，用户无法自定义显示哪些列。

参考项目 `knorr_portal` 的做法：`dragger-table` 的 `onChangeColumns` + `checkcolumns.vue` 弹窗，用 CheckboxGroup 勾选列 key，支持全选/半选，localStorage 按路由名记忆。

### 目标

表格加"显示字段"按钮 → 弹窗 → 复选框勾选显示/隐藏哪些列 → 记住用户选择（刷新保留）。

### 设计草案

作用域：能力放 **`ProTable` 底层**，`ProCrudPage` 透传（与 `$attrs` 透传策略一致，页面层也直接可用）。

```
ProTable 新增可选 prop：
  columnSettings?: {
    storageKey?: string    // 本地记忆 key（默认用当前路由名）
    fixedKeys?: string[]   // 不可隐藏的列 key（如「操作」列）
  }
  showColumnSettings?: boolean  // 是否渲染「显示字段」按钮

内部逻辑：
  visibleKeys = ref<string[]>(初始化自 storage 或全部列 key)
  effectiveColumns = computed(() => columns 过滤掉被隐藏的列)
  #toolbar：渲染「显示字段」按钮
  #modal：CheckboxGroup + 全选/半选 + 确定/取消
  watch(visibleKeys) → 写 storage
```

### 待拍板问题

1. **记忆方式**：要不要 localStorage 按路由持久化？
   - 参考项目是（刷新保持），但长期看可能有「某列被藏了却找不到入口」的困惑。
   - 备选：默认不持久化，只存当前会话。
2. **作用域**：放 `ProTable`（低层，所有用它的地方都能用）还是 `ProCrudPage`（整页模板专用）？
   - 我倾向 ProTable，理由：能力下移、复用面广，ProCrudPage 通过 `$attrs` 或显式 prop 顺带透传。
3. **列顺序拖拽**：要不要这轮一起做？
   - 参考项目有拖拽排序（HTML5 drag + storage），但复杂度约 +35%。
   - 我建议**这轮只做显隐**，拖拽留到有真实需求再加。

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

## 决策清单（汇总三块的待拍板项）

- [ ] 需求一：是否 localStorage 记忆？（Y/N）
- [ ] 需求一：作用域放 ProTable 还是 ProCrudPage？
- [ ] 需求一：列顺序拖拽这轮做不做？
- [ ] 需求二：默认出参形状保持现状？（Y/N）
- [ ] 需求三：服务端排序参数形状？（平铺 / 嵌套 / 数组）
- [ ] 需求三：筛选状态是否一并透传？（Y/N）
- [ ] 整体：三块是否全做？实施顺序是否按 ①→②→③？

---

_生成时间：2026-11-13_
