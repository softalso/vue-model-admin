// @vitest-environment jsdom
/**
 * ModelCellValue 组件用例（T21 / CQ-13）。
 *
 * 重点：长文本截断、JSON 大对象的 cell 摘要与 detail 完整块、日期时间原样展示。
 * 覆盖 CQ-13 记录的大对象渲染行为，只做行为断言，不承诺性能指标。
 * 需要 jsdom：组件渲染。
 */
import { mount } from '@vue/test-utils'
import { Tooltip } from 'antdv-next'
import { describe, expect, it } from 'vitest'

import ModelCellValue from '@/c/model-crud/cell/ModelCellValue.vue'
import type { FieldDef } from '@/models/types'
import { articlesFields } from '@/modules/articles/model'
import { contactsFields } from '@/modules/contacts/model'
import { logsFields } from '@/modules/logs/model'
import { tasksFields } from '@/modules/tasks/model'

/** 按 prop 取模型字段声明 */
function fieldOf(fields: readonly FieldDef[], prop: string): FieldDef {
  const field = fields.find((item) => item.prop === prop)
  if (!field) throw new Error(`模型缺少字段：${prop}`)
  return field
}

/** 挂载单元格渲染核 */
function mountCell(field: FieldDef, value: unknown, variant: 'cell' | 'detail' = 'cell') {
  return mount(ModelCellValue, { props: { field, value, variant } })
}

describe('ModelCellValue 长文本', () => {
  it('cell 态截断到 80 字符并保留完整 tooltip', () => {
    const content = 'A'.repeat(120)
    const wrapper = mountCell(fieldOf(articlesFields, 'content'), content)

    expect(wrapper.text()).toBe(`${'A'.repeat(80)}…`)
    expect(wrapper.getComponent(Tooltip).props('title')).toBe(content)
  })

  it('detail 态展示完整长文本，不做截断', () => {
    const content = `${'A'.repeat(120)}结尾`
    const wrapper = mountCell(fieldOf(articlesFields, 'content'), content, 'detail')

    expect(wrapper.text()).toBe(content)
    expect(wrapper.text()).not.toContain('…')
  })
})

describe('ModelCellValue JSON 大对象（CQ-13）', () => {
  it('cell 态对嵌套对象生成 60 字符摘要并保留完整 tooltip', () => {
    const device = {
      ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      os: 'Windows',
      browser: 'Chrome',
    }
    const wrapper = mountCell(fieldOf(logsFields, 'device'), device)
    const full = JSON.stringify(device, null, 2)

    expect(full.length).toBeGreaterThan(60)
    expect(wrapper.find('code').text()).toBe(`${full.slice(0, 60)}…`)
    expect(wrapper.getComponent(Tooltip).props('title')).toBe(full)
  })

  it('detail 态完整渲染嵌套数组 JSON，保留缩进与全部条目', () => {
    const changes = [
      { at: '2025-01-01 10:00:00', by: '张伟', note: '补充验收标准' },
      { at: '2025-01-02 11:00:00', by: '王芳', note: '调整排期' },
      { at: '2025-01-03 12:00:00', by: '李娜', note: '补充联调记录' },
    ]
    const wrapper = mountCell(fieldOf(tasksFields, 'changes'), changes, 'detail')
    const rendered = wrapper.find('pre').element.textContent ?? ''

    expect(rendered).toBe(JSON.stringify(changes, null, 2))
    expect(rendered).toContain('\n  {')
    expect(rendered).toContain('补充验收标准')
    expect(rendered).toContain('补充联调记录')
  })

  it('空 JSON 值在两种状态下都给出占位而不是渲染 undefined', () => {
    const field = fieldOf(logsFields, 'detail')

    expect(mountCell(field, null).text()).toBe('—')
    expect(mountCell(field, undefined, 'detail').text()).toBe('—')
  })
})

describe('ModelCellValue 日期时间', () => {
  it('cell 与 detail 均按原始线值展示，保留时分秒', () => {
    const occurredAt = '2025-03-03 20:14:26'
    const field = fieldOf(logsFields, 'occurredAt')

    expect(mountCell(field, occurredAt).text()).toBe(occurredAt)
    expect(mountCell(field, occurredAt, 'detail').text()).toBe(occurredAt)
  })

  it('跟进时间为空时展示空串，不出现 null / undefined 文案', () => {
    const field = fieldOf(contactsFields, 'lastContactAt')
    const wrapper = mountCell(field, null, 'detail')

    expect(wrapper.text()).toBe('')
    expect(wrapper.text()).not.toContain('null')
    expect(wrapper.text()).not.toContain('undefined')
  })
})
