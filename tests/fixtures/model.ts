/**
 * 模型测试固定数据工厂（T10）：为 `useModelCrud` 与模型页面相关用例提供
 * 最小 `ModelDef` / `ModelApi`，避免各用例重复书写 schema 字面量。
 *
 * 设计原则：默认值只覆盖「驱动默认流程所需」，用例通过 overrides 精确表达差异；
 * `ModelApi` 的每个方法都是 spy，默认返回合法空结果，断言点无需再自行造桩。
 */
import { vi } from 'vitest'

import type { ModelApi } from '@/api/model'
import type { FieldDef, ModelDef } from '@/models/types'

/** 默认字段集：主键 + 文本 + 枚举，足以驱动列/表单/提交流程 */
function defaultFields(): FieldDef[] {
  return [
    { prop: 'id', label: 'ID', kind: 'number' },
    { prop: 'name', label: 'Name', kind: 'text', required: true },
    {
      prop: 'status',
      label: 'Status',
      kind: 'select',
      options: [
        { label: 'Enabled', value: 'enabled' },
        { label: 'Disabled', value: 'disabled' },
      ],
    },
  ]
}

/** 最小模型定义：只声明 `key` + `fields`，其余能力按 overrides 追加 */
export function createModelDef(overrides: Partial<ModelDef> = {}): ModelDef {
  return { key: 'users', fields: defaultFields(), ...overrides }
}

/** 默认 api 桩：各方法返回合法空结果，用例按需通过 overrides 替换单个方法 */
export function createModelApi(
  overrides: Partial<ModelApi<{ id: number }>> = {},
): ModelApi<{ id: number }> {
  return {
    list: vi.fn(async () => ({ rows: [], total: 0 })),
    create: vi.fn(async () => ({ id: 1 })),
    update: vi.fn(async (id: number) => ({ id })),
    remove: vi.fn(async () => undefined),
    batchRemove: vi.fn(async (ids: number[]) => ids.length),
    ...overrides,
  }
}
