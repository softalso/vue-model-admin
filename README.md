# vue-model-admin

开箱即用的 **Vue 3 + TypeScript + Vite** 中后台工程模板：预置完整工程化与代码质量工具链，并内置一套可演进的 CRUD 体系——底层是 **通用模板层**（ProCrudPage / ProSearch / ProTable / useCrudTable），上面是 **模型引擎层**（ModelCrudPage + 字段字典），一张表的字段定义即可自动生成「查询区 + 表格 + 新增/编辑表单 + 详情弹窗」。

后台壳层已内置：可折叠左栏 + 三级菜单、面包屑、多页签、主题（浅色/深色/跟随系统）、中英文切换、头像用户菜单。

## 技术栈

| 类别        | 工具                                                             | 配置                                       |
| ----------- | ---------------------------------------------------------------- | ------------------------------------------ |
| 框架        | Vue 3（`<script setup>` 组合式 API）                             | `package.json`                             |
| 构建        | Vite 8                                                           | `vite.config.ts`                           |
| 路由        | Vue Router 4                                                     | `src/router/index.ts`                      |
| 语言        | TypeScript 6（严格 + `erasableSyntaxOnly`）                      | `tsconfig.app.json` / `tsconfig.node.json` |
| 状态管理    | Pinia 4（语言等全局状态）+ @vueuse/core（主题、全局单例）        | `src/stores/` / `src/composables/`         |
| 多语言      | vue-i18n 11（中文 / English，含 antd 组件包与 dayjs 同步）       | `src/locales/`                             |
| 请求        | axios（统一实例 + 业务码/HTTP 错误归一化）                       | `src/api/core/`                            |
| 日期        | dayjs                                                            | `src/components/config/base.vue`           |
| Lint        | ESLint 10 + eslint-plugin-vue + typescript-eslint                | `eslint.config.js`                         |
| 格式化      | Prettier 3                                                       | `.prettierrc.json` / `.prettierignore`     |
| UI 组件库   | antdv-next（Ant Design Vue3，CSS-in-JS，`a-` 前缀）              | `src/components/config/`                   |
| 图标        | @antdv-next/icons（组件内）+ @ant-design/icons-vue（菜单）       | `src/components/layout/useMenu.ts` 等      |
| Tailwind 桥 | @antdv-next/tailwind（antd 主题变量 → Tailwind 工具类）          | `src/style.css` 的 `compat.css` 导入       |
| 原子化样式  | Tailwind CSS 4（Vite 插件，无 PostCSS 依赖）                     | `src/style.css`                            |
| 自动导入    | unplugin-auto-import + unplugin-vue-components（antdv resolver） | `vite.config.ts` / `types/*.d.ts`          |
| 编辑器      | EditorConfig + VSCode 推荐扩展/保存时自动修复                    | `.editorconfig` / `.vscode/`               |
| Git 提交    | Husky + Commitlint（Conventional Commits）+ lint-staged          | `.husky/` / `commitlint.config.js`         |

## 后台壳层

`src/App.vue` 只保留全局配置（`BaseConfig`：主题 / 语言 / antd 文案），后台壳下沉到路由层：`/` 挂 `AdminLayout`，业务页面作为其 `children`；登录页（`/login`）已作为免壳页面平级独立注册。

| 能力       | 说明                                                                                                  | 位置                                        |
| ---------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| 可折叠左栏 | 固定定位、`breakpoint="lg"` 小屏自动收起；216px / 64px 两态                                           | `src/components/layout/AdminLayout.vue`     |
| 三级菜单   | 首页 / 关于 / 数据表（按交易域、商品域、协作域、运营域分组），菜单、面包屑、页签标题同源              | `src/components/layout/useMenu.ts`          |
| 面包屑     | 按菜单树祖先链生成；当前项即页面标题（不再由页面内渲染标题）                                          | `AppBreadcrumb.vue`                         |
| 多页签     | 打开过的页面去重保序，上限 12 个；首页固定，关闭当前页自动跳相邻                                      | `useTabs.ts` / `AppTabs.vue`                |
| 主题       | 浅色 / 深色 / 跟随系统，`localStorage` 持久化；支持 View Transitions 圆形扩散切换，减弱动效时自动降级 | `src/composables/theme.ts` / `spotlight.ts` |
| 品牌主题   | 主色 `#2563eb`，深色走 `darkAlgorithm`，Header 背景随主题 token 切换                                  | `src/components/config/theme.ts`            |
| 多语言     | 右上角切换中/英；同步 vue-i18n、antd 组件语言包、dayjs locale、`<html lang>` 与本地存储               | `src/locales/` / `src/stores/app.ts`        |
| 用户菜单   | 头像下拉展示当前登录用户（个人中心 / 偏好设置 / 退出登录），退出会清理会话并回到登录页                | `AppUserMenu.vue`                           |
| 全局反馈   | `<a-app>` 上下文注册 message / modal / notification 为全局单例，非组件环境也可用                      | `src/composables/app.ts`                    |

## 登录与会话

登录闭环：**登录 → 会话保持 → 路由守卫 → 接口鉴权 → 401 刷新/重放 → 登出**。

| 能力     | 说明                                                                                                                           | 位置                                              |
| -------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| 登录页   | `/login` 独立免壳路由，左侧品牌区 + 右侧玻璃卡表单，随全局主题切换；表单带必填校验与内联错误提示                               | `src/views/LoginView.vue`                         |
| 演示账号 | `admin / admin123`（全量）、`editor / editor123`（仅订单可写）、`viewer / viewer123`（只读）                                   | `mock/auth.ts`                                    |
| 会话存储 | Bearer Access Token + Refresh Token，存 `localStorage`，key 为 `token` / `refresh-token`；用户信息只在内存，刷新后由 `me` 恢复 | `src/api/authStorage.ts` / `src/stores/auth.ts`   |
| 路由守卫 | 受保护路由未登录跳 `/login?redirect=...`，登录成功回跳；已登录访问 `/login` 重定向首页；未知路径进 404                         | `src/router/guard.ts`                             |
| 接口鉴权 | Mock 默认开启（`MOCK_AUTH !== '0'`）对 `/api/*` 校验 Bearer；登录/刷新接口与文件 GET 白名单除外                                | `mock/auth.ts` / `mock/routes.ts`                 |
| 401 治理 | 首个 401 单飞静默刷新并重放一次；刷新失败或重放再次 401 触发会话过期：清理登录态并跳登录页                                     | `src/api/core/http.ts` / `src/api/authRefresh.ts` |
| 登出     | 调用服务端登出后清理本地 token 与用户信息，回到登录页                                                                          | `src/stores/auth.ts` / `AppUserMenu.vue`          |

> **安全边界（模板演示）**：前端菜单与按钮只用于 UX，真正强制点在 Mock/真实后端；token 存 `localStorage` 存在 XSS 暴露面；文件 GET 为公开接口。接入真实后端时应替换为 HttpOnly Cookie / 服务端权限校验等方案。

## 权限与角色（RBAC）

两层最小闭环：**菜单/页面访问** 与 **按钮动作** 使用两套独立标识，不能混用。

| 层            | 标识                                                                       | 单一来源                  | 生效位置                                                  |
| ------------- | -------------------------------------------------------------------------- | ------------------------- | --------------------------------------------------------- |
| 菜单 / 页面   | `MenuKey`（`model.<table>` / `system.roles`）                              | `src/types/menu.ts`       | 侧栏菜单过滤、路由 `meta.menuKey` 守卫、Mock GET/查询接口 |
| 按钮 / 写操作 | `ScopedPermission`（`<MenuKey>:<PermissionCode>`，如 `model.orders:edit`） | `src/types/permission.ts` | 后端 `user.permissions` → ModelCrudPage 按钮、Mock 写接口 |

> 关键澄清：`view` 只表示「查看详情」按钮，不是页面访问权限；页面访问只由 `MenuKey` 决定。
>
> 模型定义（`ModelDef`）只描述字段与布局，**不声明 `permissions`**；按钮显隐完全由后端下发的资源级动作码决定，前端不再做「模型能力 ∩ 用户权限」的二次收敛。

**动作码**：原子动作 `view` / `add` / `edit` / `delete` / `batchDelete` / `import` / `export`；后端按「表 × 动作」下发资源级码 `model.<table>:<action>`，可表达「能编辑订单、不能编辑用户」。Mock 的服务端能力声明集中在 `mock/capabilities.ts` 的 `TABLE_ACTIONS` / `MENU_ACTIONS`。

> `system.roles` 只声明 `add` / `edit` / `delete`：角色页暂无详情弹窗，页面与列表读取由 `system.roles` 菜单键控制，不使用 `view`。

**演示账号与预期行为**

| 账号               | 角色     | menus           | permissions                                                      | 预期表现                                               |
| ------------------ | -------- | --------------- | ---------------------------------------------------------------- | ------------------------------------------------------ |
| `admin/admin123`   | `admin`  | 全部 9 个菜单键 | 全部 31 个资源级动作码（各表能力声明 + `system.roles` 的增删改） | 菜单全量、按钮按服务端能力全量、已声明写动作的接口 200 |
| `editor/editor123` | `editor` | 全部 8 个菜单键 | 4 个 `:view` + 订单 `add/edit/delete/batchDelete`                | 所有页可浏览；仅订单页可写；其它写接口 403             |
| `viewer/viewer123` | `viewer` | 全部 8 个菜单键 | 4 个 `:view`（仅支持查看的表：users/orders/products/invoices）   | 可浏览所有模型页；仅「查看」按钮；所有写接口 403       |

**Mock 授权矩阵**（认证 401 → 菜单/动作 403 → 表语义；授权检查先于只读表 405）：

| 请求                          | 所需条件                    |
| ----------------------------- | --------------------------- |
| `GET /api/<table>`            | `menuKey = model.<table>`   |
| `POST /api/<table>/search`    | `menuKey = model.<table>`   |
| `GET /api/<table>/options/*`  | `menuKey = model.<table>`   |
| `POST /api/<table>`           | `model.<table>:add`         |
| `PUT /api/<table>/:id`        | `model.<table>:edit`        |
| `DELETE /api/<table>/:id`     | `model.<table>:delete`      |
| `DELETE /api/<table>?ids=...` | `model.<table>:batchDelete` |
| `POST /api/files`             | 仅登录                      |

- 无权限统一返回 HTTP 403 `{ code: 403, message: '无权限执行该操作' }`。
- 角色管理接口：`GET /api/roles/meta`、`GET /api/roles`、`GET /api/accounts` 只要求 `system.roles` 菜单键；`POST /api/roles` 需 `system.roles:add`，`PUT /api/roles/:id` / `PUT /api/accounts/:id/role` 需 `:edit`，`DELETE /api/roles/:id` 需 `:delete`。删除仍有成员的角色必须携带 `?transferTo=<roleCode>`。
- 缺少菜单键的用户：侧栏隐藏对应入口；直接访问 `/models/<table>` 进入 `/forbidden`（403 页面）。
- `MOCK_AUTH=0` 时认证与授权同时关闭，既有集成测试行为不变。
- 角色以数据形式存储（`mock/data/roles.json`，首次访问种子落盘）：admin 可在「系统管理 → 角色管理」按「菜单 × 动作」自由组合创建 / 复制 / 编辑 / 删除，并绑定账号；系统角色只有 `admin` / `viewer`，不可删除（admin 只读且恒为全量，viewer 可调名称与矩阵），普通角色被成员引用时删除必须迁移。角色名称上限 50 字符；复制角色会重新生成编码；矩阵支持全选 / 反选 / 按动作批量勾选。
- 账号与角色绑定同样落盘到 `mock/data/accounts.json`（首次访问种子落盘），mock 重启后保留；`roles.json` / `accounts.json` 带 `_meta.seedVersion`，版本升级时自动清洗已下线菜单/动作、补齐系统角色与演示账号。需要回到最新种子时执行 `pnpm mock:reset-rbac` 后重启 dev server。
- 登录、`/auth/me` 与每次业务请求都按账号当前角色实时解析权限。角色保存 / 账号改绑后：
  - 当前标签页主动调用 `refreshUser()`，菜单 / 按钮 / 页签随之收敛，当前无权路由立即跳 `/forbidden`；
  - 其他标签页通过 `BroadcastChannel` 立即刷新，窗口重新聚焦或标签页恢复可见时也会节流同步；
  - 收到 403 时静默同步一次权限，避免「服务端已收回、界面仍显示旧按钮」。
- 默认不授予 `system.roles`：系统 viewer 与示例角色看不到角色管理入口，需由管理员在权限矩阵中授予。
- 服务端能力声明未包含的动作（如 invoices 的 add、logs 的任何写动作）不会下发给任何角色，前端因此也不会渲染对应按钮。
- 仍未做：菜单 CRUD、行级/字段级数据权限、真实 JWT 对齐、服务端主动推送（WebSocket）式权限变更。

## CRUD 模板体系

### 通用层

对应中后台最常见的「查询区 + 表格区」页面形态，提供一套规则驱动、零重复代码的模板切片（模型引擎页就是基于它们拼出来的）：

| 组件 / 组合式函数 | 职责                                                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `ProCrudPage`     | 整页模板切片：查询卡 + 表格卡双卡片布局，内部接通搜索→翻页→勾选→列设置全链路，`$attrs` 透传表格能力                                   |
| `ProSearch`       | 查询区表单：规则驱动渲染 7 种控件（input / select / date-range / cascader / tree-select / time / time-range），支持异步选项、折叠展开 |
| `ProTable`        | 表格区：列显隐记忆 / 行拖拽排序 / 列宽拖拽 / 受控分页 / 受控勾选（跨页保留），`$attrs` 直通原生 a-table                               |
| `useCrudTable`    | 数据流组合式函数：分页状态、查询/重置/翻页/刷新、勾选集、**request 适配器**（换后端零改动）                                           |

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

`ProCrudPage` 会把未声明的属性（`sticky` / `scroll` / `expandable` / `column-resizable` 等）透明透传给内部 `ProTable` → `a-table`，模板页在表格能力上与原生 antd Table 等价。通过 `ref` 可拿到 `crud` / `refresh` / `searchRef` / `tableRef` / `clearSelection`。

### 表格三件套（ProTable 内置）

- **列显隐记忆**：工具栏「☰ 列设置」下拉 → checkbox 勾选，localStorage 存**隐藏集**（新增列默认显示），防抖落盘。记忆 key 默认 `pro-crud:column:{routeName}`，同页多表/路由名取不到时需传 `storageKey` 区分；`fixedKeys` 声明的列（如「操作」列）不可隐藏；面板带全选/半选与「恢复默认」。
- **行拖拽排序**：`rowSortable` 开启整行拖；`rowSortByHandle` 开启手柄拖（页面自渲染 sort 列手柄 + `ref.tableRef.startRowDrag(record, $event)`）。基于原生 HTML5 DnD，零依赖。重排即时生效并触发 `rowSort` 事件（`{ fromIndex, toIndex, sortedRows }`）；是否持久化由页面决定——当前**模型页为纯本地重排**（不调后端、刷新后回到列表原始顺序），组件自身不落库。
- **列宽拖拽**：`columnResizable` 为未声明 `resizable` 的列批量注入拖宽能力（antdv 原生代理线），列自身 `resizable: false` 等声明优先。模型页可通过透传属性按需开启。

> 更细的 `ProSearch` 字段定义 / `ProTable` props/事件/expose 见 `src/components/pro-search/types.ts`、`src/components/pro-table/types.ts`、`src/composables/useCrudTable.ts`（均有 JSDoc），以代码为准。

### request 适配器（换后端零改动）

`useCrudTable` 提供 `buildParams` / `parseResponse` 两个适配点：

- **`buildParams`**：整体接管「查询条件 + 分页参数」拼接。**通用层默认**为 knorr_portal 约定 `{ ...查询条件, page: { pageIndex, pageSize } }`；**模型引擎层**改成了与 mock 对齐的平铺形态 `{ ...查询条件, pageIndex, pageSize }`。
- **`parseResponse`**：默认白名单智能探测回包行组（`res` 本身 / `data` / `rows` / `list`）与总数（`limit` / `total` / `count`），严格按顺序取第一个类型正确的候选，绝不猜字段；包壳等特殊结构写自定义解析器即可。

模型层当前后端契约：列表返回 `{ code, rows, total }`，新增/更新返回 `{ code, data }`，删除/批删返回 `{ code, deleted? }`。

### 数据模型（8 张表）

每张业务表一个独立页面（`/models/<key>`，左栏「数据表」按业务域分组）。整套页面由**一份字段字典（`ModelDef`）驱动**：查询区、表格列、新增/编辑表单、详情展示会自动生成，页面默认只写一行代码；需要特殊能力时可按「列 / 工具栏 / 表单字段 / 表单布局 / 详情」的插槽或配置逐个局部覆盖，无需重写整页。

**分层结构**

| 层         | 做了什么                                                                                             | 位置                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 页面入口   | 一行 `<ModelCrudPage :model :api>` 就用起来；写覆盖插槽的地方                                        | `src/modules/<表名>/<表名>View.vue`                                                               |
| 模型定义   | 一张表的字段字典 + 增删改接口实例，与页面就近放在同一个表模块里                                      | `src/modules/<表名>/model.ts`                                                                     |
| 模型引擎   | 把「字段字典 → 查询区/列/表单/详情」的推导，以及新增/编辑/删除/批删/详情流程全部接好，页面可随时接管 | `src/components/model-crud/`：`ModelCrudPage.vue`、`useModelCrud.ts`、`form/`、`detail/`、`cell/` |
| 共享模型层 | 字段类型、kind→列/搜索映射、字段工厂、选项解析、模型注册表                                           | `src/models/`：`types.ts` / `fields.ts` / `common.ts` / `options.ts` / `index.ts`                 |

> 每张表一个模块目录（`src/modules/<表名>/`）：表定义 `model.ts` 与页面 `XxxView.vue` 同目录，增补新表时整目录新增、路由与菜单各注册一行即可。

**字段字典**（`src/models/types.ts`）

- `FieldKind` 覆盖：文本 / 长文本 / 数字 / 金额 / 百分比 / 枚举 / 状态 / 标签集合 / 布尔 / 日期 / 日期时间 / 头像 / 图片 / **文件上传** / 嵌套 JSON。
- 常用配置：`required`、`searchable`、`editable`、`detailable`、`hidden`、`width`、`columnProps`（透传任意 antd 列参数）、`searchOptions`、`formOptions`、`optionsRequest`、`defaultValue`、`formRules`。
- **单点映射**：kind → 表格列 / 搜索控件（`src/models/fields.ts`），表单控件在 `ModelFormField.vue` 内按 kind 分发；想加新类型只扩这几处。
- **控件对照表**（`src/components/pro-controls/map.ts`）：搜索区与表单共用的「字符串名 → antdv 组件」映射，一处登记两处生效。

**模型能力**

| 能力       | 说明                                                                                                                              |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 按钮权限   | 模型不声明权限；按钮完全由后端 `user.permissions` 中的资源级码（`model.<table>:<action>`）驱动                                    |
| 勾选与批删 | `selectable` 开启勾选；存在 `batchDelete` 时强制开启。勾选跨页保留                                                                |
| 行拖拽     | `sortable: { mode: 'handle' \| 'row' }`，仅本地重排，不持久化                                                                     |
| 详情弹窗   | `view` 权限开放「查看」，详情展示全量字段（含 `hidden`），`detailable:false` 可摘除敏感字段，`detailOptions.hideEmpty` 可收起空行 |
| 远程选项   | `optionsRequest: { key, fetcher }` 声明一次，搜索 / 表单 / 表格三处共享，同一 key 只请求一次                                      |
| 表单联动   | `formOptions.effect` 按依赖字段自动重跑，可做显隐、禁用、必填、级联数据源、联动赋值                                               |
| 表单布局   | `formLayout` 支持弹窗宽度、单/多列、label 布局、分组、分割线、具名 slot、render 函数                                              |
| 文件上传   | `kind: 'file' / 'image' / 'avatar'` 默认渲染 `FormUpload`，支持单/多文件及多种存储形态                                            |
| 占位动作   | `import` / `export` 已接入按钮与权限判断，交互为「尚未接入」提示；`view` 已接详情弹窗                                             |

**远程选项优先级**（每层各自执行）：层专属 `request` > `optionsRequest` 统一源 > 静态 `options`。级联场景请用 `effect` 内自行 fetch（`formOptions.request` 的缓存键不含参数，不适合联动）。

**页面可覆盖的插槽**（不写就全部用默认）：

| 插槽                     | 覆盖什么                                                                       |
| ------------------------ | ------------------------------------------------------------------------------ |
| `#toolbar`               | 工具栏按钮（默认按权限渲染导入/新增/导出），scope 内含 `create`、权限句柄      |
| `#batch-actions`         | 勾选行后批量区显示的操作（默认「批量删除」）                                   |
| `#cell-{字段名}`         | 只改某一列的单元格渲染，其余列（含拖拽/操作列）不受影响                        |
| `#bodyCell`              | 整格容器完全接管（含拖拽手柄列、操作列），由页面全权负责                       |
| `#field-{字段名}`        | 新增/编辑表单里某一字段的控件整体替换                                          |
| `#form-extra`            | 表单底部追加内容（字段下方的说明文字等）                                       |
| `formLayout` 声明的 slot | 在 `formLayout.groups` 里写 `{ type: 'slot', slot: 'name' }`，页面注入任意 DOM |
| `#detail-cell-{字段名}`  | 详情弹窗里某一字段的展示替换                                                   |

参考写法见 `src/modules/products/ProductsView.vue`（工具栏追加 / 单列 / 表单字段覆盖）与 `src/modules/orders/OrdersView.vue`（布局树 slot 注入）。

**现有 8 张表一览**：

| 模型     | 页面路径           | 字段 / 交互亮点                                                           |
| -------- | ------------------ | ------------------------------------------------------------------------- |
| users    | `/models/users`    | 头像 / 余额 / 标签 / 布尔 VIP / 生日，手柄拖拽                            |
| orders   | `/models/orders`   | 金额+折扣率 / 嵌套收货人 / 商品明细数组 / 自由表单布局（render 实时汇总） |
| products | `/models/products` | 价格成本 / 上下架联动 / 图片 / 附件上传 / 远程选项 / 规格(嵌套)           |
| contacts | `/models/contacts` | 等级枚举 / 合作布尔 / 拜访统计，手柄拖拽                                  |
| articles | `/models/articles` | 长文本正文 / 封面图 / 浏览量 / 置顶                                       |
| invoices | `/models/invoices` | 金额+税率 / 税号 / 开票日期；只读 + 查看 + 导出占位                       |
| tasks    | `/models/tasks`    | 进度% / 起止日期 / 优先级 / 里程碑 / 变更(嵌套)，整行拖拽                 |
| logs     | `/models/logs`     | 只读表 / 耗时数字 / 嵌套终端信息                                          |

**数据链路**：前端 `src/api/`（axios 实例 + 模型统一 CRUD `createModelApi`）请求 `/api/*` → vite dev server 的 mock 中间件（`mock/`：`db.ts` 读写 `mock/data/*.json`、`routes.ts` 过滤/分页/排序、`seed.ts` 种子、`files.ts` 上传下载）→ `JsonDb` 落盘。

- 刷新不丢数据、手改 json 即改库；表文件不存在时首次访问自动播种。
- 后端支持白名单过滤（单值精确 / 标签集合任意命中 / 日期与数字范围）与排序（`sortTag` / `sortDir`）。
- 远程选项接口：`GET /api/products/options/{categories|brands|category-tree}`。
- 文件接口：`POST /api/files`（multipart，字段名 `file`）落盘到 `mock/data/uploads/`，`GET /api/files/:name` 回吐字节流；`mock/data/` 整体不进版本库。

## 目录结构

```
src/
├── api/                 # 传输层：core/（http / query / retry / errors）、config、table、presets
├── components/
│   ├── config/          # ConfigProvider / 主题 / 全局反馈注册
│   ├── layout/          # 后台壳：AdminLayout、菜单、面包屑、页签、Logo、用户菜单
│   ├── pro-search/      # 查询区
│   ├── pro-table/       # 表格区
│   ├── pro-crud/        # 查询 + 表格整页切片
│   ├── pro-controls/    # 控件映射、FormUpload、上传值序列化
│   └── model-crud/      # 模型引擎：页面壳、表单、详情、单元格
├── composables/         # 主题、全局反馈、表格数据流等
├── locales/             # 中文 / English 语言包
├── models/              # 字段类型、kind 映射、字段工厂、选项解析、注册表
├── modules/<表名>/      # 每张表：model.ts + XxxView.vue
├── router/              # 路由（挂 AdminLayout）
├── stores/              # Pinia
└── views/               # 首页 / 关于等演示页
tests/                   # Vitest 分层用例（unit / components / integration）+ Playwright e2e + helpers/fixtures
scripts/                 # 测试卫生、diff 覆盖率、用例巡检、E2E 服务脚本
mock/                    # Vite 插件式 mock 后端（运行时数据与上传产物不入库）
docs/                    # 测试规范/路线图/阶段总结、API 对接评估与审查、项目检查报告
```

## 相关文档

- [测试分层设计规范](docs/testing-standards.md)
- [测试体系建设路线图](docs/test-strategy-roadmap-2026-11-30.md)
- [测试阶段总结（T01-T22）](docs/archive/phase-summaries/test-phase-2026-11.md)
- [用例有效性巡检报告（2026-12）](docs/test-audit-2026-12.md)
- [API 对接收敛设计](docs/api-integration-design-v2-2026-11-26.md)
- [API 对接审查问题清单](docs/api-integration-review-2026-11-27.md)
- [项目系统性检查报告](docs/project-review-2026-11-24.md)

## 快速开始

```bash
npm install          # 安装依赖
npm run dev          # 开发服务器（默认 http://localhost:5173）
```

打开后会先进入登录页，使用演示账号 `admin / admin123` 登录（编辑账号 `editor / editor123`、只读账号 `viewer / viewer123`），再通过左栏菜单进入首页、关于或「数据表」下各模型页。

> 开发环境 Mock 默认校验 Bearer；若只想临时关闭鉴权（例如调试接口），可在启动前设置 `MOCK_AUTH=0`：PowerShell 用 `$env:MOCK_AUTH='0'; pnpm dev`。

## 命令

| 命令                          | 说明                                  |
| ----------------------------- | ------------------------------------- |
| `npm run dev`                 | 启动开发服务器                        |
| `npm run build`               | 类型检查 + 生产构建（产物在 `dist/`） |
| `npm run preview`             | 本地预览生产构建                      |
| `npm run type-check`          | 仅运行 vue-tsc 类型检查               |
| `npm run lint`                | ESLint 全量检查                       |
| `npm run lint:fix`            | ESLint 检查并自动修复                 |
| `npm run format`              | Prettier 格式化全部                   |
| `npm run format:check`        | Prettier 校验（CI 用）                |
| `npm run test`                | Vitest 监听模式                       |
| `npm run test:run`            | Vitest 全量执行（不含 E2E）           |
| `npm run test:unit`           | 仅单元层（node）                      |
| `npm run test:components`     | 仅组件层（jsdom）                     |
| `npm run test:integration`    | 仅集成 / 契约层                       |
| `npm run test:e2e`            | Playwright 端到端（不进 PR 必过门禁） |
| `npm run test:coverage`       | 覆盖率（含全局与分目录阈值）          |
| `npm run test:hygiene`        | 测试卫生检查（`.only` / 无编号 skip） |
| `node scripts/test-audit.mjs` | 用例有效性巡检（月度报告）            |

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
- **pre-commit 钩子**：先跑测试卫生检查（拦截 `.only` 与无编号 `skip`），再由 lint-staged 对暂存文件运行 ESLint 与 Prettier，失败即中断提交。

> 安装依赖后 `husky`（prepare 脚本）已自动注册 Git 钩子；若库目录被移动，重新执行 `npm install` 即可。

## 开发提示

- **自动导入**：`ref/computed/watch`、`useRoute/useRouter`、`useI18n/t`、`defineStore/storeToRefs`、`@vueuse/core` 等由 `unplugin-auto-import` 接管；antd 组件由 `unplugin-vue-components` + 官方 resolver 按需引入。业务文件里**不需要**手写 `import { ref } from 'vue'` 或 `import { Button } from 'antdv-next'`，直接写模板标签即可。生成声明在 `types/auto-imports.d.ts` / `types/components.d.ts`。
- **路径别名**：`@/` → `src/`，`@/c/` → `src/components/`（`@/c` 必须排在 `@/` 前面）。
- **用户可见文案**：统一走 `t()` + `src/locales/`，禁止在模板/脚本中硬编码中英文；非组件环境用 `i18n.global.t`。
- **antdv-next + Tailwind 官方桥**：`@antdv-next/tailwind` 会把 antd 的主题 CSS 变量映射成 Tailwind v4 `@theme` 工具类。用**命名空间安全入口** `compat.css`（`src/style.css` 已导入），写 `bg-ant-primary`、`text-ant-primary`、`p-ant-lg` 这类类名（经典 `theme.css` 会被 antd 占用 Tailwind 原生名 `bg-primary` 等，不推荐）。
- **⚠️ compat 类名以实际生成的为准**：官方文档示例里的 `color-ant-primary` 在 Tailwind v4 中不存在（Tailwind 没有 `color-*` 工具类）；文字颜色请用 `text-ant-primary`、`text-ant-text-secondary`、`text-ant-text-light-solid`。判断方法：`--color-ant-<name>` 令牌存在，则 `bg-ant-<name>` / `text-ant-<name>` 自动可用；拿不准就 `grep '@utility' node_modules/@antdv-next/tailwind/compat.css`。
- **为什么没有 Vuetify 那类层冲突**：antdv-next 的样式是**无 `@layer` 的 CSS**，无层样式天然压过 Tailwind 的分层层，组件样式不会被 preflight 吃掉；但也意味着 **Tailwind utility 无法覆盖 antd 组件内部样式**——改组件外观请走 `ConfigProvider` 主题 token 或 scoped CSS（`:deep()`）。
- **Tailwind 必须最先导入**（`src/main.ts` 顶部 `import './style.css'`），保证 Tailwind 层优先级最低，antd 的 `reset.css` 后置引入。
- **主题与暗色**：`useDarkMode()` 支持 `light` / `dark` / `auto`（跟随系统），把 `light` / `dark` 类写到 `<html>`；antd 主题在 `src/components/config/theme.ts` 中响应式切换，品牌色与 Header 背景都随主题走。
- **首屏体积**：antd 组件按需引入，样式走运行时 CSS-in-JS，可被摇树；相比全局注册整包显著减小分包体积。
- **Tailwind 4**：由 `@tailwindcss/vite` 插件基于 Lightning CSS 直接处理（自带厂商前缀），无需 PostCSS / Autoprefixer 配置。
