# T12 契约用例 T-01 ~ T-17

- 阶段：2（M3）
- 优先级：P0
- 依赖：T04、T09
- 关联决策：`toWire` 非法数字返回 `null`、空白 trim 判空

## 背景

需要锁住「前端序列化 ↔ mock 解析」的完整链路，避免 `tags[]` 类跨层错配再次发生。契约用例必须复用真实 `mock/routes.ts`，不得用 MSW 手写 handler 替代。

## 范围

- [ ] `tests/integration/contract/` 下按实体建文件（users / orders / files）
- [ ] 用例清单
  - [ ] T-01 多选标签：`tags=a&tags=b`，断言精确 id 集合
  - [ ] T-02 日期 / 数字区间：仅返回区间内
  - [ ] T-03 分页：`pageIndex/pageSize` 生效
  - [ ] T-04 排序：`sortTag/sortDir` 跨页顺序正确
  - [ ] T-07 新增：JSON + Content-Type，返回新 id
  - [ ] T-08 编辑清空：body 含 `''`/`null`/`[]`，回读为空
  - [ ] T-09 单删：列表刷新后不存在
  - [ ] T-10 批量删除：`ids=1,2,3` 与 repeat 两种格式
  - [ ] T-17 204 / 空响应：不报错，回空页
- [ ] 编号缺口裁决：T-05、T-06、T-11 ~ T-16 补齐场景或标注「本期不做 + 原因」
- [ ] 边界补测（并入本任务）
  - [ ] `errors`：401/403/409/429 无 `Retry-After`、422、`null/undefined` 入参
  - [ ] `http`：`responseType: blob`、multipart 不覆写 Content-Type、`cancelKey` 联动
  - [ ] `normalize`：未知字段被丢弃、`undefined`、非法数字
  - [ ] `conditionList`：`ne/gt/lt/lte`
  - [ ] `uploadValue`：`urls-array` / `prefixed` 非空、`files` 形态
  - [ ] `fields`：`statusColor(false)`、`toColumns` 的 hidden 与特殊 kind
  - [ ] `notifyError`（jsdom）：同一文案 1.5s 内只提示一次，`canceled` 静默

## 交付标准

1. 契约用例确定性执行：连跑两次结果一致，`mock/data` 零改动。
2. 失败信息能区分「前端编码错误」与「mock 解析错误」。
3. T 编号缺口在文件头注释中逐条说明，无悬空编号。
4. 新增用例不少于 25 条，全部通过。

## 验证方式

```bash
$env:MOCK_DELAY="0"; pnpm exec vitest run tests/integration/contract
```

## 文档同步

- 路线图 §4.5.2 的 T 清单中，缺口项补上裁决结果。

## 风险

- 契约用例依赖真实 mock 实现，mock 自身缺陷会表现为「用例失败但前端无错」，需要在断言失败信息中标注请求与响应原文。
- `toWire` 返回 `null` 后，区间 / 多选条件可能产生空条件，需在 T04 的断言基础上再验证一次。
