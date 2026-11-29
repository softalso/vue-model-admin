/**
 * 选项统一解析层：统一源（optionsRequest）与表单专属源（formOptions.request）的
 * 拉取、缓存、并发去重、失败重试、批量预拉。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  loadedFormOptions,
  loadedOptions,
  optionStore,
  preloadFieldOptions,
  resolveFieldOptions,
  resolveFormOptions,
} from '@/models/options'
import type { FieldDef, SearchOption } from '@/models/types'

/** 造一个最小 FieldDef */
function field(partial: Partial<FieldDef> & Pick<FieldDef, 'prop' | 'kind'>): FieldDef {
  return { label: partial.prop, ...partial }
}

const OPTIONS: SearchOption[] = [{ label: 'A', value: 'a' }]

beforeEach(() => {
  optionStore.clear()
})

describe('resolveFieldOptions / loadedOptions', () => {
  it('没有统一源时返回 undefined', () => {
    const target = field({ prop: 'name', kind: 'text' })

    expect(resolveFieldOptions(target)).toBeUndefined()
    expect(loadedOptions(target)).toBeUndefined()
  })

  it('拉取前 loadedOptions 为空，拉取后命中共享 store', async () => {
    const fetcher = vi.fn(async () => OPTIONS)
    const target = field({
      prop: 'category',
      kind: 'select',
      optionsRequest: { key: 'field-basic', fetcher },
    })

    expect(loadedOptions(target)).toBeUndefined()
    await resolveFieldOptions(target)

    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(loadedOptions(target)).toEqual(OPTIONS)
    expect(optionStore.get('field-basic')).toEqual(OPTIONS)
  })

  it('命中缓存后不再重复请求', async () => {
    const fetcher = vi.fn(async () => OPTIONS)
    const target = field({
      prop: 'category',
      kind: 'select',
      optionsRequest: { key: 'field-cached', fetcher },
    })

    await resolveFieldOptions(target)
    await resolveFieldOptions(target)

    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('并发请求按 key 去重，共用同一个 Promise', async () => {
    let settle!: (value: SearchOption[]) => void
    const fetcher = vi.fn(
      () =>
        new Promise<SearchOption[]>((resolve) => {
          settle = resolve
        }),
    )
    const target = field({
      prop: 'category',
      kind: 'select',
      optionsRequest: { key: 'field-concurrent', fetcher },
    })

    const first = resolveFieldOptions(target)
    const second = resolveFieldOptions(target)
    settle(OPTIONS)
    await Promise.all([first, second])

    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(loadedOptions(target)).toEqual(OPTIONS)
  })

  it('失败时不写缓存且不抛出，下次消费会重试', async () => {
    const fetcher = vi
      .fn<() => Promise<SearchOption[]>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(OPTIONS)
    const target = field({
      prop: 'category',
      kind: 'select',
      optionsRequest: { key: 'field-retry', fetcher },
    })

    await expect(resolveFieldOptions(target)).resolves.toBeUndefined()
    expect(loadedOptions(target)).toBeUndefined()

    await resolveFieldOptions(target)

    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(loadedOptions(target)).toEqual(OPTIONS)
  })
})

describe('resolveFormOptions / loadedFormOptions', () => {
  it('表单专属源优先，且使用 #form:<prop> 私钥隔离', async () => {
    const fetcher = vi.fn(async () => OPTIONS)
    const target = field({
      prop: 'category',
      kind: 'select',
      formOptions: { request: fetcher },
    })

    expect(loadedFormOptions(target)).toBeUndefined()
    await resolveFormOptions(target)

    expect(loadedFormOptions(target)).toEqual(OPTIONS)
    expect(optionStore.get('#form:category')).toEqual(OPTIONS)
    // 不该污染字段级统一源
    expect(loadedOptions(target)).toBeUndefined()
  })

  it('没有表单专属源时回退到字段级统一源', async () => {
    const fetcher = vi.fn(async () => OPTIONS)
    const target = field({
      prop: 'category',
      kind: 'select',
      optionsRequest: { key: 'field-fallback', fetcher },
    })

    await resolveFormOptions(target)

    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(loadedFormOptions(target)).toEqual(OPTIONS)
  })

  it('两者都没有时返回 undefined', () => {
    expect(resolveFormOptions(field({ prop: 'name', kind: 'text' }))).toBeUndefined()
  })
})

describe('preloadFieldOptions', () => {
  it('只对存在数据源的字段发起预拉，并共享缓存', async () => {
    const shared = vi.fn(async () => OPTIONS)
    const formOnly = vi.fn(async () => [{ label: 'B', value: 'b' }])
    const fields = [
      field({
        prop: 'a',
        kind: 'select',
        optionsRequest: { key: 'preload-shared', fetcher: shared },
      }),
      field({ prop: 'b', kind: 'select', formOptions: { request: formOnly } }),
      field({ prop: 'c', kind: 'text' }),
    ]

    const tasks = preloadFieldOptions(fields)
    expect(tasks).toHaveLength(2)
    await Promise.all(tasks)

    expect(shared).toHaveBeenCalledTimes(1)
    expect(formOnly).toHaveBeenCalledTimes(1)
    expect(loadedOptions(fields[0])).toEqual(OPTIONS)
    expect(loadedFormOptions(fields[1])).toEqual([{ label: 'B', value: 'b' }])
  })
})
