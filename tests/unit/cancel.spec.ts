/**
 * 取消键管理：latest-wins、精确释放、全量取消。
 */
import { afterEach, describe, expect, it } from 'vitest'

import { abortAll, releaseSignal, signalFor } from '@/api/core/cancel'

afterEach(() => {
  abortAll()
})

describe('cancel', () => {
  it('同 key 的新请求会 abort 旧 signal', () => {
    const first = signalFor('list:/users')
    const second = signalFor('list:/users')

    expect(first.aborted).toBe(true)
    expect(second.aborted).toBe(false)
  })

  it('不同 key 互不影响', () => {
    const a = signalFor('a')
    const b = signalFor('b')

    expect(a.aborted).toBe(false)
    expect(b.aborted).toBe(false)
  })

  it('releaseSignal 只释放仍是当前的 signal，避免误删新请求', () => {
    const stale = signalFor('k')
    const current = signalFor('k')

    // stale 已不是当前控制器，释放它不应影响 current
    releaseSignal('k', stale)
    const next = signalFor('k')

    expect(current.aborted).toBe(true) // 仍被注册着，才会被新请求 abort
    expect(next.aborted).toBe(false)
  })

  it('abortAll 取消并清空全部在途请求', () => {
    const a = signalFor('a')
    const b = signalFor('b')

    abortAll()

    expect(a.aborted).toBe(true)
    expect(b.aborted).toBe(true)
  })
})
