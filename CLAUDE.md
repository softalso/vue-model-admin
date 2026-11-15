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
- 跨目录引用统一用 `@/`,`@/c` 等别名，避免 `../../` 深链
- 业务数据对象类型就近定义（组件同级 interface / 模块内 types.ts）

### antdv-next

- 写组件前先 `antdv_info`、要示例先 `antdv_demo`、定制 `class`/`styles` 前先 `antdv_semantic`（见上方 MCP 说明），不要凭记忆猜 API

### 工程纪律

- 代码格式交给 ESLint + Prettier（husky 提交前自动跑），不在写码时手工排版
- 提交信息遵循 Conventional Commits（commitlint 已强制），subject 不要以大写开头
- **大部分情况下写完代码/功能后不要直接 git 提交**（不主动执行 `git add` / `git commit` / `git push`），除非用户明确指定提交；演示完改动后可主动展示 `git status` / `git diff` 供用户自行决定

## 目录结构约定

分层 + 模块化混合，分阶段演进：

- **当前结构**：8 张数据表已按表聚合——每张表一个 `src/modules/<表名>/`（表定义 `model.ts` 与页面 `<表名>View.vue` 同目录）；`src/models/` 只放模型引擎共享的类型 / kind 映射 / 字段工厂 / 注册表；`src/views/` 仅剩脚手架演示页。新业务代码按下方落点表放置
- **新增业务域**：同样建 `src/modules/<module>/`，该业务域私有的组件 / hooks / api / store / types / 页面同置模块目录内；顶层目录只保留跨模块共享代码
- 判定标准：一份 TS 属于某个业务域 → 放模块内；被 2+ 模块引用 → 提升到共享目录

| TS / 代码                                          | 位置                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 模块私有 api / hooks / store / types / 组件 / 页面 | `src/modules/<module>/`（如 `model.ts` 表定义 + `<表名>View.vue` 页面）              |
| 跨模块共享类型                                     | `src/types/`（根 `types/` 只放 unplugin 生成的 `.d.ts`，勿手改）                     |
| 跨模块共享 composables                             | `src/composables/`                                                                   |
| 后端接口 / 请求封装                                | `src/api/`（按资源分文件）                                                           |
| 模型引擎共享类型 / kind 映射 / 字段工厂 / 注册表   | `src/models/`（`types.ts` / `fields.ts` / `common.ts` / `index.ts`）                 |
| mock 后端                                          | `mock/`（`routes.ts` 接口、`db.ts` 读写、`seed.ts` 种子，数据在 `mock/data/*.json`） |
| 纯工具函数                                         | `src/utils/`                                                                         |
| 全局 store                                         | `src/stores/`                                                                        |
| 路由                                               | `src/router/`（业务域多了可按模块拆 `routes/<module>.ts` 再聚合）                    |
| 多语言                                             | `src/locales/`（key 按模块命名空间分层）                                             |
| 通用组件                                           | `src/components/`（模块私有组件放模块内）                                            |
