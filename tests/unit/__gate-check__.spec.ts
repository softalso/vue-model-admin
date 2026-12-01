import { describe, expect, it } from 'vitest'

describe('gate check', () => {
  it('T17 构造验证：断言失败', () => {
    expect(1).toBe(2)
  })
})
