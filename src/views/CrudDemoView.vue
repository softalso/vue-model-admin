<template>
  <section>
    <h2 class="mb-2 text-2xl font-bold text-ant-primary">{{ t('crudDemo.title') }}</h2>
    <p class="mb-6 text-ant-text-secondary">{{ t('crudDemo.desc') }}</p>

    <!-- 需求二演示：切换不同 mock 后端，验证 request 适配器（build-params / parse-response）的零改动兼容 -->
    <div class="mb-4">
      <div class="mb-1 text-sm font-medium text-ant-text-secondary">
        {{ t('crudDemo.backendShape') }}
      </div>
      <a-radio-group :value="activeKey" size="small" @change="onSourceChange">
        <a-radio-button v-for="src in mockSources" :key="src.key" :value="src.key">
          {{ src.label }}
        </a-radio-button>
      </a-radio-group>
      <p class="mt-1.5 text-xs text-ant-text-secondary">{{ activeSource.desc }}</p>
    </div>

    <!-- key 随数据源变化：切换 = 用新 request/buildParams/parseResponse/columns 重建整页模板 -->
    <ProCrudPage
      :key="activeKey"
      ref="crudRef"
      :fields="activeSource.searchFields"
      :columns="activeSource.columns"
      :request="activeSource.request"
      :build-params="activeSource.buildParams"
      :parse-response="activeSource.parseResponse"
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

      <!-- 单元格自定义渲染：排序手柄 / 状态标签 / 操作。普通列由 a-table 默认渲染 -->
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'dragsort'">
          <span class="drag-handle" draggable="true" @dragstart="onHandleDragStart(record, $event)">
            ::
          </span>
        </template>
        <template v-else-if="column.key === 'status'">
          <a-tag :color="record.status === 'active' ? 'green' : 'default'">
            {{ record.status === 'active' ? t('crudDemo.active') : t('crudDemo.inactive') }}
          </a-tag>
        </template>
        <template v-else-if="column.key === 'action'">
          <a-space>
            <a-button type="link" size="small" @click="onEdit(record)">{{
              t('crudDemo.edit')
            }}</a-button>
            <a-button type="link" size="small" danger @click="onDelete(record)">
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
import { queryContacts, type ContactsResponse } from '@/mock/contacts'
import { queryOrders } from '@/mock/orders'
import { queryProducts } from '@/mock/products'
import { queryUsers } from '@/mock/users'

const { t } = useI18n()
const { message } = useApp()
const crudRef = ref<ProCrudPageExpose>()

/**
 * 一个「mock 后端」的完整对接描述：页面在此『一次性配置适配』——
 * 出参分页形状（buildParams）、回包容器字段（parseResponse）、列与搜索区随业务实体变化。
 * 真实项目里切换一个后端 = 换一组成员的实现；模板代码（ProCrudPage）零改动。
 */
interface MockDataSource {
  key: 'users' | 'orders' | 'products' | 'contacts'
  /** 数据源名称（locale 文案） */
  label: string
  /** 一句话说明：出参形状 + 回包容器（locale 文案） */
  desc: string
  searchFields: SearchField[]
  columns: TableColumnsType
  request: (params: Record<string, unknown>) => Promise<unknown>
  buildParams: (
    query: Record<string, unknown>,
    pageIndex: number,
    pageSize: number,
  ) => Record<string, unknown>
  /** 回包包壳特殊、白名单探测失效时才需要 */
  parseResponse?: (res: unknown) => { data: Record<string, unknown>[]; limit: number }
}

const statusField: SearchField = {
  field: 'status',
  label: t('crudDemo.status'),
  type: 'select',
  options: [
    { label: t('crudDemo.active'), value: 'active' },
    { label: t('crudDemo.inactive'), value: 'inactive' },
  ],
}

/** 每张表都以「手柄列」起始 + 业务列 + 「操作」列结尾 */
function makeColumns(...body: TableColumnsType): TableColumnsType {
  return [
    { key: 'dragsort', width: 48 },
    ...body,
    { title: t('crudDemo.action'), key: 'action', width: 160 },
  ]
}

/**
 * 各数据源对接配置。
 * 注意：不同后端分页参数/回包字段各不相同，这里用 buildParams/parseResponse 分别对齐，
 * 模板本身不感知差异。
 */
const mockSources: MockDataSource[] = [
  {
    key: 'users',
    label: t('crudDemo.sourceUsers'),
    desc: t('crudDemo.sourceUsersDesc'),
    searchFields: [
      {
        field: 'name',
        label: t('crudDemo.name'),
        type: 'input',
        placeholder: t('crudDemo.namePh'),
      },
      statusField,
    ],
    columns: makeColumns(
      { title: t('crudDemo.name'), dataIndex: 'name', key: 'name' },
      { title: t('crudDemo.dept'), dataIndex: 'dept', key: 'dept', width: 120 },
      {
        // 本地筛选：filters + onFilter，仅对当前页数据过滤，不通知后端
        title: t('crudDemo.status'),
        dataIndex: 'status',
        key: 'status',
        width: 110,
        filters: [
          { text: t('crudDemo.active'), value: 'active' },
          { text: t('crudDemo.inactive'), value: 'inactive' },
        ],
        onFilter: (value, record) => record.status === value,
      },
      {
        // 本地排序：对当前页 10 条数据排序（服务端分页下的本地排序，翻页后作用于新页数据）
        title: t('crudDemo.createdAt'),
        dataIndex: 'createdAt',
        key: 'createdAt',
        width: 140,
        sorter: (a, b) => String(a.createdAt).localeCompare(String(b.createdAt)),
      },
    ),
    // knorr 默认契约：page 内嵌 + data/limit
    request: (p) => queryUsers(p),
    buildParams: (query, pageIndex, pageSize) => ({
      ...query,
      page: { pageIndex, pageSize },
    }),
  },
  {
    key: 'orders',
    label: t('crudDemo.sourceOrders'),
    desc: t('crudDemo.sourceOrdersDesc'),
    searchFields: [
      {
        field: 'orderNo',
        label: t('crudDemo.orderNo'),
        type: 'input',
        placeholder: t('crudDemo.orderNo'),
      },
      statusField,
    ],
    columns: makeColumns(
      { title: t('crudDemo.orderNo'), dataIndex: 'orderNo', key: 'orderNo' },
      { title: t('crudDemo.merchant'), dataIndex: 'merchant', key: 'merchant', width: 130 },
      {
        // 本地排序（数值比较）
        title: t('crudDemo.amount'),
        dataIndex: 'amount',
        key: 'amount',
        width: 110,
        sorter: (a, b) => Number(a.amount) - Number(b.amount),
      },
      {
        // 本地筛选：对当前页数据过滤
        title: t('crudDemo.status'),
        dataIndex: 'status',
        key: 'status',
        width: 110,
        filters: [
          { text: t('crudDemo.active'), value: 'active' },
          { text: t('crudDemo.inactive'), value: 'inactive' },
        ],
        onFilter: (value, record) => record.status === value,
      },
      { title: t('crudDemo.createdAt'), dataIndex: 'createdAt', key: 'createdAt', width: 140 },
    ),
    // 平铺分页 pageNum/pageSize + rows/total（白名单自动识别）
    request: (p) => queryOrders(p),
    buildParams: (query, pageIndex, pageSize) => ({
      ...query,
      pageNum: pageIndex,
      pageSize,
    }),
  },
  {
    key: 'products',
    label: t('crudDemo.sourceProducts'),
    desc: t('crudDemo.sourceProductsDesc'),
    searchFields: [
      {
        field: 'name',
        label: t('crudDemo.productName'),
        type: 'input',
        placeholder: t('crudDemo.productName'),
      },
      statusField,
    ],
    columns: makeColumns(
      { title: t('crudDemo.productName'), dataIndex: 'name', key: 'name' },
      { title: t('crudDemo.productCategory'), dataIndex: 'category', key: 'category', width: 120 },
      { title: t('crudDemo.price'), dataIndex: 'price', key: 'price', width: 110 },
      { title: t('crudDemo.stock'), dataIndex: 'stock', key: 'stock', width: 110 },
      { title: t('crudDemo.status'), dataIndex: 'status', key: 'status', width: 110 },
      { title: t('crudDemo.createdAt'), dataIndex: 'createdAt', key: 'createdAt', width: 140 },
    ),
    // 嵌套分页 page.number/size + list/count（字段再换一套也能自动识别）
    request: (p) => queryProducts(p),
    buildParams: (query, pageIndex, pageSize) => ({
      ...query,
      page: { number: pageIndex, size: pageSize },
    }),
  },
  {
    key: 'contacts',
    label: t('crudDemo.sourceContacts'),
    desc: t('crudDemo.sourceContactsDesc'),
    searchFields: [
      {
        field: 'name',
        label: t('crudDemo.contactName'),
        type: 'input',
        placeholder: t('crudDemo.contactName'),
      },
      statusField,
    ],
    columns: makeColumns(
      { title: t('crudDemo.contactName'), dataIndex: 'name', key: 'name' },
      { title: t('crudDemo.phone'), dataIndex: 'phone', key: 'phone', width: 140 },
      { title: t('crudDemo.region'), dataIndex: 'region', key: 'region', width: 110 },
      { title: t('crudDemo.status'), dataIndex: 'status', key: 'status', width: 110 },
      { title: t('crudDemo.createdAt'), dataIndex: 'createdAt', key: 'createdAt', width: 140 },
    ),
    // 平铺分页 + 包壳回包：白名单探测不认识 result 壳，须配 parse-response
    request: (p) => queryContacts(p),
    buildParams: (query, pageIndex, pageSize) => ({
      ...query,
      pageNum: pageIndex,
      pageSize,
    }),
    parseResponse(res) {
      const r = res as ContactsResponse
      // 行元素为具体业务类型 ContactRow，赋值给模板内部宽行类型时按结构兼容
      return {
        data: r.result.records as unknown as Record<string, unknown>[],
        limit: r.result.totalRecords,
      }
    },
  },
]

/** 演示：删除/编辑/新增等操作回执只作提示（真实项目替换为接口调用） */
function onAdd() {
  message.info(t('crudDemo.addTodo'))
}

function onEdit(record: Record<string, unknown>) {
  message.info(`${t('crudDemo.editTodo')}: ${String(record.id)}`)
}

function onDelete(record: Record<string, unknown>) {
  message.info(`${t('crudDemo.deleteTodo')}: ${String(record.id)}`)
}

function onBatchDelete(keys: unknown[] | readonly unknown[], clear?: () => void) {
  message.info(`${t('crudDemo.batchDeleteTodo')}: ${keys.length} 项`)
  clear?.()
}

/** 拖动手柄：把源行交给内部 ProTable 的 startRowDrag 记录 */
function onHandleDragStart(record: Record<string, unknown>, event: DragEvent) {
  crudRef.value?.tableRef?.value?.startRowDrag(record, event)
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

const activeKey = ref<MockDataSource['key']>('users')
const activeSource = computed(
  () => mockSources.find((s) => s.key === activeKey.value) ?? mockSources[0],
)

/** 切换 mock 后端：更新 activeKey → 模板 :key 变化触发 ProCrudPage 重建，用新 request 重新拉取 */
function onSourceChange(event: { target?: { value?: unknown } }) {
  const next = event.target?.value as MockDataSource['key'] | undefined
  if (next && mockSources.some((s) => s.key === next)) activeKey.value = next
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
