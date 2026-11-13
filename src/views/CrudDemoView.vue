<template>
  <section>
    <h2 class="mb-2 text-2xl font-bold text-ant-primary">{{ t('crudDemo.title') }}</h2>
    <p class="mb-6 text-ant-text-secondary">{{ t('crudDemo.desc') }}</p>

    <ProCrudPage
      ref="crudRef"
      :fields="searchFields"
      :columns="columns"
      :request="fetchRows"
      row-key="id"
      selectable
      :page-size="10"
      scroll-y="450"
      bordered
      show-column-settings
      :column-visibility-settings="{ fixedKeys: ['dragsort', 'action'] }"
      column-resizable
      row-sortable
      row-sort-by-handle
      @row-sort="onRowSort"
    >
      <!-- 工具栏右侧：新增 / 重置列宽 -->
      <template #toolbar>
        <a-button type="primary" size="small" @click="onAdd">{{ t('crudDemo.add') }}</a-button>
        <a-button size="small" @click="onResetColumnWidths">{{
          t('crudDemo.resetColumnWidths')
        }}</a-button>
      </template>

      <!-- 批量操作条：仅勾选后展示 -->
      <template #batch-actions="{ selectedKeys, clear }">
        <a-button type="primary" size="small" @click="onBatchDelete(selectedKeys, clear)">
          {{ t('crudDemo.batchDelete') }}
        </a-button>
      </template>

      <!-- 单元格自定义渲染：排序手柄 / 标签 / 操作 -->
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'dragsort'">
          <span class="drag-handle" draggable="true" @dragstart="onHandleDragStart(record, $event)">
            ::
          </span>
        </template>
        <template v-else-if="column.key === 'status'">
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
import type { ProCrudPageExpose } from '@/components/pro-crud/ProCrudPage.vue'
import type { SearchField } from '@/components/pro-search/types'
import ProCrudPage from '@/components/pro-crud/ProCrudPage.vue'
import type { PageQuery } from '@/composables/useCrudTable'

const { t } = useI18n()
const { message } = useApp()
const crudRef = ref<ProCrudPageExpose>()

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
  // category 值为级联路径数组，如 ['gz', 'store']；org 值为树节点 value 数组
  if (Array.isArray(params.category) && params.category.length) {
    rows = rows.filter((r) => r.type === String((params.category as unknown[]).at(-1)))
  }
  if (Array.isArray(params.org) && params.org.length) {
    rows = rows.filter((r) => r.type === String((params.org as unknown[])[0]))
  }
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
  {
    field: 'category',
    label: t('crudDemo.category'),
    type: 'cascader',
    props: {
      disabled: true,
    },
    options: [
      {
        label: t('crudDemo.catGuangzhou'),
        value: 'gz',
        children: [
          { label: t('crudDemo.catStore'), value: 'store' },
          { label: t('crudDemo.catFactory'), value: 'factory' },
        ],
      },
      {
        label: t('crudDemo.catShenzhen'),
        value: 'sz',
        children: [{ label: t('crudDemo.catOffice'), value: 'office' }],
      },
    ],
  },
  {
    field: 'org',
    label: t('crudDemo.org'),
    type: 'tree-select',
    options: [
      {
        label: t('crudDemo.orgHq'),
        value: 'hq',
        children: [
          { label: t('crudDemo.orgSales'), value: 'sales' },
          { label: t('crudDemo.orgOps'), value: 'ops' },
        ],
      },
      { label: t('crudDemo.orgBranch'), value: 'branch' },
    ],
  },
  { field: 'createdAt', label: t('crudDemo.createdAt'), type: 'date-range' },
  {
    field: 'startTime',
    label: t('crudDemo.startTime'),
    type: 'time',
    // 演示 props 覆盖内部默认值：时间格式改成不带秒
    props: { format: 'HH:mm', valueFormat: 'HH:mm' },
  },
  { field: 'activeWindow', label: t('crudDemo.activeWindow'), type: 'time-range' },
]

// 表格列定义，title 全部走 t()；bodyCell 中 record 收窄后使用。
// 说明：columns 使用宽类型（AnyObject），与 antd 官方示例一致——列 render/插槽的行类型
// 由渲染期收窄提供，避免把业务行泛型穿透进表格导致的逆变类型冲突。
// 注意：「名称」列不设 width —— antdv resizable 的平衡策略要求至少一列
// 无数值宽度作为「弹性列」吸收容器余量，否则拖宽某列时兄弟列会被按比例
// 拉伸（宽窄难精准）。去掉某列 width 即让拖动精确落入目标宽度。
const columns: TableColumnsType = [
  // 手柄列：width 仅作占位，special 渲染在 bodyCell（fixedKeys 需包含该 key 防误藏）。
  // key 用 dragsort 而非 sort，避免与后端排序字段/列排序语义撞名。
  { key: 'dragsort', width: 48 },
  { title: t('crudDemo.name'), dataIndex: 'name', key: 'name' },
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

/** 拖动手柄：把源行交给内部 ProTable 的 startRowDrag 记录 */
function onHandleDragStart(record: Record<string, unknown>, event: DragEvent) {
  crudRef.value?.tableRef?.value?.startRowDrag(record, event)
}

/** 重置列宽为默认 */
function onResetColumnWidths() {
  crudRef.value?.tableRef?.value?.resetColumnWidths()
  message.info(t('crudDemo.resetColumnWidthsDone'))
}

/**
 * 行排序完成回调。模板内部只做了「当前页重排 + 抛事件」，
 * 持久化交页面：真实项目里在此调用后端排序接口；这里仅提示。
 */
function onRowSort(result: { fromIndex: number; toIndex: number; sortedRows: unknown[] }) {
  message.info(
    `${t('crudDemo.rowSortMoved', { from: result.fromIndex + 1, to: result.toIndex + 1 })}（${t('crudDemo.rowSortTodo')}）`,
  )
}
</script>

<style scoped>
.drag-handle {
  cursor: grab;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
}
</style>
