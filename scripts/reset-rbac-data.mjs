/**
 * 重置 RBAC 运行时数据：删除 roles.json / accounts.json，下次启动按最新种子重建。
 *
 * 默认操作 `mock/data`；若设置了 `MOCK_DATA_DIR` 则操作该目录。
 * 只删除角色与账号表，不触碰 8 张业务表数据。
 */
import { rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const dataDir = process.env.MOCK_DATA_DIR?.trim()
  ? resolve(process.env.MOCK_DATA_DIR.trim())
  : fileURLToPath(new URL('../mock/data/', import.meta.url))

for (const name of ['roles.json', 'accounts.json']) {
  const file = resolve(dataDir, name)
  rmSync(file, { force: true })
  console.log(`removed ${file}`)
}

console.log('RBAC 数据已重置，重启 dev server 后按当前种子重建。')
