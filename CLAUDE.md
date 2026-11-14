<!-- antdv-next-cli setup start -->

## Antdv Next CLI MCP

在本仓库编写 Antdv Next 组件代码前，请优先使用已配置的 `antdv` MCP server 查询 API，不要凭记忆猜测：

- 用 `antdv_info` 查组件 props / 事件 / slot、默认值、常用 props 及原生 HTML 元素提示。
- 需要完整的组件 API 文档时用 `antdv_doc`。
- 生成不平凡的用法示例前，先用 `antdv_demo` 获取官方 demo 作起点。
- 主题、token 与设计语言相关工作用 `antdv_token` 和 `antdv_next_md`。
- 自定义 `class` 或 `styles` slot 时用 `antdv_semantic`。

CLI 兜底指南与项目本地 agent 指令见已安装的技能 `.\.claude\skills\antdv\SKILL.md`。

<!-- antdv-next-cli setup end -->

## 本地访问

在访问本地服务时请使用Bash 工具，因为claude受 WebFetch 的 SSRF 防护限制

## 全局规则

- 除非用户明确指定，所有输出一律使用中文。

## 编码规范（Vue / TS）

### SFC 结构

- 单文件组件顶层块顺序固定为 `<template>` → `<script setup lang="ts">` → `<style>`（eslint `vue/block-order` 已强制）
- 用到 `<style>` 必须加 `scoped`；全局样式只允许出现在 App.vue / src/style.css

### Vue 组件

- 一律用 `<script setup lang="ts">` 组合式写法（Pinia store 保持现有 options 风格即可）
- 模板里出现的组件/API 全部来自自动导入：antdv 用 `a-` 前缀；**禁止**在业务文件中手写 `import { ref } from 'vue'`、`import Button from 'antdv-next'` 这类语句（unplugin-auto-import / unplugin-vue-components 已接管）
- 所有用户可见文案必须走 `t()` + `src/locales/`，禁止在模板/脚本里硬编码中英文
- 样式优先用 Tailwind 工具类或 antd token 工具类（`text-ant-*`、`bg-ant-*`）；自定义样式放 `<style scoped>`
- 跨组件共享状态走 Pinia；非组件环境（store / 工具函数）弹 message/notification/modal 走 `useApp()` 全局单例，不直接调静态 API

### TypeScript

- 遵守 `erasableSyntaxOnly`：禁止 enum、参数属性、namespace，用联合类型与普通 class
- 对象形状用 `interface`；禁止 `any`，需要逃逸时用 `unknown` + 类型窄化
- 跨目录引用统一用 `@/` 别名，避免 `../../` 深链
- 业务数据对象类型就近定义（组件同级 interface / 模块内 types.ts）

### antdv-next

- 写组件前先 `antdv_info`、要示例先 `antdv_demo`、定制 `class`/`styles` 前先 `antdv_semantic`（见上方 MCP 说明），不要凭记忆猜 API

### 工程纪律

- 代码格式交给 ESLint + Prettier（husky 提交前自动跑），不在写码时手工排版
- 提交信息遵循 Conventional Commits（commitlint 已强制），subject 不要以大写开头
- 提交前保证 `npm run type-check`（vue-tsc）通过
- **大部分情况下写完代码/功能后不要直接 git 提交**（不主动执行 `git add` / `git commit` / `git push`），除非用户明确指定提交；演示完改动后可主动展示 `git status` / `git diff` 供用户自行决定

### CRUD 模板体系（pro-*）

- `ProCrudPage` / `ProSearch` / `ProTable` / `useCrudTable` 组成整页模板切片，页面接入只需提供三样：`fields`（查询字段规则）、`columns`（列定义）、`request`（请求函数）；未声明属性经 `$attrs` 透传到 `a-table`。
- **换后端零改动**：出参拼接与回包解析在页面配 `buildParams` / `parseResponse`，模板组件内部不改。默认契约 `{ ...查询条件, page: { pageIndex, pageSize } }` → `{ data, limit }`；默认回包白名单探测 `data` / `rows` / `list` + `limit` / `total` / `count`。
- 新增模板功能放**底层组件**（ProTable 的列操作、useCrudTable 的数据流），ProCrudPage 靠透传覆盖，别在页面层叠模板逻辑。
- 列显隐记忆 key 默认 `pro-crud:column:{routeName}`；同页多表或路由名取不到时页面必须传 `columnVisibilitySettings.storageKey` 区分。
- 行排序属**业务动作**：ProTable 只负责重排展示 + 抛 `rowSort` 事件，持久化（调后端排序接口）由页面在事件回调里决定，不在模板层落库。
- 演示与 mock 走 `src/views/CrudDemoView.vue` + `src/mock/`（四份不同形态后端演示适配器）；真实接口请求放 `src/api/`（按资源分文件），mock 仅用于演示。

## 目录结构约定

分层 + 模块化混合，分阶段演进：

- **当前体量（小）**：沿用现有 `src/views`、`src/components`、`src/composables`、`src/stores`，新代码按下方落点表放置
- **业务域成型后**：新增 `src/modules/<module>/`，该业务域私有的组件 / hooks / api / store / types 同置模块目录内；顶层目录只保留跨模块共享代码
- 判定标准：一份 TS 属于某个业务域 → 放模块内；被 2+ 模块引用 → 提升到共享目录

| TS / 代码                                   | 位置                                                                              |
| ------------------------------------------- | --------------------------------------------------------------------------------- |
| 模块私有 api / hooks / store / types / 组件 | `src/modules/<module>/`（模块内 `api.ts` / `hooks.ts` / `store.ts` / `types.ts`） |
| 跨模块共享类型                              | `src/types/`（根 `types/` 只放 unplugin 生成的 `.d.ts`，勿手改）                  |
| 跨模块共享 composables                      | `src/composables/`                                                                |
| 后端接口 / 请求封装                         | `src/api/`（按资源分文件）                                                        |
| 纯工具函数                                  | `src/utils/`                                                                      |
| 全局 store                                  | `src/stores/`                                                                     |
| 路由                                        | `src/router/`（业务域多了可按模块拆 `routes/<module>.ts` 再聚合）                 |
| 多语言                                      | `src/locales/`（key 按模块命名空间分层）                                          |
| 通用组件                                    | `src/components/`（模块私有组件放模块内）                                         |
