# vue3-ts-starter

开箱即用的 **Vue 3 + TypeScript + Vite** 工程模板，预置完整工程化与代码质量工具链，内置一套 CRUD 模板体系（ProCrudPage / ProSearch / ProTable / useCrudTable）。

## 技术栈

| 类别        | 工具                                                    | 配置                                       |
| ----------- | ------------------------------------------------------- | ------------------------------------------ |
| 框架        | Vue 3（`<script setup>` 组合式 API）                    | `package.json`                             |
| 构建        | Vite 8                                                  | `vite.config.ts`                           |
| 路由        | Vue Router 4                                            | `src/router/index.ts`                      |
| 语言        | TypeScript 6（严格）                                    | `tsconfig.app.json` / `tsconfig.node.json` |
| 状态管理    | Pinia 4（全局主题等）                                   | `src/stores/`                              |
| 多语言      | vue-i18n 11（`t()` 全量文案）                           | `src/locales/`                             |
| Lint        | ESLint 10 + eslint-plugin-vue + typescript-eslint       | `eslint.config.js`                         |
| 格式化      | Prettier 3                                              | `.prettierrc.json` / `.prettierignore`     |
| UI 组件库   | antdv-next（Ant Design Vue3，CSS-in-JS，`a-` 前缀）     | `src/App.vue` / `src/main.ts`              |
| Tailwind 桥 | @antdv-next/tailwind（antd 主题变量 → Tailwind 工具类） | `src/style.css` 的 `compat.css` 导入       |
| 原子化样式  | Tailwind CSS 4（Vite 插件，无 PostCSS 依赖）            | `src/style.css` 头部 `@import`             |
| 样式后处理  | PostCSS + Autoprefixer（browserslist 统一声明）         | `postcss.config.js`                        |
| 编辑器      | EditorConfig + VSCode 推荐扩展/保存时自动修复           | `.editorconfig` / `.vscode/`               |
| Git 提交    | Husky + Commitlint（Conventional Commits）+ lint-staged | `.husky/` / `commitlint.config.js`         |

## CRUD 模板体系

对应中后台最常见的「查询区 + 表格区」页面形态，提供一套规则驱动、零重复代码的模板切片：

| 组件 / 组合式函数 | 职责                                                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ProCrudPage`     | 整页模板切片：查询卡 + 表格卡双卡片布局，内部接通全链路（搜索→翻页→勾选→列设置）                                                                  |
| `ProSearch`       | 查询区表单：规则驱动渲染 7 种字段（input / select / date-range / cascader / tree-select / time / time-range），支持异步选项、折叠展开、栅格与校验 |
| `ProTable`        | 表格区：列显隐记忆 / 行拖拽排序 / 列宽拖拽 / 受控分页 / 受控勾选（跨页保留），`$attrs` 直通原生 a-table                                           |
| `useCrudTable`    | 数据流组合式函数：分页状态、查询/重置/翻页/刷新、勾选集、**request 适配器**（换后端零改动）                                                       |

### 页面接入

一个使用 `ProCrudPage` 的页面只需提供三样东西：查询字段规则、表格列定义、请求函数。

```vue
<ProCrudPage
  :fields="searchFields"
  :columns="columns"
  :request="fetchUserList"
  row-key="id"
  selectable
  show-column-settings
  column-resizable
  row-sortable
>
  <template #toolbar>
    <a-button type="primary">{{ t('user.add') }}</a-button>
  </template>
  <template #batch-actions="{ selectedKeys, clear }">
    <a-button danger @click="onBatchDelete(selectedKeys, clear)">{{ t('user.batchDelete') }}</a-button>
  </template>
  <template #bodyCell="{ column, record }"><!-- 单元格自定义渲染 --></template>
</ProCrudPage>
```

`ProCrudPage` 会把未声明的属性（`sticky` / `scroll` / `expandable` 等）透明透传给内部 `ProTable` → `a-table`，模板页在表格能力上与原生 antd Table 等价。

### 表格三件套（ProTable 内置）

- **列显隐记忆**：工具栏「☰ 列设置」下拉 → checkbox 勾选，localStorage 存**隐藏集**（新增列默认显示），防抖落盘。记忆 key 默认 `pro-crud:column:{routeName}`，同页多表/路由名取不到时需传 `storageKey` 区分；`fixedKeys` 声明的列（如「操作」列）不可隐藏；面板带全选/半选与「恢复默认」。
- **行拖拽排序**：`rowSortable` 开启整行拖；`rowSortByHandle` 开启手柄拖（页面自渲染 sort 列手柄 + `ref.tableRef.startRowDrag(record, $event)`）。基于原生 HTML5 DnD，零依赖。重排即时生效并触发 `rowSort` 事件（`{ fromIndex, toIndex, sortedRows }`），持久化交页面（调后端排序接口），模板不落库。
- **列宽拖拽**：`columnResizable` 为未声明 `resizable` 的列批量注入拖宽能力（antdv 原生代理线），列自身 `resizable: false` 等声明优先。

> 更细的 `ProSearch` 字段定义 / `ProTable` props/事件/expose 见 `src/components/pro-search/types.ts`、`src/components/pro-table/types.ts`、`src/composables/useCrudTable.ts`（均有 JSDoc），以代码为准。

### request 适配器（换后端零改动）

`useCrudTable` 出参/回包默认按 knorr_portal 约定：`{ ...查询条件, page: { pageIndex, pageSize } }` → `{ data, limit }`（服务端分页）。换后端时一次配置即可，模板代码零改动：

- **`buildParams`**：整体接管「查询条件 + 分页参数」拼接，可覆盖平铺 / 嵌套 / 页码基数等任何差异。
- **`parseResponse`**：默认白名单智能探测回包行组（`res` 本身 / `data` / `rows` / `list`）与总数（`limit` / `total` / `count`），严格按顺序取第一个类型正确的候选，绝不猜字段；包壳等特殊结构写自定义解析器。

### 演示页

`/demo/crud`（`src/views/CrudDemoView.vue`）用**四份不同形态的 mock 后端**演示适配器零改动接入：

| mock 数据源 | 出参分页形状                    | 回包形状                                      | 适配方式                    |
| ----------- | ------------------------------- | --------------------------------------------- | --------------------------- |
| `users`     | `page: { pageIndex, pageSize }` | `{ data, limit }`                             | 默认契约                    |
| `orders`    | `pageNum` / `pageSize` 平铺     | `{ rows, total }`                             | buildParams + 白名单探测    |
| `products`  | `page: { number, size }` 嵌套   | `{ list, count }`                             | buildParams + 白名单探测    |
| `contacts`  | `pageNum` / `pageSize` 平铺     | `{ code, result: { records, totalRecords } }` | buildParams + parseResponse |

mock 层在 `src/mock/`（`users.ts` / `orders.ts` / `products.ts` / `contacts.ts` + `common.ts`），仅模拟「网络延迟 + 分页取当前页」，真实项目由后端承担。

## 快速开始

```bash
npm install          # 安装依赖
npm run dev          # 开发服务器（默认 http://localhost:5173），访问 /demo/crud 查看 CRUD 模板演示
```

## 命令

| 命令                   | 说明                                  |
| ---------------------- | ------------------------------------- |
| `npm run dev`          | 启动开发服务器                        |
| `npm run build`        | 类型检查 + 生产构建（产物在 `dist/`） |
| `npm run preview`      | 本地预览生产构建                      |
| `npm run type-check`   | 仅运行 vue-tsc 类型检查               |
| `npm run lint`         | ESLint 全量检查                       |
| `npm run lint:fix`     | ESLint 检查并自动修复                 |
| `npm run format`       | Prettier 格式化全部                   |
| `npm run format:check` | Prettier 校验（CI 用）                |

## Git 提交规范

使用 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/)：

```
<type>(<scope>): <subject>

# 例：
feat(router): 新增用户中心路由
fix(style): 修正按钮在移动端的对齐
```

允许的 `type`：`feat` / `fix` / `docs` / `style` / `refactor` / `perf` / `test` / `build` / `ci` / `chore` / `revert` / `wip`

- **commit-msg 钩子**：提交信息不符合规范时，commitlint 会拒绝提交。
- **pre-commit 钩子**：lint-staged 只对暂存文件运行 ESLint 与 Prettier，失败即中断提交。

> 安装依赖后 `husky`（prepare 脚本）已自动注册 Git 钩子；若库目录被移动，重新执行 `npm install` 即可。

## 开发提示

- **antdv-next + Tailwind 官方桥**：`@antdv-next/tailwind` 会把 antd 的主题
  CSS 变量映射成 Tailwind v4 `@theme` 工具类。全部用**命名空间安全入口**
  `compat.css`（`src/style.css` 已导入），写 `bg-ant-primary`、
  `text-ant-primary`、`p-ant-lg` 这类类名（经典 `theme.css` 会被 antd 占用
  Tailwind 原生名 `bg-primary` 等，不推荐）。
- **⚠️ compat 类名以实际生成的为准**：官方文档示例里写的 `color-ant-primary`
  在 Tailwind v4 中**不存在**（Tailwind 没有 `color-*` 工具类）；文字颜色请用
  `text-ant-primary`、`text-ant-text-secondary`、`text-ant-text-light-solid`。
  判断方法：`--color-ant-<name>` 令牌存在，则 `bg-ant-<name>` /
  `text-ant-<name>` 自动可用；拿不准就 `grep '@utility' node_modules/@antdv-next/tailwind/compat.css`。
- **为什么没有 Vuetify 那类层冲突**：antdv-next 的样式是**无 `@layer` 的 CSS**
  （`dist/antd.css` 0 处 `@layer`），无层样式天然压过 Tailwind 的分层层，
  组件样式不会被 preflight 吃掉；但也意味着 **Tailwind utility 无法覆盖 antd
  组件内部样式**——改组件外观请走 `ConfigProvider` 主题 token 或 scoped CSS
  （`:deep()`），别在 antd 组件上用 Tailwind 类硬盖。
- **Tailwind 仍必须最先导入**（`src/main.ts` 顶部 `import './style.css'`），
  保证 Tailwind 的层优先级最低，antd 的 `reset.css` 后置引入。
- **按需引入（已配置）**：由 `unplugin-vue-components` + 自定义 resolver
  实现（`vite.config.ts`），模板里 `<a-button>` 自动 `import { Button } from
'antdv-next'`，组件样式由内部 cssinjs 自带，可被摇树。首包从全局注册的
  ~2.2MB（gzip 595KB）降到 ~500KB 级分包（gzip ~167KB）。选中的组件已记录在
  `src/components.d.ts`（生成文件，随构建刷新）。新增 antd 组件无需手动
  import，直接写 `<a-xxx>` 即可。
- Tailwind 4 由 `@tailwindcss/vite` 插件直接处理（本身基于 Lightning CSS），
  `postcss.config.js`（autoprefixer）只作用于普通 CSS，二者互不干扰。
