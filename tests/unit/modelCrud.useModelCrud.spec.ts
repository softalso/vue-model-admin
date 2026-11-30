// @vitest-environment jsdom
/**
 * `useModelCrud` 默认流程（T10 测试基座）。
 *
 * 只替换两个边界协作者，不 mock 被测 composable 本身：
 * - `vue-i18n`：`t` 原样返回 key，断言 i18n key 而非中文文案；
 * - `@/composables/app`：`message` / `modal` 用 spy 捕获，不触发真实 antdv 弹窗。
 *
 * 需要 jsdom：被测模块在加载期依赖 `@/composables/app`（其真实实现回退到 antdv
 * 静态 `message` / `Modal`，属加载期 DOM 依赖）。用例虽以桩替换，仍按真实运行
 * 环境声明，与 docs/testing-standards.md §3.4 的登记保持一致。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { messageSuccess, modalConfirm } = vi.hoisted(() => ({
  messageSuccess: vi.fn(),
  modalConfirm: vi.fn(),
}))

// 部分 mock：保留 createI18n 供 @/locales 在加载期建实例，只把 useI18n 的 t 收敛为 key
vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({ t: (key: string) => key }),
  }
})

vi.mock('@/composables/app', () => ({
  useApp: () => ({
    message: { success: messageSuccess },
    modal: { confirm: modalConfirm },
  }),
}))

import { useModelCrud } from '@/components/model-crud/useModelCrud'
import { createModelApi, createModelDef } from '../fixtures/model'

/** 构造一套干净的 composable + api 桩，每个用例独立初始化 */
function setup() {
  const model = createModelDef()
  const api = createModelApi()
  const crud = useModelCrud({ model, api })
  return { crud, api }
}

beforeEach(() => {
  // createGlobalState 的模块级 spy 可能跨用例残留调用记录，显式重置
  messageSuccess.mockReset()
  modalConfirm.mockReset()
})

describe('useModelCrud 表单状态', () => {
  it('openCreate 清空编辑态并注入字段默认值', () => {
    const model = createModelDef({
      fields: [
        { prop: 'id', label: 'ID', kind: 'number' },
        { prop: 'name', label: 'Name', kind: 'text', defaultValue: '新建记录' },
      ],
    })
    const api = createModelApi()
    const crud = useModelCrud({ model, api })
    crud.editingId.value = 9
    crud.formModel.name = '旧值'

    crud.openCreate()

    expect(crud.formOpen.value).toBe(true)
    expect(crud.editingId.value).toBeNull()
    expect(crud.formModel.name).toBe('新建记录')
  })

  it('openEdit 按 rowKey 赋值 editingId 并回填表单', () => {
    const { crud } = setup()

    crud.openEdit({ id: 7, name: 'tom', status: 'enabled' })

    expect(crud.formOpen.value).toBe(true)
    expect(crud.editingId.value).toBe(7)
    expect(crud.formModel).toMatchObject({ id: 7, name: 'tom', status: 'enabled' })
  })
})

describe('useModelCrud submitForm', () => {
  it('create 模式调用 api.create 并关闭表单、刷新列表', async () => {
    const { crud, api } = setup()
    const refresh = vi.fn(async () => {})
    crud.bindCrudRef({ refresh })

    crud.openCreate()
    crud.formModel.name = 'alice'
    await crud.submitForm()

    expect(api.create).toHaveBeenCalledTimes(1)
    // create 省略空值：status 未填不进入载荷
    expect(api.create).toHaveBeenCalledWith({ name: 'alice' })
    expect(api.update).not.toHaveBeenCalled()
    expect(messageSuccess).toHaveBeenCalledWith('modelCrud.createSuccess')
    expect(crud.formOpen.value).toBe(false)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('edit 模式调用 api.update 而非 create 并刷新列表', async () => {
    const { crud, api } = setup()
    const refresh = vi.fn(async () => {})
    crud.bindCrudRef({ refresh })

    crud.openEdit({ id: 7, name: 'old', status: 'enabled' })
    crud.formModel.name = 'new'
    await crud.submitForm()

    expect(api.update).toHaveBeenCalledTimes(1)
    expect(api.update).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ name: 'new', status: 'enabled' }),
    )
    expect(api.create).not.toHaveBeenCalled()
    expect(messageSuccess).toHaveBeenCalledWith('modelCrud.updateSuccess')
    expect(crud.formOpen.value).toBe(false)
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})

describe('useModelCrud CQ-14 editingId 边界', () => {
  it('editingId = 0 时提交走 update 而非 create', async () => {
    const { crud, api } = setup()

    crud.editingId.value = 0
    crud.formModel.name = 'zero'
    await crud.submitForm()

    expect(api.update).toHaveBeenCalledWith(0, expect.objectContaining({ name: 'zero' }))
    expect(api.create).not.toHaveBeenCalled()
  })

  it('editingId = null 时提交走 create', async () => {
    const { crud, api } = setup()

    crud.editingId.value = null
    crud.formModel.name = 'fresh'
    await crud.submitForm()

    expect(api.create).toHaveBeenCalledWith({ name: 'fresh' })
    expect(api.update).not.toHaveBeenCalled()
  })
})

describe('useModelCrud 删除流程', () => {
  it('confirmDelete 弹出确认框，onOk 触发单删、刷新并清空勾选', async () => {
    const { crud, api } = setup()
    const refresh = vi.fn(async () => {})
    const clearSelection = vi.fn()
    crud.bindCrudRef({ refresh, clearSelection })

    crud.confirmDelete({ id: 7, name: 'tom' })

    expect(modalConfirm).toHaveBeenCalledTimes(1)
    expect(api.remove).not.toHaveBeenCalled()

    const options = modalConfirm.mock.calls[0][0] as {
      title: string
      content: string
      onOk: () => Promise<void>
    }
    expect(options.title).toBe('modelCrud.deleteConfirmTitle')
    expect(options.content).toBe('modelCrud.deleteConfirmContent')

    await options.onOk()

    expect(api.remove).toHaveBeenCalledWith(7)
    expect(messageSuccess).toHaveBeenCalledWith('modelCrud.deleteSuccess')
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(clearSelection).toHaveBeenCalledTimes(1)
  })

  it('confirmBatchDelete 空数组直接返回，不弹确认框', () => {
    const { crud } = setup()

    crud.confirmBatchDelete([])

    expect(modalConfirm).not.toHaveBeenCalled()
  })
})
