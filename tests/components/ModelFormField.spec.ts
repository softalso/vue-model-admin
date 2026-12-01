// @vitest-environment jsdom
/**
 * ModelFormField 组件用例（T15）。
 *
 * 覆盖：字段 kind → 控件映射、选项优先级（远程覆盖静态，CQ-06）。
 * 需要 jsdom：表单字段渲染。
 */
import { mount } from '@vue/test-utils'
import { DatePicker, Input, InputNumber, Select, Switch } from 'antdv-next'
import { nextTick, reactive } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'

import FormUpload from '@/c/pro-controls/FormUpload.vue'
import ModelFormField from '@/c/model-crud/form/ModelFormField.vue'
import { i18n } from '@/locales'
import { optionStore, resolveFormOptions } from '@/models/options'
import type { FieldDef, FieldRenderState } from '@/models/types'

/** 挂载单个表单字段 */
function mountField(field: FieldDef, extra: Record<string, unknown> = {}) {
  return mount(ModelFormField, {
    props: { field, model: reactive({}), ...extra },
    global: { plugins: [i18n] },
  })
}

beforeEach(() => {
  optionStore.clear()
})

const kindCases: Array<[string, FieldDef, (wrapper: ReturnType<typeof mount>) => void]> = [
  [
    'text',
    { prop: 'q', label: 'Q', kind: 'text' },
    (wrapper) => expect(wrapper.findComponent(Input).exists()).toBe(true),
  ],
  [
    'number',
    { prop: 'q', label: 'Q', kind: 'number' },
    (wrapper) => expect(wrapper.findComponent(InputNumber).exists()).toBe(true),
  ],
  [
    'money',
    { prop: 'q', label: 'Q', kind: 'money' },
    (wrapper) => expect(wrapper.findComponent(InputNumber).exists()).toBe(true),
  ],
  [
    'select',
    { prop: 'q', label: 'Q', kind: 'select' },
    (wrapper) => expect(wrapper.findComponent(Select).exists()).toBe(true),
  ],
  [
    'boolean',
    { prop: 'q', label: 'Q', kind: 'boolean' },
    (wrapper) => expect(wrapper.findComponent(Switch).exists()).toBe(true),
  ],
  [
    'date',
    { prop: 'q', label: 'Q', kind: 'date' },
    (wrapper) => expect(wrapper.findComponent(DatePicker).exists()).toBe(true),
  ],
  [
    'longtext',
    { prop: 'q', label: 'Q', kind: 'longtext' },
    (wrapper) => expect(wrapper.find('textarea').exists()).toBe(true),
  ],
  [
    'image',
    { prop: 'q', label: 'Q', kind: 'image' },
    (wrapper) => expect(wrapper.findComponent(FormUpload).exists()).toBe(true),
  ],
]

describe('ModelFormField 控件映射', () => {
  it.each(kindCases)('%s kind 渲染对应控件', (_name, field, assertControl) => {
    const wrapper = mountField(field)
    assertControl(wrapper)
    wrapper.unmount()
  })

  it('tag kind 使用多选 Select', () => {
    const wrapper = mountField({ prop: 'q', label: 'Q', kind: 'tag' })

    expect(wrapper.findComponent(Select).props('mode')).toBe('multiple')

    wrapper.unmount()
  })
})

describe('ModelFormField 选项优先级（CQ-06）', () => {
  const remote = [{ label: 'Remote', value: 'remote' }]
  const staticOptions = [{ label: 'Static', value: 'static' }]

  it('远程结果覆盖 formOptions.options 静态选项', async () => {
    const field: FieldDef = {
      prop: 'status',
      label: 'Status',
      kind: 'select',
      formOptions: {
        options: staticOptions,
        request: async () => remote,
      },
    }
    await resolveFormOptions(field)

    const wrapper = mountField(field)
    expect(wrapper.findComponent(Select).props('options')).toEqual(remote)

    wrapper.unmount()
  })

  it('effect 动态 options 优先级最高', async () => {
    const field: FieldDef = {
      prop: 'status',
      label: 'Status',
      kind: 'select',
      formOptions: {
        options: staticOptions,
        request: async () => remote,
      },
    }
    await resolveFormOptions(field)
    const dynamic = [{ label: 'Dynamic', value: 'dynamic' }]
    const renderState: Partial<FieldRenderState> = { visible: true, props: { options: dynamic } }

    const wrapper = mountField(field, { renderState })
    expect(wrapper.findComponent(Select).props('options')).toEqual(dynamic)

    wrapper.unmount()
  })

  it('无远程结果时回退静态 options', () => {
    const field: FieldDef = {
      prop: 'status',
      label: 'Status',
      kind: 'select',
      formOptions: { options: staticOptions },
    }

    const wrapper = mountField(field)
    expect(wrapper.findComponent(Select).props('options')).toEqual(staticOptions)

    wrapper.unmount()
  })

  it('远程结果写入共享 store 后同字段复用同一份数据', async () => {
    const field: FieldDef = {
      prop: 'status',
      label: 'Status',
      kind: 'select',
      formOptions: { request: async () => remote },
    }

    await resolveFormOptions(field)
    await nextTick()

    expect(optionStore.get('#form:status')).toEqual(remote)
  })
})
