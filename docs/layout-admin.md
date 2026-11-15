# 后台布局改版：可折叠左栏 + 右侧头部

## 背景

现在 App.vue 是「顶部横向菜单」：Header 里放横向菜单（首页 / 关于 / 数据表▾），右侧放主题与语言切换，下面接内容区。

随着业务表越来越多（从 8 张还要继续加），「数据表」下拉会越塞越长，横向排布显得拥挤。改为传统后台常见的「左侧可折叠菜单 + 右侧内容」，纵向菜单能装更多层级，内容区也更宽，方便数据表类页面。

关键点：**数据表页面（ModelCrudPage 那一层）完全不动**，只换外层壳。

## 目标布局

```
┌──────────┬─────────────────────────────────────────┐
│  LOGO    │  ▤折叠 │ 面包屑(RouterTitle)    [主题][语言] │
│ ──────── │─────────────────────────────────────────│
│ 首页      │                                         │
│ 关于      │            <RouterView/>                │
│ 数据表▾   │      （各表 CRUD 页，不改动）               │
│   └ 用户 │                                         │
│   └ 订单 │                                         │
│   ...   │                                         │
│   └ 日志 │                                         │
└──────────┴─────────────────────────────────────────┘
```

- 左侧 `a-layout-sider`：Logo + 纵向菜单，可折叠；小屏（`breakpoint="lg"`）自动收起。
- 右侧 `a-layout`：Header（折叠按钮 + 面包屑占位 + 主题/语言切换）+ 内容区 `<RouterView/>`。
- Header 通用信息区暂不渲染内容，但 DOM 先占位，二期放面包屑。

## 一期范围（本次实现）

只做「换壳」，结果是：布局左移、菜单纵向、可折叠，观感和传统后台一致。

| 文件                                    | 动作 | 说明                                                 |
| --------------------------------------- | ---- | ---------------------------------------------------- |
| `docs/layout-admin.md`                  | 新增 | 本文档                                               |
| `src/components/layout/AdminLayout.vue` | 新增 | 壳组件：Sider + 纵向菜单 + Header + 内容区           |
| `src/router/index.ts`                   | 改   | `/` 挂 AdminLayout 作为父路由，现有页面变 children   |
| `src/App.vue`                           | 改   | 收窄为 `BaseConfig > RouterView`，壳逻辑下沉到路由层 |
| `src/locales/zh-CN.ts` / `en-US.ts`     | 改   | 补折叠按钮 aria 标签等新 key                         |

复用不动的东西：

- 菜单结构（首页 / 关于 / 数据表▾）与数据来源（`MODEL_KEYS` 生成）不变，纵向内联模式天然支持收起只显图标。
- 主题/语言切换逻辑、`useDarkMode`、`appStore` 全部原样搬进壳组件。
- 数据表页面、路由名、路径全部不变，只有层级变深一层。

### 关键 API（已对照 antdv-next 类型定义，非猜测）

- `a-layout-sider`：`collapsible` + `v-model:collapsed` 受控折叠；`breakpoint="lg"` 小屏自动收起、`watch` 到设回；`:width="232"` `:collapsed-width="64"`；`theme` 由全局 token 决定明暗，暗色模式自动变暗不额外处理。
- `a-menu`：`mode="inline"` 纵向，折叠由父级 Sider 的 `collapsed` 驱动，内容区不要重复传 `inline-collapsed`；`selectedKeys` 用 `route.path`。
- 菜单点击事件：在 `<a-menu>` 上统一 `@click` 处理 `router.push(key)`，不再逐项绑。

### 取舍说明

- **Trigger 取消**：Sider 默认底部有个折叠条，视觉较丑；改成 `:trigger="null"`，在 Header 左边放自己的折叠按钮（云后台常见样式）。
- **为什么不在 App.vue 里直接改**：壳下沉为路由级组件后，将来做免壳页面（如登录页、404）或换不同壳（如空壳/两栏）都方便，App.vue 保持纯配置。

## 二期（已实现）

1. **面包屑**：Header 左侧 `a-breadcrumb` 按 `route.meta.titleKey` 生成「首页 / 数据表 / 用户」，中间项可点击跳回；标题与菜单/多页签同源（都走 `t()`）。
2. **多页签（Tab）**：Header 下方一条标签栏，记录打开过的页面（去重、保序、上限 12 个）；首页固定不可关，关闭当前页自动跳到相邻页。核心逻辑在 `useTabs.ts`。
3. **头像 + 用户菜单**：右上角头像下拉（个人中心 / 偏好设置 / 退出登录），暂无登录体系，动作为 message 占位。
4. **Logo 增强**：`AppLogo.vue` 液态盘 Logo（主色圆环 + 高光），`currentColor` 跟随主题 token，深浅色自动适配；展开显示项目名 + 副标题，折叠只显图标。

### 顺手修的布局问题

- **左栏滚动背景断续**：根因是 Tailwind v4 的 `fixed`/`sticky` 属 layed 规则，被 antd 无 layer 的 `.ant-layout-sider { position: relative }`（unlayered 优先级更高）压掉，Sider 实际没固定、随页面滚走。改为 Sider `!fixed inset-y-0`（important 强制）+ 右侧容器独立 `h-screen overflow-y-auto` 滚动，Header / 页签吸顶。滚动不再露底。

## 二期结构

| 文件                                      | 说明                                                |
| ----------------------------------------- | --------------------------------------------------- |
| `src/components/layout/AppLogo.vue`       | Logo（两态、深浅色适配）                            |
| `src/components/layout/AppBreadcrumb.vue` | 面包屑（`meta.titleKey` → `t()`）                   |
| `src/components/layout/useTabs.ts`        | 多页签状态（去重/保序/上限/固定首页）               |
| `src/components/layout/AppTabs.vue`       | 标签栏 UI（激活态、关闭钮）                         |
| `src/components/layout/AppUserMenu.vue`   | 头像下拉菜单（占位动作）                            |
| `src/components/layout/AdminLayout.vue`   | 组装：fixed Sider + 右侧滚动容器 + Header/页签/内容 |

## 提交规范

按 Conventional Commits，一期建议 `refactor(layout): 后台布局改版一期（左右布局 + 图标 + 三级菜单）`，
二期建议 `feat(layout): 二期面包屑 / 多页签 / 用户菜单 / Logo`。

---

示例代码参考 `src/components/layout/` 各组件实现。
