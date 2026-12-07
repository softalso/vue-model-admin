/**
 * 角色 / 账号种子迁移：历史 roles.json / accounts.json 的结构修复与版本回写。
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it, vi } from 'vitest'

import { openTable } from '../../mock/db.ts'
import { migrateAccounts, migrateRoles, type MockAccount, type RoleRow } from '../../mock/roles.ts'

function role(overrides: Partial<RoleRow>): RoleRow {
  return {
    id: 1,
    code: 'custom',
    name: '自定义',
    system: false,
    menus: [],
    permissions: [],
    ...overrides,
  }
}

describe('migrateRoles', () => {
  it('清洗已下线菜单与非法动作，admin 恒为系统角色且不落权限', () => {
    const rows = [
      role({
        id: 1,
        code: 'admin',
        system: false,
        menus: ['model.users'],
        permissions: ['model.users:edit', 'system.roles:view'],
      }),
      role({
        id: 2,
        code: 'ops',
        menus: ['model.users', 'model.removed'],
        permissions: ['model.users:edit', 'model.users:view', 'model.removed:view'],
      }),
    ]

    const migrated = migrateRoles(rows)

    expect(migrated.find((item) => item.code === 'admin')).toMatchObject({
      system: true,
      menus: [],
      permissions: [],
    })
    expect(migrated.find((item) => item.code === 'ops')).toMatchObject({
      system: false,
      menus: ['model.users'],
      permissions: ['model.users:edit', 'model.users:view'],
    })
  })

  it('缺失的 admin / viewer 系统角色会补种，重复编码只保留第一条', () => {
    const migrated = migrateRoles([
      role({ id: 1, code: 'ops', name: '运维' }),
      role({ id: 2, code: 'ops', name: '重复' }),
    ])

    expect(migrated.filter((item) => item.code === 'ops')).toHaveLength(1)
    expect(migrated.find((item) => item.code === 'ops')?.name).toBe('运维')
    expect(migrated.find((item) => item.code === 'admin')?.system).toBe(true)
    expect(migrated.find((item) => item.code === 'viewer')?.system).toBe(true)
  })
})

describe('migrateAccounts', () => {
  function account(overrides: Partial<MockAccount>): MockAccount {
    return {
      id: 1,
      username: 'custom',
      password: 'x',
      name: '自定义',
      roleCode: 'viewer',
      ...overrides,
    }
  }

  it('admin 账号强制绑定 admin 角色，重复账号丢弃', () => {
    const migrated = migrateAccounts([
      account({ id: 1, username: 'admin', roleCode: 'viewer' }),
      account({ id: 2, username: 'editor', roleCode: 'auditor' }),
      account({ id: 3, username: 'editor', roleCode: 'viewer' }),
    ])

    expect(migrated.find((item) => item.username === 'admin')?.roleCode).toBe('admin')
    expect(migrated.filter((item) => item.username === 'editor')).toHaveLength(1)
    expect(migrated.find((item) => item.username === 'editor')?.roleCode).toBe('auditor')
  })

  it('缺失的演示账号会补种且 id 不冲突', () => {
    const migrated = migrateAccounts([account({ id: 9, username: 'custom' })])

    expect(migrated.map((item) => item.username)).toEqual(
      expect.arrayContaining(['custom', 'admin', 'editor', 'viewer']),
    )
    expect(new Set(migrated.map((item) => item.id)).size).toBe(migrated.length)
  })
})

describe('JsonDb 种子版本迁移', () => {
  interface Row {
    id: number
    value: string
  }

  it('文件版本落后时执行迁移并回写 seedVersion', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'vma-db-'))
    const previous = process.env.MOCK_DELAY
    process.env.MOCK_DELAY = '0'
    try {
      writeFileSync(
        join(dir, 'items.json'),
        JSON.stringify({ rows: [{ id: 1, value: 'old' }], _meta: { nextId: 2 } }),
        'utf8',
      )
      const migrate = vi.fn((rows: Row[]) => rows.map((row) => ({ ...row, value: 'migrated' })))
      const table = openTable<Row>(dir, 'items', () => [{ id: 1, value: 'seed' }], {
        seedVersion: 2,
        migrate,
      })

      await expect(table.list()).resolves.toEqual([{ id: 1, value: 'migrated' }])
      expect(migrate).toHaveBeenCalledTimes(1)

      const stored = JSON.parse(readFileSync(join(dir, 'items.json'), 'utf8')) as {
        _meta: { seedVersion?: number }
      }
      expect(stored._meta.seedVersion).toBe(2)
    } finally {
      process.env.MOCK_DELAY = previous
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('版本一致时不重复迁移', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'vma-db-'))
    const previous = process.env.MOCK_DELAY
    process.env.MOCK_DELAY = '0'
    try {
      writeFileSync(
        join(dir, 'items.json'),
        JSON.stringify({ rows: [{ id: 1, value: 'kept' }], _meta: { nextId: 2, seedVersion: 3 } }),
        'utf8',
      )
      const migrate = vi.fn((rows: Row[]) => rows)
      const table = openTable<Row>(dir, 'items', () => [], { seedVersion: 3, migrate })

      await expect(table.list()).resolves.toEqual([{ id: 1, value: 'kept' }])
      expect(migrate).not.toHaveBeenCalled()
    } finally {
      process.env.MOCK_DELAY = previous
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
