# vue3-ts-starter

开箱即用的 **Vue 3 + TypeScript + Vite** 工程模板，预置完整工程化与代码质量工具链。

## 技术栈

| 类别        | 工具                                                    | 配置                                       |
| ----------- | ------------------------------------------------------- | ------------------------------------------ |
| 框架        | Vue 3（`<script setup>` 组合式 API）                    | `package.json`                             |
| 构建        | Vite 8                                                  | `vite.config.ts`                           |
| 路由        | Vue Router 4                                            | `src/router/index.ts`                      |
| 语言        | TypeScript 6（严格）                                    | `tsconfig.app.json` / `tsconfig.node.json` |
| Lint        | ESLint 10 + eslint-plugin-vue + typescript-eslint       | `eslint.config.js`                         |
| 格式化      | Prettier 3                                              | `.prettierrc.json` / `.prettierignore`     |
| UI 组件库   | antdv-next（Ant Design Vue3，CSS-in-JS，`a-` 前缀）     | `src/App.vue` / `src/main.ts`              |
| Tailwind 桥 | @antdv-next/tailwind（antd 主题变量 → Tailwind 工具类） | `src/style.css` 的 `compat.css` 导入       |
| 原子化样式  | Tailwind CSS 4（Vite 插件，无 PostCSS 依赖）            | `src/style.css` 头部 `@import`             |
| 样式后处理  | PostCSS + Autoprefixer（browserslist 统一声明）         | `postcss.config.js`                        |
| 编辑器      | EditorConfig + VSCode 推荐扩展/保存时自动修复           | `.editorconfig` / `.vscode/`               |
| Git 提交    | Husky + Commitlint（Conventional Commits）+ lint-staged | `.husky/` / `commitlint.config.js`         |

## 快速开始

```bash
npm install          # 安装依赖
npm run dev          # 开发服务器（默认 http://localhost:5173）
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
