# vue3-ts-starter

开箱即用的 **Vue 3 + TypeScript + Vite** 工程模板，预置完整工程化与代码质量工具链；CRUD 场景提供 **通用模板层**（ProCrudPage / ProSearch / ProTable / useCrudTable）与在其上的 **模型引擎层**（ModelCrudPage + 字段字典），一张表的字段定义即可自动生成「查询区 + 表格 + 新增/编辑表单」整套页面。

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
| 编辑器      | EditorConfig + VSCode 推荐扩展/保存时自动修复           | `.editorconfig` / `.vscode/`               |
| Git 提交    | Husky + Commitlint（Conventional Commits）+ lint-staged | `.husky/` / `commitlint.config.js`         |

## CRUD 模板体系

**通用层**：对应中后台最常见的「查询区 + 表格区」页面形态，提供一套规则驱动、零重复代码的模板切片（上面的模型引擎页就是基于它们拼出来的）：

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
- **行拖拽排序**：`rowSortable` 开启整行拖；`rowSortByHandle` 开启手柄拖（页面自渲染 sort 列手柄 + `ref.tableRef.startRowDrag(record, $event)`）。基于原生 HTML5 DnD，零依赖。重排即时生效并触发 `rowSort` 事件（`{ fromIndex, toIndex, sortedRows }`）；是否持久化由页面决定——当前**模型页为纯本地重排**（不调后端、刷新后回到列表原始顺序），组件自身不落库。
- **列宽拖拽**：`columnResizable` 为未声明 `resizable` 的列批量注入拖宽能力（antdv 原生代理线），列自身 `resizable: false` 等声明优先。

> 更细的 `ProSearch` 字段定义 / `ProTable` props/事件/expose 见 `src/components/pro-search/types.ts`、`src/components/pro-table/types.ts`、`src/composables/useCrudTable.ts`（均有 JSDoc），以代码为准。

### request 适配器（换后端零改动）

`useCrudTable` 出参/回包默认按 knorr_portal 约定：`{ ...查询条件, page: { pageIndex, pageSize } }` → `{ data, limit }`（服务端分页）。换后端时一次配置即可，模板代码零改动：

- **`buildParams`**：整体接管「查询条件 + 分页参数」拼接，可覆盖平铺 / 嵌套 / 页码基数等任何差异。
- **`parseResponse`**：默认白名单智能探测回包行组（`res` 本身 / `data` / `rows` / `list`）与总数（`limit` / `total` / `count`），严格按顺序取第一个类型正确的候选，绝不猜字段；包壳等特殊结构写自定义解析器。

### 数据模型（8 张表）

每张业务表一个独立页面（`/models/<key>`，顶部导航「数据表」子菜单）。整套页面由**一份字段字典（`ModelDef`）驱动**：查询区、表格列、新增/编辑表单、单元格展示会自动生成，页面默认只写一行代码；需要特殊能力时可按「列 / 工具栏 / 表单字段 / 页头」的插槽逐个局部覆盖，无需重写整页。

**分层结构**

| 层       | 做了什么                                                                                               | 位置                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| 页面入口 | 一行 `<ModelCrudPage :model :api>` 就用起来；写覆盖插槽的地方                                          | `src/modules/<表名>/<表名>View.vue`                                                                     |
| 模型定义 | 一张表的字段字典 + 增删改接口实例，与页面就近放在同一个表模块里                                        | `src/modules/<表名>/model.ts`                                                                           |
| 模型引擎 | 把「字段字典 → 查询区/列/表单」的推导，以及新增/编辑/删除/批删流程全部接好，页面可随时接管其中任意一步 | `src/components/model-crud/ModelCrudPage.vue`、`useModelCrud.ts`、`ModelFormModal.vue`、`ModelCell.vue` |

> 每张表一个模块目录（`src/modules/<表名>/`）：表定义 `model.ts` 与页面 `XxxView.vue` 同目录，增补新表时整目录新增、路由注册一行即可。

- **字段字典**（`src/modules/<表名>/model.ts`）：`FieldDef` 描述 prop/label/kind/options/宽度/默认显隐/校验规则等；`FieldKind` 已覆盖 文本 / 长文本 / 数字 / 金额 / 百分比 / 枚举 / 状态 / 标签集合 / 布尔 / 日期 / 日期时间 / 头像 / 图片 / 嵌套 JSON 等多种类型
- **单点映射**（`src/models/fields.ts`）：kind → 表格列 | 搜索控件（表单控件在 `ModelFormModal.vue` 内同样按 kind 分发），想加新类型只扩这里
- **控件对照表**（`src/components/pro-controls/map.ts`）：搜索区与表单共用的「字符串名 → antdv 组件」映射，一处登记两处生效
- 增删改 / 批量删除真实调用接口并落盘 `mock/data/<key>.json`；行拖拽排序在表格内本地重排（不与后端对接）

**页面可覆盖的插槽**（不写就全部用默认）：

| 插槽              | 覆盖什么                                                   |
| ----------------- | ---------------------------------------------------------- |
| `#header`         | 页头整体替换（默认是标题 + 一句话说明）                    |
| `#toolbar`        | 工具栏右侧按钮（默认只给「新增」，追加导出等按钮时配这个） |
| `#batch-actions`  | 勾选行后批量区显示的操作（默认「批量删除」）               |
| `#cell-{字段名}`  | 只改某一列的单元格渲染，其余列不受影响                     |
| `#bodyCell`       | 整格容器完全接管（含拖拽手柄列、操作列），由页面全权负责   |
| `#field-{字段名}` | 新增/编辑表单里某一字段的控件整体替换                      |
| `#form-extra`     | 表单底部追加内容（字段下方的说明文字等）                   |

参考写法见 `src/modules/products/ProductsView.vue`（演示了工具栏追加、单列、表单字段三级覆盖）。

**现有 8 张表一览**：

| 模型     | 页面路径           | 字段亮点                                        |
| -------- | ------------------ | ----------------------------------------------- |
| users    | `/models/users`    | 头像 / 余额 / 标签 / 布尔 VIP / 生日            |
| orders   | `/models/orders`   | 金额+折扣率 / 嵌套收货人 / 商品明细数组         |
| products | `/models/products` | 价格成本 / 上下架 / 图片 / 规格(嵌套) / 库存    |
| contacts | `/models/contacts` | 等级枚举 / 合作布尔 / 拜访统计                  |
| articles | `/models/articles` | 长文本正文 / 封面图 / 浏览量 / 置顶             |
| invoices | `/models/invoices` | 金额+税率 / 税号 / 开票日期                     |
| tasks    | `/models/tasks`    | 进度% / 起止日期 / 优先级 / 里程碑 / 变更(嵌套) |
| logs     | `/models/logs`     | 只读表 / 耗时数字 / 嵌套终端信息                |

数据链路：前端 `src/api/`（axios 实例 + 模型统一 CRUD `createModelApi`）请求 `/api/*` → vite dev server 的 mock 中间件（`mock/`：`db.ts` 读写 `mock/data/*.json`、`routes.ts` 过滤/分页/排序、`seed.ts` 种子）→ `JsonDb` 落盘。**刷新不丢数据、手改 json 即改库**；后端支持服务端过滤（单值精确 / 标签集合任意命中 / 日期与数字范围）与排序（`sortTag` / `sortDir`）。

## 快速开始

```bash
npm install          # 安装依赖
npm run dev          # 开发服务器（默认 http://localhost:5173），顶部导航「数据表」进入各模型页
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
- Tailwind 4 由 `@tailwindcss/vite` 插件直接处理（基于 Lightning CSS，自带
  厂商前缀，无需 PostCSS / Autoprefixer 配置）。
