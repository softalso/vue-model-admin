/**
 * users 写契约（T12）：T-07 / T-08 / T-09 / T-10。
 *
 * 覆盖「normalizePayload → 传输层编码 → 真实 mock 写入 → 列表回读」完整链路。
 * 每个用例自建唯一 username，避免依赖执行顺序或前序删除结果。
 * 编号缺口裁决见 users.query.spec.ts 文件头。
 */
import type { AxiosResponse } from 'axios'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { defaultConfig, resolveConfig } from '@/api/config'
import type { HttpClient } from '@/api/core/http'
import { normalizePayload } from '@/api/normalize'
import type { TableApi } from '@/api/table'
import { createTableApi } from '@/api/table'
import type { UserRow } from '@/modules/users/model'
import { usersModel } from '@/modules/users/model'

import { createTestHttp } from '../../helpers/httpClient'
import { startMockServer, type MockServer } from '../../helpers/mockServer'

let mock: MockServer
let client: HttpClient
let api: TableApi<UserRow>

beforeAll(async () => {
  mock = await startMockServer()
  client = createTestHttp(mock.baseURL)
  api = createTableApi<UserRow>(client, '/users', defaultConfig)
})

afterAll(() => mock.dispose())

/** 按 schema 生成新增载荷（空值省略，数字字符串转 number） */
function createPayload(username: string, extra: Record<string, unknown> = {}) {
  return normalizePayload(
    { username, name: username, email: `${username}@example.com`, ...extra },
    usersModel.fields,
    { mode: 'create' },
  )
}

/** 按登录名回读一条（列表过滤契约顺带覆盖） */
async function findByUsername(username: string): Promise<UserRow | undefined> {
  const { rows } = await api.list({
    filters: [{ field: 'username', op: 'eq', value: username }],
    page: { index: 1, size: 20 },
  })
  return rows[0]
}

describe('T-07 新增契约', () => {
  it('JSON + Content-Type，返回服务端分配 id 与默认值', async () => {
    const payload = createPayload('contract_t07', {
      balance: '123.45',
      score: '88',
      status: 'active',
      isVip: 'true',
      tags: ['核心'],
      birthDate: '1990-01-01',
    })
    expect(payload).toMatchObject({
      username: 'contract_t07',
      balance: 123.45,
      score: 88,
      isVip: true,
    })
    expect(payload).not.toHaveProperty('id')

    const response = await client.request<AxiosResponse<{ code: number; data: UserRow }>>({
      method: 'POST',
      url: '/users',
      body: payload,
      raw: true,
    })

    expect(response.status).toBe(201)
    expect(response.config.headers.get('Content-Type')).toContain('application/json')
    expect(response.data.code).toBe(0)

    const created = response.data.data
    expect(created.id).toBeGreaterThan(0)
    expect(created).toMatchObject({
      username: 'contract_t07',
      name: 'contract_t07',
      balance: 123.45,
      score: 88,
      isVip: true,
      status: 'active',
    })

    const saved = await findByUsername('contract_t07')
    expect(saved?.id).toBe(created.id)
    expect(saved?.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('T-08 编辑清空契约', () => {
  it("edit 载荷显式提交 '' / null / []，回读为空", async () => {
    const created = await api.create(
      createPayload('contract_t08', {
        name: '待清空',
        remark: '待清空备注',
        score: '99',
        isVip: 'true',
        tags: ['核心'],
      }),
    )

    const editPayload = normalizePayload(
      {
        username: 'contract_t08',
        name: '   ',
        remark: '   ',
        score: '   ',
        isVip: null,
        tags: [],
        balance: '',
      },
      usersModel.fields,
      { mode: 'edit' },
    )

    expect(editPayload.name).toBe('')
    expect(editPayload.remark).toBe('')
    expect(editPayload.score).toBeNull()
    expect(editPayload.isVip).toBe(false)
    expect(editPayload.tags).toEqual([])

    const updated = await api.update(created.id, editPayload)
    expect(updated).toMatchObject({ name: '', remark: '', score: null, isVip: false, tags: [] })

    const saved = await findByUsername('contract_t08')
    expect(saved).toMatchObject({ name: '', remark: '', score: null, isVip: false, tags: [] })
  })
})

describe('T-09 单删契约', () => {
  it('DELETE /users/:id 后列表刷新不再包含该行', async () => {
    const created = await api.create(createPayload('contract_t09'))

    await api.remove(created.id)

    const { rows, total } = await api.list({
      filters: [{ field: 'username', op: 'eq', value: 'contract_t09' }],
      page: { index: 1, size: 20 },
    })
    expect(total).toBe(0)
    expect(rows).toEqual([])
  })
})

describe('T-10 批量删除契约', () => {
  it('comma 格式 ids=1,2,3 删除全部目标行', async () => {
    const users = [
      await api.create(createPayload('contract_t10a')),
      await api.create(createPayload('contract_t10b')),
      await api.create(createPayload('contract_t10c')),
    ]

    const deleted = await api.batchRemove(users.map((row) => row.id))

    expect(deleted).toBe(3)
    for (const row of users) {
      expect(await findByUsername(String(row.username))).toBeUndefined()
    }
  })

  it('repeat 格式 ids=1&ids=2 同样删除全部目标行', async () => {
    const users = [
      await api.create(createPayload('contract_t10r1')),
      await api.create(createPayload('contract_t10r2')),
    ]
    const repeatApi = createTableApi<UserRow>(
      client,
      '/users',
      resolveConfig(defaultConfig, { query: { idsFormat: 'repeat' } }),
    )

    const deleted = await repeatApi.batchRemove(users.map((row) => row.id))

    expect(deleted).toBe(2)
    for (const row of users) {
      expect(await findByUsername(String(row.username))).toBeUndefined()
    }
  })
})
