# vue3-ts-starter

开箱即用的 **Vue 3 + TypeScript + Vite** 工程模板，预置完整工程化与代码质量工具链。

## 技术栈

| 类别       | 工具                                                    | 配置                                       |
| ---------- | ------------------------------------------------------- | ------------------------------------------ |
| 框架       | Vue 3（`<script setup>` 组合式 API）                    | `package.json`                             |
| 构建       | Vite 8                                                  | `vite.config.ts`                           |
| 路由       | Vue Router 4                                            | `src/router/index.ts`                      |
| 语言       | TypeScript 6（严格）                                    | `tsconfig.app.json` / `tsconfig.node.json` |
| Lint       | ESLint 10 + eslint-plugin-vue + typescript-eslint       | `eslint.config.js`                         |
| 格式化     | Prettier 3                                              | `.prettierrc.json` / `.prettierignore`     |
| UI 组件库  | Vuetify 4（Material 3，树摇 + 自动导入，mdi 图标）      | `src/plugins/vuetify.ts`                   |
| 原子化样式 | Tailwind CSS 4（Vite 插件，无 PostCSS 依赖）            | `src/style.css` 头部 `@import`             |
| 样式后处理 | PostCSS + Autoprefixer（browserslist 统一声明）         | `postcss.config.js`                        |
| 编辑器     | EditorConfig + VSCode 推荐扩展/保存时自动修复           | `.editorconfig` / `.vscode/`               |
| Git 提交   | Husky + Commitlint（Conventional Commits）+ lint-staged | `.husky/` / `commitlint.config.js`         |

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

- **Vuetify 4 与 Vue 3.5 的已知开发期警告**：`npm run dev` 控制台出现
  `onScopeDispose() is called when there is no active effect scope` /
  `Missing ref owner context` 等警告，属于 Vuetify 4 内部实现基于 Vue 3.5
  运行时的已知噪音（Vuetify 4 的 peer 已为 Vue 3.6 预留），仅存在于开发模式，
  **不影响渲染与功能**，生产构建不会输出。待 Vue 3.6 发布后可 `npm update vue` 消除。
- Tailwind 4 由 `@tailwindcss/vite` 插件直接处理（本身基于 Lightning CSS），
  `postcss.config.js`（autoprefixer）只作用于普通 CSS，二者互不干扰。
- **CSS 级联层顺序（Tailwind + Vuetify 集成的关键）**：两者都使用 CSS
  `@layer`。**Tailwind 必须最先引入**（`src/main.ts` 顶部
  `import './style.css'`），让 Vuetify 的层后声明、获得更高优先级——否则
  Tailwind 的 preflight（`* { border-width: 0 }` 等在 `@layer base`）会压掉
  Vuetify 组件样式（例如 `variant="outlined"` 卡片边框直接消失）。由于层
  优先级 > 选择器特异性，Tailwind 的 `utilities` 层优先级低于 Vuetify，因此
  对 Vuetify 组件内部的样式覆盖请使用组件 prop / scoped CSS，而不是 utility 覆盖。
