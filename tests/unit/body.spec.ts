/**
 * 请求体编码：json / form / multipart 三种形态与空值策略。
 */
import { describe, expect, it } from 'vitest'

import { encodeBody } from '@/api/core/body'

describe('encodeBody', () => {
  it('undefined 表示无请求体，也不带 Content-Type', () => {
    expect(encodeBody(undefined, 'json')).toEqual({ data: undefined })
    expect(encodeBody(undefined, 'form')).toEqual({ data: undefined })
  })

  it('json 原样透传并声明 Content-Type', () => {
    const payload = { name: 'tom', meta: { a: 1 } }

    expect(encodeBody(payload, 'json')).toEqual({
      data: payload,
      contentType: 'application/json;charset=utf-8',
    })
  })

  it('form 转 URLSearchParams：数组重复键、对象 JSON、空值跳过', () => {
    const { data, contentType } = encodeBody(
      { name: 'tom', tags: ['a', 'b'], meta: { x: 1 }, skip: null },
      'form',
    )
    const search = data as URLSearchParams

    expect(contentType).toBe('application/x-www-form-urlencoded;charset=utf-8')
    expect(search.get('name')).toBe('tom')
    expect(search.getAll('tags')).toEqual(['a', 'b'])
    expect(search.get('meta')).toBe('{"x":1}')
    expect(search.has('skip')).toBe(false)
  })

  it('form 已是 URLSearchParams 时原样透传', () => {
    const input = new URLSearchParams('a=1')

    expect(encodeBody(input, 'form').data).toBe(input)
  })

  it('multipart 转 FormData：Blob 原样、普通值序列化，且不写 Content-Type', () => {
    const file = new Blob(['x'])
    const { data, contentType } = encodeBody({ file, tags: ['a', 'b'], n: 1 }, 'multipart')
    const form = data as FormData

    const stored = form.get('file') as Blob

    expect(contentType).toBeUndefined()
    // FormData 会把 Blob 包装成 File（同名同内容），故按内容而非引用断言
    expect(stored).toBeInstanceOf(Blob)
    expect(stored.size).toBe(file.size)
    expect(form.getAll('tags')).toEqual(['a', 'b'])
    expect(form.get('n')).toBe('1')
  })

  it('multipart 已是 FormData 时原样透传', () => {
    const input = new FormData()

    expect(encodeBody(input, 'multipart').data).toBe(input)
  })
})
