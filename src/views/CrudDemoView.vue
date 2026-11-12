<template>
  <section>
    <h2 class="mb-2 text-2xl font-bold text-ant-primary">{{ t('crudDemo.title') }}</h2>
    <p class="mb-6 text-ant-text-secondary">{{ t('crudDemo.desc') }}</p>

    <ProCrudPage
      :fields="searchFields"
      :columns="columns"
      :request="fetchRows"
      row-key="id"
      selectable
      :page-size="10"
      scroll-y="450"
    >
      <!-- 工具栏右侧：新增 -->
      <template #toolbar>
        <a-button type="primary" size="small" @click="onAdd">{{ t('crudDemo.add') }}</a-button>
      </template>

      <!-- 批量操作条：仅勾选后展示 -->
      <template #batch-actions="{ selectedKeys, clear }">
        <a-button type="primary" size="small" @click="onBatchDelete(selectedKeys, clear)">
          {{ t('crudDemo.batchDelete') }}
        </a-button>
      </template>

      <!-- 单元格自定义渲染：标签 / 操作 -->
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'status'">
          <a-tag :color="rowStatus(record as DemoRow) === 'active' ? 'green' : 'default'">
            {{
              rowStatus(record as DemoRow) === 'active'
                ? t('crudDemo.active')
                : t('crudDemo.inactive')
            }}
          </a-tag>
        </template>
        <template v-else-if="column.key === 'action'">
          <a-space>
            <a-button type="link" size="small" @click="onEdit(record as DemoRow)">
              {{ t('crudDemo.edit') }}
            </a-button>
            <a-button type="link" size="small" danger @click="onDelete(record as DemoRow)">
              {{ t('crudDemo.delete') }}
            </a-button>
          </a-space>
        </template>
      </template>
    </ProCrudPage>
  </section>
</template>

<script setup lang="ts">
// useI18n/t 由 unplugin-auto-import 自动导入
import type { TableColumnsType } from 'antdv-next'

import { useApp } from '@/composables/app'
import type { SearchField } from '@/components/pro-search/types'
import ProCrudPage from '@/components/pro-crud/ProCrudPage.vue'
import type { PageQuery } from '@/composables/useCrudTable'

const { t } = useI18n()
const { message } = useApp()

interface DemoRow {
  id: string
  name: string
  type: string
  status: string
  createdAt: string
}

// 模拟后端数据源
const seedRows: DemoRow[] = Array.from({ length: 173 }, (_, i) => ({
  id: String(i + 1),
  name: `${t('crudDemo.record')} ${i + 1}`,
  type: `T${(i % 5) + 1}`,
  status: i % 3 === 0 ? 'active' : 'inactive',
  createdAt: `2025-${String((i % 12) + 1).padStart(2, '0')}-01`,
}))

/**
 * 请求函数：模拟服务端分页。
 * 真实项目里替换为接口调用即可，返回 { data, limit }。
 */
async function fetchRows(
  params: Record<string, unknown> & { page: PageQuery },
): Promise<{ data: DemoRow[]; limit: number }> {
  await new Promise((resolve) => setTimeout(resolve, 400))
  let rows = seedRows
  if (params.name) rows = rows.filter((r) => r.name.includes(String(params.name)))
  if (params.status) rows = rows.filter((r) => r.status === params.status)
  const start = (params.page.pageIndex - 1) * params.page.pageSize
  return {
    data: rows.slice(start, start + params.page.pageSize),
    limit: rows.length,
  }
}

// 查询区规则定义
const searchFields: SearchField[] = [
  { field: 'name', label: t('crudDemo.name'), type: 'input', placeholder: t('crudDemo.namePh') },
  {
    field: 'status',
    label: t('crudDemo.status'),
    type: 'select',
    options: [
      { label: t('crudDemo.active'), value: 'active' },
      { label: t('crudDemo.inactive'), value: 'inactive' },
    ],
  },
  { field: 'createdAt', label: t('crudDemo.createdAt'), type: 'date-range' },
]

// 表格列定义，title 全部走 t()；bodyCell 中 record 收窄后使用。
// 说明：columns 使用宽类型（AnyObject），与 antd 官方示例一致——列 render/插槽的行类型
// 由渲染期收窄提供，避免把业务行泛型穿透进表格导致的逆变类型冲突。
const columns: TableColumnsType = [
  { title: t('crudDemo.name'), dataIndex: 'name', key: 'name', width: 220 },
  { title: t('crudDemo.type'), dataIndex: 'type', key: 'type', width: 120 },
  { title: t('crudDemo.status'), dataIndex: 'status', key: 'status', width: 120 },
  { title: t('crudDemo.createdAt'), dataIndex: 'createdAt', key: 'createdAt', width: 140 },
  { title: t('crudDemo.action'), key: 'action', width: 200 },
]

function rowStatus(row: DemoRow): string {
  return row.status
}

function onAdd() {
  message.info(t('crudDemo.addTodo'))
}

function onEdit(record: DemoRow) {
  message.info(`${t('crudDemo.editTodo')}: ${record.name}`)
}

function onDelete(record: DemoRow) {
  message.info(`${t('crudDemo.deleteTodo')}: ${record.name}`)
}

function onBatchDelete(keys: unknown[] | readonly unknown[], clear?: () => void) {
  message.info(`${t('crudDemo.batchDeleteTodo')}: ${keys.length} 项`)
  clear?.()
}
</script>
