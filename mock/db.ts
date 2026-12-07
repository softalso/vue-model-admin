/**
 * JsonDb：把 mock/data/*.json 当作一张「数据库表」的读写封装。
 *
 * - 文件不存在时用种子数据落盘（mock/seed.ts），之后用户可手改 json 即改库；
 * - 每次写操作带随机延迟 + 串行写队列，模拟真实磁盘 IO 并避免写竞态；
 * - 缓存常驻内存，写完即更新缓存，读操作零 IO 延迟（但一律补 mock 延迟以贴近真实体验）。
 *
 * 仅 Node 侧使用（consumer 为 vite 插件），不进入前端 bundle。
 *
 * 环境变量：`MOCK_DELAY=0` 时随机 200–500ms 与 load() 的固定 60ms 全部跳过，
 * 供契约测试消除等待；不设时保持 dev 的模拟体验。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import type { StoreFile } from './types.ts'

/** 延迟开关在调用时读取，环境变量在模块加载后、请求发出前设置同样生效 */
function delayDisabled(): boolean {
  return process.env.MOCK_DELAY === '0'
}

/** 模拟磁盘 IO + 网络的延迟（真实后端由耗时承担，这里显式等待以贴近体验） */
function sleep(ms = 200 + Math.floor(Math.random() * 300)): Promise<void> {
  if (delayDisabled()) return Promise.resolve()
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 最大 id（新增/编辑时维护 nextId 游标） */
function maxId<T extends { id: number }>(rows: T[]): number {
  return rows.length ? Math.max(...rows.map((r) => r.id)) : 0
}

/** 表不存在则该记录编号：单用户开发用位掩码即可区分「未找到」与「无写入」 */
export class NotFoundError extends Error {}

/** 表级选项：种子版本变化时对已落盘数据执行一次迁移 */
export interface TableOptions<T> {
  /** 当前种子结构版本；与文件 `_meta.seedVersion` 不一致时触发 migrate */
  seedVersion?: number
  /** 迁移函数：返回迁移后的新行数组，不修改入参；未提供时仅更新版本号 */
  migrate?: (rows: T[]) => T[]
}

export class JsonDb<T extends { id: number }> {
  private cache: T[] | null = null
  /** 写串行化队列：所有写操作按调用顺序落盘，避免交错写坏文件 */
  private queue: Promise<void> = Promise.resolve()
  private readonly filePath: string
  private readonly seed: () => T[]
  private readonly seedVersion?: number
  private readonly migrate?: (rows: T[]) => T[]

  constructor(filePath: string, seed: () => T[], options: TableOptions<T> = {}) {
    this.filePath = filePath
    this.seed = seed
    this.seedVersion = options.seedVersion
    this.migrate = options.migrate
  }

  /** 确保磁盘表存在并读入缓存（首次调用可能触发种子落盘） */
  private async load(): Promise<T[]> {
    if (this.cache) return this.cache
    await sleep(60)
    if (!existsSync(this.filePath)) {
      const rows = this.seed()
      this.cache = rows
      await this.enqueueWrite(rows)
    } else {
      const raw = readFileSync(this.filePath, 'utf8')
      const store = JSON.parse(raw) as StoreFile<T>
      if (!Array.isArray(store.rows)) throw new Error(`mock 表格式异常：${this.filePath}`)
      if (this.seedVersion !== undefined && store._meta?.seedVersion !== this.seedVersion) {
        // 种子结构升级：迁移已有数据并回写版本，避免旧文件永远停留在旧形状
        const migrated = this.migrate ? this.migrate(store.rows) : store.rows
        this.cache = migrated
        await this.enqueueWrite(migrated)
      } else {
        this.cache = store.rows
      }
    }
    return this.cache ?? []
  }

  /** 把一次写盘压入串行队列（缓存与落盘都在队列内完成，读方永远拿到最新缓存） */
  private enqueueWrite(rows: T[]): Promise<void> {
    this.queue = this.queue.then(async () => {
      await sleep()
      mkdirSync(dirname(this.filePath), { recursive: true })
      this.cache = rows
      const store: StoreFile<T> = {
        rows,
        _meta: {
          nextId: maxId(rows) + 1,
          ...(this.seedVersion !== undefined ? { seedVersion: this.seedVersion } : {}),
        },
      }
      writeFileSync(this.filePath, JSON.stringify(store, null, 2), 'utf8')
    })
    return this.queue
  }

  /** 全部行（读缓存，不依赖实际 IO） */
  async list(): Promise<T[]> {
    return this.load()
  }

  /** 新增：分配自增 id，unshift 到表头（模拟“按创建时间倒序”），写盘后返回新行 */
  async create(payload: Record<string, unknown>): Promise<T> {
    const rows = await this.load()
    const row = { id: maxId(rows) + 1, ...payload } as T
    rows.unshift(row)
    await this.enqueueWrite(rows)
    return row
  }

  /** 更新：按 id 合并 patch 后写盘，找不到则抛 NotFoundError */
  async update(id: number, patch: Record<string, unknown>): Promise<T> {
    const rows = await this.load()
    const index = rows.findIndex((r) => r.id === id)
    if (index === -1) throw new NotFoundError(`记录不存在：${id}`)
    const merged = { ...rows[index], ...patch, id } as T
    rows[index] = merged
    await this.enqueueWrite(rows)
    return merged
  }

  /** 单删：返回被删记录，找不到抛 NotFoundError */
  async remove(id: number): Promise<T> {
    const rows = await this.load()
    const index = rows.findIndex((r) => r.id === id)
    if (index === -1) throw new NotFoundError(`记录不存在：${id}`)
    const [removed] = rows.splice(index, 1)
    await this.enqueueWrite(rows)
    return removed
  }

  /**
   * 批删：返回实际删除数量。不存在的 id 静默忽略（批量接口按「尽量删除」处理更接近真实后端）。
   */
  async removeMany(ids: number[]): Promise<number> {
    const rows = await this.load()
    const before = rows.length
    const after = rows.filter((r) => !ids.includes(r.id))
    const deleted = before - after.length
    if (deleted > 0) await this.enqueueWrite(after)
    return deleted
  }
}

/** 便捷构造：dataDir 下某张表 */
export function openTable<T extends { id: number }>(
  dataDir: string,
  name: string,
  seed: () => T[],
  options?: TableOptions<T>,
): JsonDb<T> {
  return new JsonDb<T>(join(dataDir, `${name}.json`), seed, options)
}
