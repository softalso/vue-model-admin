# T08 mock 可测性改造

- 阶段：2（M3）
- 优先级：P0
- 依赖：无
- 关联缺陷：D7、D8、D9

## 背景

契约测试必须复用真实 `mock/routes.ts`，但当前 mock 服务不可测：

1. `DATA_DIR`、`TABLES`、`UPLOAD_DIR` 都是模块加载期常量，环境变量必须在动态 `import()` 之前设置，静态 import 会提前固化。
2. `mock/db.ts` 有随机 200–500ms 与固定 60ms 延迟，测试慢且不稳定。
3. `mock/data` 下 users/orders/products 三个文件仍被 git 跟踪，与 `.gitignore` 规则冲突，测试误写会污染仓库。

## 范围

- [x] `mock/routes.ts`
  - [x] `DATA_DIR` 支持 `process.env.MOCK_DATA_DIR`
  - [x] `TABLES` 改为惰性初始化，避免模块加载即建表
- [x] `mock/files.ts`
  - [x] `UPLOAD_DIR` 支持环境变量覆盖（`MOCK_UPLOAD_DIR` 优先，未设时跟随 `MOCK_DATA_DIR/uploads`）
- [x] `mock/db.ts`
  - [x] `MOCK_DELAY=0` 时跳过随机延迟
  - [x] `load()` 的固定 60ms 同样受开关控制
- [x] 仓库清理
  - [x] 处理三个已跟踪的 `mock/data/*.json`（已 `git rm --cached` 取消跟踪，本地文件保留）
  - [x] 确认 `.gitignore` 与跟踪状态一致（`mock/data/` 规则未变，取消跟踪后生效）

## 交付标准

1. 设置 `MOCK_DATA_DIR` 后，读写只发生在临时目录。
2. `MOCK_DELAY=0` 时单次请求无额外等待，契约用例整体耗时下降可量化。
3. 连续两次运行契约测试，`mock/data` 与 `mock/data/uploads` 零改动（`git status` 干净）。
4. dev server 行为不变：不设环境变量时仍读写 `mock/data`。

## 验证方式

```bash
$env:MOCK_DATA_DIR="<temp>"; $env:MOCK_DELAY="0"; pnpm exec vitest run tests/integration/contract
git status --short mock/
```

## 验证记录（2026-11-30）

用临时脚本起真实 `handleRequest`（只设 `MOCK_DATA_DIR` / `MOCK_DELAY`，不新增用例）实测：

| 场景                                   | 默认延迟 | `MOCK_DELAY=0` |
| -------------------------------------- | -------- | -------------- |
| 连续 3 次 POST 新增（含首次建表落盘）  | 1550ms   | 23ms           |
| `GET /api/products/options/categories` | 698ms    | 3ms            |

- 读写仅发生在 `MOCK_DATA_DIR` 指向的临时目录（仅被访问的 `users` / `products` 建表，惰性生效）；
  上传/下载均落临时目录，进程结束即清理。
- 不设环境变量时 `UPLOAD_DIR` 仍为 `mock/data/uploads/`，`GET /api/users` 读取现有数据且无写入。
- `git status --short mock/` 无运行期新增/改动，仅剩本任务的三处源码修改与三个 `D`（取消跟踪）。
- 全量 `pnpm test:run`：213 passed / 2 skipped；`pnpm type-check`、eslint、prettier 均通过。

## 文档同步

- `mock/routes.ts` / `mock/db.ts` / `mock/files.ts` 顶部注释补充环境变量说明。

## 风险

- 惰性初始化若处理不当，会让 dev server 首次请求变慢或重复建表，需保留进程内单例。
- 取消跟踪已入库文件属于仓库级变更，需单独确认后执行，不能与本任务的其他改动混在同一提交。
