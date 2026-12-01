/**
 * 示例用例：验证测试链路本身跑通（别名解析 + TS + node 环境）。
 *
 * 覆盖 src/components/pro-controls/uploadValue.ts 的序列化矩阵——
 * 这是 CQ-03（上传值只存真实 URL、不写 base64）的纯函数基础，改动风险低、
 * 断言明确，适合作为第一条用例建立信心。
 */
import { describe, expect, it } from 'vitest'

import {
  resolvePreviewUrl,
  resolveUploadValue,
  serializeUploadValue,
} from '@/components/pro-controls/uploadValue'

describe('serializeUploadValue', () => {
  it('url 模式只返回首个真实地址，不携带文件名等控件字段', () => {
    const value = serializeUploadValue({ type: 'url' }, [
      { url: '/api/files/a.png', name: 'a.png', size: 1024, ext: 'png' },
      { url: '/api/files/b.png' },
    ])

    expect(value).toBe('/api/files/a.png')
  })

  it('urls-csv 模式用逗号拼接并过滤空地址', () => {
    const value = serializeUploadValue({ type: 'urls-csv' }, [
      { url: '/api/files/a.png' },
      { url: '' },
      { url: '/api/files/b.png' },
    ])

    expect(value).toBe('/api/files/a.png,/api/files/b.png')
  })

  it('urls-array 非空时序列化为字符串数组', () => {
    expect(
      serializeUploadValue({ type: 'urls-array' }, [
        { url: '/api/files/a.png' },
        { url: '/api/files/b.png' },
      ]),
    ).toEqual(['/api/files/a.png', '/api/files/b.png'])
  })

  it('prefixed 非空时输出相对路径数组', () => {
    expect(
      serializeUploadValue({ type: 'prefixed' }, [
        { url: '/upload/a.png' },
        { url: '/upload/b.png' },
      ]),
    ).toEqual(['/upload/a.png', '/upload/b.png'])
  })

  it('files 模式保留元数据，且不写入未提供的字段', () => {
    const value = serializeUploadValue({ type: 'files' }, [
      { url: '/api/files/a.png', name: 'a.png', size: 2048 },
    ])

    expect(value).toEqual([{ url: '/api/files/a.png', name: 'a.png', size: 2048 }])
  })

  it('空列表在单值模式下返回 undefined 而不是空字符串', () => {
    expect(serializeUploadValue({ type: 'url' }, [])).toBeUndefined()
    expect(serializeUploadValue({ type: 'urls-csv' }, [])).toBeUndefined()
    expect(serializeUploadValue({ type: 'urls-array' }, [])).toEqual([])
  })
})

describe('resolveUploadValue', () => {
  it('urls-csv 读回时拆分、去空格、丢弃空段', () => {
    const items = resolveUploadValue({ type: 'urls-csv' }, ' /a.png , ,/b.png ')

    expect(items).toEqual([{ url: '/a.png' }, { url: '/b.png' }])
  })

  it('声明为数组模式但库里存了单个字符串时按单元素回显', () => {
    expect(resolveUploadValue({ type: 'urls-array' }, '/a.png')).toEqual([{ url: '/a.png' }])
  })

  it('prefixed 非空数组按元素回显，过滤空段', () => {
    expect(resolveUploadValue({ type: 'prefixed' }, ['/a.png', '', '/b.png'])).toEqual([
      { url: '/a.png' },
      { url: '/b.png' },
    ])
  })

  it('非字符串与非数组值一律解析为空列表', () => {
    expect(resolveUploadValue({ type: 'url' }, 123)).toEqual([])
    expect(resolveUploadValue({ type: 'urls-array' }, null)).toEqual([])
  })
})

describe('resolvePreviewUrl', () => {
  it('prefixed 模式拼接 baseURL，其余模式原样返回', () => {
    const item = { url: '/upload/a.png' }

    expect(resolvePreviewUrl({ type: 'prefixed' }, '/api/files', item)).toBe(
      '/api/files/upload/a.png',
    )
    expect(resolvePreviewUrl({ type: 'url' }, '/api/files', item)).toBe('/upload/a.png')
  })
})
