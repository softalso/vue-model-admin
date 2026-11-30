/**
 * files 上传/下载契约（T12）：T-14。
 *
 * 覆盖 multipart 上传（字段名 file）→ 落盘 → 回吐 url/name/size/ext → 再按 url 下载字节。
 * 上传目录随 MOCK_DATA_DIR 落到临时目录（mockServer 助手已注入），不污染仓库。
 * 编号缺口裁决见 users.query.spec.ts 文件头。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { HttpClient } from '@/api/core/http'

import { createTestHttp } from '../../helpers/httpClient'
import { startMockServer, type MockServer } from '../../helpers/mockServer'

interface UploadMeta {
  url: string
  name: string
  size: number
  ext: string
}

let mock: MockServer
let client: HttpClient

beforeAll(async () => {
  mock = await startMockServer()
  client = createTestHttp(mock.baseURL)
})

afterAll(() => mock.dispose())

describe('T-14 文件上传/下载契约', () => {
  it('multipart 上传返回 url/name/size/ext，且能按 url 下载原始字节', async () => {
    const content = 'contract-upload-content'
    const form = new FormData()
    form.append('file', new Blob([content], { type: 'text/plain' }), 'contract.txt')

    const meta = await client.request<UploadMeta>({
      method: 'POST',
      url: '/files',
      body: form,
      bodyType: 'multipart',
    })

    expect(meta.name).toBe('contract.txt')
    expect(meta.size).toBe(Buffer.byteLength(content))
    expect(meta.ext).toBe('txt')
    expect(meta.url).toMatch(/^\/api\/files\/[0-9a-f]+\.txt$/)

    const bytes = await client.request<ArrayBuffer>({
      method: 'GET',
      url: meta.url.replace(/^\/api/, ''),
      responseType: 'arraybuffer',
    })

    expect(Buffer.from(bytes).toString('utf8')).toBe(content)
  })

  it('缺少 file 字段时返回 400 validation', async () => {
    await expect(
      client.request({
        method: 'POST',
        url: '/files',
        body: new FormData(),
        bodyType: 'multipart',
        silent: true,
      }),
    ).rejects.toMatchObject({ kind: 'validation', status: 400 })
  })

  it('下载不存在的文件返回 404 http 错误', async () => {
    await expect(
      client.request({
        method: 'GET',
        url: '/files/no-such-file.txt',
        silent: true,
      }),
    ).rejects.toMatchObject({ kind: 'http', status: 404 })
  })
})
