/**
 * Mock 后端运行时路径的单一来源。
 *
 * 数据目录 / 上传目录被多个模块（routes / roles / files）共用，统一在此解析，
 * 避免各模块重复读取环境变量导致口径漂移。
 *
 * 环境变量（测试用；测试需在动态 import() 之前设置）：
 * - `MOCK_DATA_DIR`：数据目录覆盖（默认为 mock/data）；
 * - `MOCK_UPLOAD_DIR`：上传目录直接覆盖；未设时跟随 `<MOCK_DATA_DIR>/uploads`。
 */
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** 业务表 / 角色表数据目录（MOCK_DATA_DIR 优先，默认 mock/data） */
export const DATA_DIR = process.env.MOCK_DATA_DIR?.trim()
  ? resolve(process.env.MOCK_DATA_DIR.trim())
  : fileURLToPath(new URL('./data/', import.meta.url))

/** 上传落盘根目录：MOCK_UPLOAD_DIR > MOCK_DATA_DIR/uploads > mock/data/uploads */
function resolveUploadDir(): string {
  const override = process.env.MOCK_UPLOAD_DIR?.trim()
  if (override) return resolve(override)
  const dataDir = process.env.MOCK_DATA_DIR?.trim()
  if (dataDir) return resolve(dataDir, 'uploads')
  return fileURLToPath(new URL('./data/uploads/', import.meta.url))
}

/** 上传落盘根目录（默认 mock/data/uploads/） */
export const UPLOAD_DIR = resolveUploadDir()
