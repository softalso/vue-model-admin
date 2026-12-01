// @vitest-environment jsdom
/**
 * ProSearch 组件用例（T14）。
 *
 * 覆盖：7 种控件按 type 渲染 / 折叠展开 / 重置 / 空值清洗 / initialValues 仅在初始化时合并。
 * 需要 jsdom：组件渲染与表单交互。
 */
import { mount } from '@vue/test-utils'
import {
  Cascader,
  DatePicker,
  Form,
  Input,
  Select,
  TimePicker,
  TimeRangePicker,
  TreeSelect,
} from 'antdv-next'
import type { Component } from 'vue'
import { nextTick } from 'vue'
import { describe, expect, it } from 'vitest'

import ProSearch from '@/c/pro-search/ProSearch.vue'
import type { SearchField, SearchFieldType } from '@/c/pro-search/types'
import { i18n } from '@/locales'

/** 挂载搜索区（统一注入 i18n；组件内 useI18n 不可缺） */
function mountSearch(props: Record<string, unknown>) {
  return mount(ProSearch, {
    props,
    global: { plugins: [i18n] },
  })
}

/** 按 type 生成最小字段定义 */
function field(type: SearchFieldType, extra: Partial<SearchField> = {}): SearchField {
  return { field: 'q', label: type, type, ...extra }
}

const controlCases: Array<[string, SearchFieldType, Component]> = [
  ['input', 'input', Input],
  ['select', 'select', Select],
  ['date-range', 'date-range', DatePicker.RangePicker],
  ['cascader', 'cascader', Cascader],
  ['tree-select', 'tree-select', TreeSelect],
  ['time', 'time', TimePicker],
  ['time-range', 'time-range', TimeRangePicker],
]

describe('ProSearch 控件渲染', () => {
  it.each(controlCases)('%s 类型渲染对应控件', async (_name, type, control) => {
    const wrapper = mountSearch({ fields: [field(type)] })

    expect(wrapper.findComponent(control).exists()).toBe(true)

    wrapper.unmount()
  })
})

describe('ProSearch 折叠与重置', () => {
  const manyFields: SearchField[] = Array.from({ length: 7 }, (_v, i) =>
    field('input', { field: `q${i}`, label: `Q${i}` }),
  )

  it('超过 maxVisible 时折叠，点击后展开再收起', async () => {
    const wrapper = mountSearch({ fields: manyFields, maxVisible: 6 })

    expect(wrapper.findAll('.ant-form-item')).toHaveLength(6)

    // 输入框的清除图标也是 button（无文本），按「有文本」筛出搜索/重置/展开动作按钮
    const buttons = wrapper.findAll('button').filter((button) => button.text().trim().length > 0)
    await buttons[2]?.trigger('click')
    expect(wrapper.findAll('.ant-form-item')).toHaveLength(7)

    await buttons[2]?.trigger('click')
    expect(wrapper.findAll('.ant-form-item')).toHaveLength(6)

    wrapper.unmount()
  })

  it('点击重置按钮上抛 reset 事件', async () => {
    const wrapper = mountSearch({ fields: [field('input', { field: 'name' })] })
    wrapper.vm.setFieldsValue({ name: 'tom' })

    const buttons = wrapper.findAll('button').filter((button) => button.text().trim().length > 0)
    await buttons[1]?.trigger('click')

    expect(wrapper.emitted('reset')).toHaveLength(1)
    expect(wrapper.emitted('search')).toBeUndefined()

    wrapper.unmount()
  })
})

describe('ProSearch 提交清洗', () => {
  it('空白字符串与空数组不进入提交参数，0 / false 保留', async () => {
    const wrapper = mountSearch({ fields: [field('input', { field: 'name' })] })

    wrapper.findComponent(Form).vm.$emit('finish', {
      name: '   ',
      tags: [],
      remark: ['', '  '],
      age: 0,
      active: false,
    })
    await nextTick()

    expect(wrapper.emitted('search')?.at(-1)?.[0]).toEqual({ age: 0, active: false })

    wrapper.unmount()
  })

  it('initialValues 只在初始化时合并，后续变更不覆盖已填值', async () => {
    const wrapper = mountSearch({
      fields: [field('input', { field: 'name' })],
      initialValues: { name: 'first' },
    })

    expect(wrapper.vm.getValues()).toMatchObject({ name: 'first' })

    await wrapper.setProps({ initialValues: { name: 'second' } })
    expect(wrapper.vm.getValues()).toMatchObject({ name: 'first' })

    wrapper.unmount()
  })
})
