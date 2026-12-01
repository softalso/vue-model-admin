# 端到端用例目录（T07 骨架）

目前没有 E2E 运行器（Playwright 尚未接入），本目录仅占位，避免后续用例无处可放。
按 docs/testing-standards.md §3.1，命名形如 `orders.crud.spec.ts`，由 T19 起随业务模块补。

T19 状态：`users.crud.spec.ts` 与 `orders.crud.spec.ts` 已按批次 A 建占位。
2026-12-01 决策为**暂不接入 Playwright**，两条用例继续保留带 T19 跟踪的占位，待 T22 巡检前重新评估。
应用当前无登录页与路由守卫；重启接入时需用 `MOCK_DATA_DIR` 临时目录 + `MOCK_DELAY=0`，避免写入 `mock/data`。
