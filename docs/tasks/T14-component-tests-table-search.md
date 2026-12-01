# T14 表格与搜索组件用例

- 阶段：2（M3）
- 优先级：P1
- 依赖：T07

## 背景

`ProTable` 与 `ProSearch` 是全部业务页面的公共入口，但当前没有任何组件级用例，列显隐、分页排序事件、空值清洗等行为只能靠人工验证。

## 范围

- [x] `tests/components/ProTable.spec.ts`
  - [x] 列显隐记忆：写入 localStorage 后重新挂载仍生效
  - [x] 受控 `columnHiddenKeys` 与非受控分支的行为差异
  - [x] 分页 / 条数 / 排序事件上抛参数正确
  - [x] 勾选清空后表格状态同步
- [x] `tests/components/ProSearch.spec.ts`
  - [x] 7 种控件按字段 kind 渲染
  - [x] 折叠 / 展开、重置
  - [x] `pickFilled` 清洗：空白字符串与空数组不再提交（联动 T04）
  - [x] `initialValues` 仅在初始化时合并

## 交付标准

1. 两个组件各有不少于 8 条用例，全部在 jsdom 下通过。
2. 用例不依赖路由真实跳转，`useRoute` 用最小桩。
3. 断言 localStorage 内容而非 DOM 样式细节。
4. 单文件耗时 < 2s。

## 验证方式

```bash
pnpm exec vitest run tests/components/ProTable.spec.ts tests/components/ProSearch.spec.ts
```

## 文档同步

- 若发现 `ProSearch` 仍有本地判空实现残留，回写 T04 的完成说明。

## 风险

- antdv 表格的虚拟滚动 / 列设置在 jsdom 下可能不完整，必要时只断言 props 与事件，不断言布局。
- localStorage 需在 `beforeEach` 清空，避免跨用例污染。
