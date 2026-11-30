# T15 表单、上传与页面组件用例

- 阶段：2（M3）
- 优先级：P1
- 依赖：T10、T14

## 背景

表单回填、提交禁用、级联请求竞态、上传值序列化与页面权限开关目前全部无组件级保护，其中上传值曾发生过 base64 写入业务字段的问题（CQ-03 已修）。

## 范围

- [ ] `tests/components/ModelFormModal.spec.ts`
  - [ ] 新增 / 编辑回填
  - [ ] 提交中禁用重复提交
  - [ ] 级联 effect 竞态：快速切换依赖字段只采用最后一次结果（CQ-10）
  - [ ] 关闭后残留状态清理
- [ ] `tests/components/ModelFormField.spec.ts`
  - [ ] 字段 kind 到控件映射
  - [ ] 选项优先级：远程结果覆盖静态（CQ-06）
- [ ] `tests/components/FormUpload.spec.ts`
  - [ ] `thumbUrl` 不回写业务值
  - [ ] 大小 / 类型白名单
  - [ ] 上传失败提示
- [ ] `tests/components/ModelCrudPage.spec.ts`
  - [ ] `canCreate` / 批量权限对按钮的开关
  - [ ] 工具栏插槽
  - [ ] 单删后勾选清理端到端验证（联动 T11）

## 交付标准

1. 四个组件合计不少于 20 条用例，全部通过。
2. 弹窗类断言以「props / 事件 / 调用参数」为主，不依赖 antdv 内部 DOM 结构。
3. 级联竞态用例能稳定复现旧实现的乱序覆盖（先在旧逻辑上验证会失败）。
4. 单文件耗时 < 3s。

## 验证方式

```bash
pnpm exec vitest run tests/components
```

## 文档同步

- 若 CQ-06 / CQ-10 的行为与文档描述不符，同步更新 `project-review-2026-11-24.md`。

## 风险

- `FormUpload` 依赖 File / FileReader，jsdom 支持有限，必要时用 `new File([...])` 并断言解析结果而非上传进度。
- 弹窗动画与 `nextTick` 时序敏感，统一用 `flushPromises` 后再断言。
