// @vitest-environment jsdom
/**
 * ModelFormModal 组件用例（T15）。
 *
 * 覆盖：新增/编辑回填、提交中禁用重复提交、effect 级联竞态（CQ-10）、关闭后状态清理。
 * 需要 jsdom：弹窗与表单渲染。
 * 断言以 props / 事件 / 子组件状态为主，不依赖 antdv 内部 DOM 细节。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { Input, Modal } from 'antdv-next'
import { nextTick, reactive } from 'vue'
import { describe, expect, it } from 'vitest'

import ModelFormField from '@/c/model-crud/form/ModelFormField.vue'
import ModelFormModal from '@/c/model-crud/form/ModelFormModal.vue'
import { i18n } from '@/locales'

import type { FieldDef, FormLayout } from '@/models/types'

type ModelFormModalProps = {
  open: boolean
  fields: FieldDef[]
  model: Record<string, unknown>
  editing?: boolean
  submitting?: boolean
  layout?: FormLayout
}

/** 挂载表单弹窗（统一注入 i18n） */
function mountModal(props: ModelFormModalProps) {
  return mount(ModelFormModal, {
    props,
    global: { plugins: [i18n] },
  })
}

/** 取指定字段的渲染状态（CQ-10 竞态断言用） */
function renderStateOf(wrapper: ReturnType<typeof mount>, prop: string) {
  const field = wrapper
    .findAllComponents(ModelFormField)
    .find((item) => item.props('field').prop === prop)
  return field?.props('renderState')
}

/** 一次性异步闸门 */
function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('ModelFormModal 回填', () => {
  const fields: FieldDef[] = [
    { prop: 'name', label: 'Name', kind: 'text' },
    { prop: 'status', label: 'Status', kind: 'select', options: [{ label: 'On', value: 'on' }] },
  ]

  it('编辑态按 model 回填输入值', async () => {
    const wrapper = mountModal({
      open: true,
      editing: true,
      fields,
      model: reactive({ name: 'tom', status: 'on' }),
    })

    const nameField = wrapper
      .findAllComponents(ModelFormField)
      .find((item) => item.props('field').prop === 'name')
    expect(nameField?.findComponent(Input).find('input').element.value).toBe('tom')

    wrapper.unmount()
  })

  it('新增态空 model 渲染为空输入', async () => {
    const wrapper = mountModal({ open: true, fields, model: reactive({}) })

    const nameField = wrapper
      .findAllComponents(ModelFormField)
      .find((item) => item.props('field').prop === 'name')
    expect(nameField?.findComponent(Input).find('input').element.value).toBe('')

    wrapper.unmount()
  })
})

describe('ModelFormModal 提交中状态', () => {
  it('submitting 时确认按钮 loading 且点击不再上抛 ok', async () => {
    const wrapper = mountModal({
      open: true,
      submitting: true,
      fields: [],
      model: reactive({}),
    })

    expect(wrapper.findComponent(Modal).props('confirmLoading')).toBe(true)

    // a-modal 的 footer 通过 teleport 渲染到 body，需在 document 上取真实按钮
    const confirm = document.body.querySelector<HTMLButtonElement>('.ant-btn-primary')
    expect(confirm?.classList.contains('ant-btn-loading')).toBe(true)
    confirm?.click()
    await nextTick()

    expect(wrapper.emitted('ok')).toBeUndefined()

    wrapper.unmount()
  })
})

describe('ModelFormModal effect 竞态（CQ-10）', () => {
  it('快速切换依赖字段时只采用最后一次 setState', async () => {
    const gateA = deferred()
    const gateB = deferred()
    const optionsByProvince: Record<string, Array<{ label: string; value: string }>> = {
      A: [{ label: 'A-city', value: 'a' }],
      B: [{ label: 'B-city', value: 'b' }],
    }

    const fields: FieldDef[] = [
      { prop: 'province', label: 'Province', kind: 'text' },
      {
        prop: 'city',
        label: 'City',
        kind: 'select',
        formOptions: {
          effect: async ({ form, setState }) => {
            const province = String(form.province)
            const gate = province === 'A' ? gateA : gateB
            await gate.promise
            setState('city', { props: { options: optionsByProvince[province] } })
          },
        },
      },
    ]
    const model = reactive({ province: 'A' })
    const wrapper = mountModal({ open: true, fields, model })
    await nextTick()

    model.province = 'B'
    await nextTick()

    // 后发的 B 先返回：应生效
    gateB.resolve()
    await flushPromises()
    expect(renderStateOf(wrapper, 'city')?.props?.options).toEqual(optionsByProvince.B)

    // 先发的 A 迟到：必须被丢弃
    gateA.resolve()
    await flushPromises()
    expect(renderStateOf(wrapper, 'city')?.props?.options).toEqual(optionsByProvince.B)

    wrapper.unmount()
  })
})

describe('ModelFormModal 关闭清理（CQ-10）', () => {
  const fields: FieldDef[] = [
    {
      prop: 'name',
      label: 'Name',
      kind: 'text',
      formOptions: {
        effect: ({ form, setState }) => {
          if (form.mode === 'hide') setState('name', { visible: false })
        },
      },
    },
  ]

  it('关闭后清空字段渲染状态，重新打开回到默认可见', async () => {
    const model = reactive<Record<string, unknown>>({ mode: 'hide' })
    const wrapper = mountModal({ open: true, fields, model })
    await nextTick()

    expect(wrapper.findAllComponents(ModelFormField)).toHaveLength(0)

    await wrapper.setProps({ open: false })
    model.mode = undefined
    await wrapper.setProps({ open: true })
    await nextTick()

    expect(wrapper.findAllComponents(ModelFormField)).toHaveLength(1)

    wrapper.unmount()
  })

  it('关闭后迟到的异步 setState 不写入状态', async () => {
    const gate = deferred()
    const asyncFields: FieldDef[] = [
      {
        prop: 'name',
        label: 'Name',
        kind: 'text',
        formOptions: {
          effect: async ({ form, setState }) => {
            if (form.mode !== 'hide') return
            await gate.promise
            setState('name', { visible: false })
          },
        },
      },
    ]
    const model = reactive<Record<string, unknown>>({ mode: 'hide' })
    const wrapper = mountModal({ open: true, fields: asyncFields, model })
    await nextTick()

    await wrapper.setProps({ open: false })
    gate.resolve()
    await flushPromises()
    model.mode = undefined
    await wrapper.setProps({ open: true })
    await nextTick()

    expect(wrapper.findAllComponents(ModelFormField)).toHaveLength(1)

    wrapper.unmount()
  })
})
