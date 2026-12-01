# 用例有效性巡检报告（2026-12）

- 执行时间：2026/12/1 20:08:00
- 巡检命令：`node scripts/test-audit.mjs`
- 数据来源：vitest unit + components + integration（含 coverage）

## 一、指标表

| 指标                           | 数值                                | 健康阈值                     | 结论 |
| ------------------------------ | ----------------------------------- | ---------------------------- | ---- |
| 用例总数                       | 508                                 | —                            | —    |
| 通过 / 失败 / 跳过             | 508 / 0 / 0                         | 失败 0                       | 达标 |
| 用例耗时合计                   | 54.70s                              | 单元 ≤ 5 分钟，集成 ≤ 8 分钟 | —    |
| 冗余率（同一用例块内重复断言） | 1.31%                               | ≤ 5%                         | 达标 |
| Flaky 率                       | 0.00%（样本 0，0 轮）               | ≤ 1%                         | 达标 |
| 零覆盖文件                     | 0                                   | 0                            | 达标 |
| 重复断言候选（跨用例同文本）   | 87 组；其中同用例块 16 行计入冗余率 | —                            | —    |

## 二、异常清单

### 2.1 耗时 Top 10

| #   | 文件                                         | 用例                                                                 | 耗时  |
| --- | -------------------------------------------- | -------------------------------------------------------------------- | ----- |
| 1   | tests/integration/users.edit-flow.spec.ts    | 列表筛选 → 分页 → 编辑 → 刷新：筛选条件与页码保持，新值回到当前页    | 3.35s |
| 2   | tests/integration/tasks.list-flow.spec.ts    | 分页 → 编辑 → 刷新：页码保持，修改写回当前页且请求参数一致           | 2.89s |
| 3   | tests/integration/orders.crud-flow.spec.ts   | 列表筛选 → 排序 → 单删 → 勾选清理：条件数组、排序与刷新链路一致      | 2.26s |
| 4   | tests/components/ProductsView.spec.ts        | ProductsView 模型接线 首屏加载商品列表并回填总数，渲染商品名称数据行 | 1.96s |
| 5   | tests/integration/products.list-flow.spec.ts | CQ-06 回归：品类远程选项进入搜索区，覆盖 schema 静态 options         | 1.88s |
| 6   | tests/integration/invoices.list-flow.spec.ts | 状态筛选 → 分页：单选与多选条件都能命中并保持                        | 1.86s |
| 7   | tests/integration/contacts.list-flow.spec.ts | 首屏加载客户列表，批删权限开启勾选列，手柄排序列存在                 | 1.74s |
| 8   | tests/integration/articles.list-flow.spec.ts | 首屏加载文章列表并回填总数，折叠列初始值来自 schema hidden           | 1.64s |
| 9   | tests/components/UsersView.spec.ts           | UsersView 模型接线 首屏加载用户列表并回填总数，渲染登录名数据行      | 1.60s |
| 10  | tests/integration/users.list-flow.spec.ts    | 列表加载成功：loading 出现后复位，渲染数据行并回填总数               | 1.57s |

### 2.2 Flaky 列表

_未发现带 `@flaky-watch` 标记的用例；按约定只对标记用例做多轮执行，本轮 flaky 率按 0 统计。_

### 2.3 零覆盖文件

_无零覆盖文件。_

### 2.4 重复断言候选（同文件同断言文本）

_候选需人工确认：跨用例的相同断言多为不同输入的场景化断言，不计入冗余率。_

| 文件                                           | 次数 | 断言                                                                                     | 行号                                |
| ---------------------------------------------- | ---- | ---------------------------------------------------------------------------------------- | ----------------------------------- |
| tests/components/ProTable.spec.ts              | 8    | `expect(headerCount(wrapper)).toBe(2)`                                                   | 61, 87, 94, 101, 110, 129, 176, 210 |
| tests/unit/retry.spec.ts                       | 7    | `expect(task).toHaveBeenCalledTimes(1)`                                                  | 78, 87, 98, 115, 119, 138, 142      |
| tests/unit/http.spec.ts                        | 5    | `await expect(`                                                                          | 178, 226, 240, 327, 341             |
| tests/unit/model.spec.ts                       | 4    | `expect(request).toHaveBeenLastCalledWith({`                                             | 85, 94, 102, 111                    |
| tests/unit/normalize.spec.ts                   | 4    | `expect(filters).toEqual([])`                                                            | 53, 59, 65, 77                      |
| tests/unit/options.spec.ts                     | 4    | `expect(loadedOptions(target)).toBeUndefined()`                                          | 33, 44, 101, 125                    |
| tests/unit/options.spec.ts                     | 4    | `expect(fetcher).toHaveBeenCalledTimes(1)`                                               | 47, 63, 85, 138                     |
| tests/unit/query.spec.ts                       | 4    | `expect(`                                                                                | 117, 129, 218, 221                  |
| tests/unit/useCrudTable.spec.ts                | 4    | `expect(table.selectedRowKeys.value).toEqual([])`                                        | 89, 111, 123, 220                   |
| tests/components/ProTable.spec.ts              | 3    | `expect(headerCount(wrapper)).toBe(3)`                                                   | 116, 154, 164                       |
| tests/integration/contacts.list-flow.spec.ts   | 3    | `await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 5000 })` | 100, 126, 161                       |
| tests/integration/contract/users.query.spec.ts | 3    | `expect(expected.length).toBeGreaterThan(0)`                                             | 108, 130, 154                       |
| tests/integration/contract/users.query.spec.ts | 3    | `expect(total).toBe(expected.length)`                                                    | 115, 137, 164                       |
| tests/integration/contract/users.query.spec.ts | 3    | `expect(sortedIds(rows)).toEqual(expected)`                                              | 116, 138, 165                       |
| tests/unit/fields.spec.ts                      | 3    | `expect(searchField).toMatchObject({`                                                    | 98, 151, 172                        |
| tests/unit/http.spec.ts                        | 3    | `await expect(client.request({ url: '/x', expected: 'list' })).resolves.toEqual({`       | 160, 181, 362                       |
| tests/unit/http.spec.ts                        | 3    | `await expect(client.request({ url: '/x', silent: true })).rejects.toMatchObject({`      | 202, 375, 384                       |
| tests/unit/http.spec.ts                        | 3    | `expect(seen).toHaveLength(0)`                                                           | 220, 234, 249                       |
| tests/unit/modelCrud.useModelCrud.spec.ts      | 3    | `expect(refresh).toHaveBeenCalledTimes(1)`                                               | 100, 120, 172                       |
| tests/unit/normalize.spec.ts                   | 3    | `expect(`                                                                                | 104, 114, 129                       |

_仅展示前 20 组，共 87 组。_

### 2.5 同用例块重复断言（计入冗余率）

| 文件                                       | 次数 | 断言                                                                                  | 行号             |
| ------------------------------------------ | ---- | ------------------------------------------------------------------------------------- | ---------------- |
| tests/unit/model.spec.ts                   | 4    | `expect(request).toHaveBeenLastCalledWith({`                                          | 85, 94, 102, 111 |
| tests/components/ModelFormField.spec.ts    | 2    | `(wrapper) => expect(wrapper.findComponent(InputNumber).exists()).toBe(true),`        | 40, 45           |
| tests/components/ModelFormModal.spec.ts    | 2    | `expect(renderStateOf(wrapper, 'city')?.props?.options).toEqual(optionsByProvince.B)` | 146, 151         |
| tests/components/ProSearch.spec.ts         | 2    | `expect(wrapper.findAll('.ant-form-item')).toHaveLength(6)`                           | 68, 76           |
| tests/components/ProSearch.spec.ts         | 2    | `expect(wrapper.vm.getValues()).toMatchObject({ name: 'first' })`                     | 119, 122         |
| tests/components/ProTable.spec.ts          | 2    | `expect(headerCount(wrapper)).toBe(2)`                                                | 94, 101          |
| tests/integration/orders.crud-flow.spec.ts | 2    | `expect(tableCrud.dataSource.value.map((row) => row.id)).toEqual([`                   | 246, 252         |
| tests/integration/tasks.list-flow.spec.ts  | 2    | `expect(tableCrud.pageIndex.value).toBe(2)`                                           | 122, 134         |
| tests/integration/users.edit-flow.spec.ts  | 2    | `expect(tableCrud.pageIndex.value).toBe(2)`                                           | 134, 148         |
| tests/integration/users.list-flow.spec.ts  | 2    | `expect(tableCrud.dataSource.value.map((row) => row.id)).toEqual([11, 12])`           | 186, 192         |
| tests/unit/query.spec.ts                   | 2    | `expect(`                                                                             | 218, 221         |
| tests/unit/retry.spec.ts                   | 2    | `expect(task).toHaveBeenCalledTimes(1)`                                               | 115, 119         |
| tests/unit/retry.spec.ts                   | 2    | `expect(task).toHaveBeenCalledTimes(1)`                                               | 138, 142         |
| tests/unit/theme.spec.ts                   | 2    | `expect(mode.darkMode.value).toBe('dark')`                                            | 62, 65           |

## 三、处置建议

- 冗余率 1.31% 在阈值内；2.5 的 16 行同块重复断言需人工确认，若同一执行步骤重复断言则保留其一。

## 四、首轮处置结论

- 失效用例：未发现（零覆盖文件 0，被测对象均仍存在）。
- 重复断言：跨用例候选 87 组属不同输入的场景化断言，不计冗余；同一用例块内 16 行经抽样确认多为同一用例不同步骤的校验，暂不删除，后续月份复核后再合并。
- Flaky：无 `@flaky-watch` 用例，本轮未触发多轮执行；出现疑似不稳定用例时按规范追加标记。
- 清理 PR：本轮无破坏性清理项，结论为「机制建立，无需清理」；后续月份指标超标时按 [testing-standards.md §十](./testing-standards.md#十用例失效判定t22) 处置。
