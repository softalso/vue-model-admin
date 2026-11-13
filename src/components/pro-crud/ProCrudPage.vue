<template>
  <a-card class="pro-crud-page">
    <!-- 查询区：规则驱动，搜索/重置由内部接线到 useCrudTable -->
    <ProSearch
      ref="searchRef"
      :fields="fields"
      :default-span="defaultSpan"
      :layout="searchLayout"
      :submitting="loading"
      :initial-values="initialSearch"
      @search="onSearch"
      @reset="onReset"
    />

    <a-divider class="my-5" />

    <!-- 表格区：数据/分页/勾选全部交由 useCrudTable 驱动。
         未声明属性（sticky/scroll/expandable 等）经 tableAttrs 透传给 ProTable → a-table -->
    <ProTable
      v-bind="tableAttrs"
      ref="tableRef"
      v-model:selected-row-keys="selectedRowKeys"
      v-model:column-hidden-keys="hiddenKeysModel"
      :columns="columns"
      :data-source="dataSource"
      :loading="loading"
      :selectable="selectable"
      :pagination="pagination"
      :page-size-options="currentPageSizeOptions"
      :scroll-y="scrollY"
      :show-toolbar="showToolbar"
      :row-key="rowKey"
      :size="size"
      @change="onPageSelect"
      @row-sort="onRowSort"
    >
      <template #toolbar="scope"><slot name="toolbar" v-bind="scope" /></template>
      <template #toolbar-left="scope"><slot name="toolbar-left" v-bind="scope" /></template>
      <template #batch-actions="scope"><slot name="batch-actions" v-bind="scope" /></template>
      <template #bodyCell="cell"><slot name="bodyCell" v-bind="cell" /></template>
    </ProTable>
  </a-card>
</template>

<script setup lang="ts">
import type { TableColumnsType, TableProps } from 'antdv-next'
import { computed, onMounted, ref, useAttrs } from 'vue'

import ProSearch from '@/components/pro-search/ProSearch.vue'
import type { ProSearchExpose, SearchField } from '@/components/pro-search/types'
import ProTable from '@/components/pro-table/ProTable.vue'
import type { ProTableExpose, RowSortResult } from '@/components/pro-table/types'
import { useCrudTable, type CrudRequest, type UseCrudTableReturn } from '@/composables/useCrudTable'

/**
 * 整页 CRUD 模板切片。
 *
 * 设计边界：本组件内部以 antd 的宽泛行类型（AnyObject）处理数据，不感知业务行结构；
 * 业务类型留在调用方（fetch 返回值、columns、bodyCell 收窄）。这既规避了 antdv 列
 * 渲染函数的逆变类型冲突，页面侧仍能获得完整类型提示。
 *
 * 透传策略：卡片层写死（无边框 + 固定 class），不接收任何透传；
 * 页面传给 ProCrudPage 的全部未声明属性经 tableAttrs 透传给内部 ProTable → a-table
 * （sticky/scroll/expandable/title/class/style 等），使整页模板在表格能力上
 * 等价于原生 antd Table。
 */
defineOptions({ name: 'ProCrudPage', inheritAttrs: false })

// useAttrs 返回的是响应式代理，computed 内访问其属性可触发更新
// useAttrs 返回响应式代理，整个对象透传给表格即可；
// 卡片层固定（无边框 + 固定 class），不再接收任何透传属性。
const attrs = useAttrs()
const tableAttrs = computed<Record<string, unknown>>(() => ({ ...attrs }))

/** antd 内部行类型：由 dataSource 推导（等价 AnyObject = Record<string, any>），
 *  可容纳任意结构化对象，避免手写 any */
type Row = NonNullable<NonNullable<TableProps['dataSource']>[number]>

/** 对外暴露的方法（供页面通过 ref 访问内部 crud / 表格能力） */
export interface ProCrudPageExpose {
  /** 完整的 useCrudTable 数据流 */
  crud: UseCrudTableReturn<Row>
  /** 重新加载当前页 */
  refresh: () => Promise<void>
  /** 搜索区实例 */
  searchRef: Ref<ProSearchExpose | undefined>
  /** 内部 ProTable 实例（含列设置/行排序能力） */
  tableRef: Ref<ProTableExpose<Row> | undefined>
  /** 清空勾选 */
  clearSelection: () => void
}

const props = withDefaults(
  defineProps<{
    /** 查询字段规则 */
    fields?: SearchField[]
    /** 表格列定义 */
    columns?: TableColumnsType
    /** 请求函数：对接后端 data+limit 约定 */
    request?: CrudRequest<Row>
    /** 行唯一键字段名 */
    rowKey?: string | ((record: Row) => string | number)
    /** 是否需要行勾选 */
    selectable?: boolean
    /** 查询字段栅格占位（默认 8，一行 3 个） */
    defaultSpan?: number
    /** 查询区布局 */
    searchLayout?: 'horizontal' | 'vertical' | 'inline'
    /** 每页条数选项 */
    pageSizeOptions?: number[]
    /** 默认每页条数 */
    pageSize?: number
    /** 表格滚动高度 */
    scrollY?: string | number
    /** 是否显示工具栏 */
    showToolbar?: boolean
    /** 表格尺寸 */
    size?: 'large' | 'middle' | 'small'
    /** 初始搜索值（可选） */
    initialSearch?: Record<string, unknown>
    /** 受控隐藏列 key（透传给 ProTable，配合 v-model:column-hidden-keys） */
    columnHiddenKeys?: string[]
  }>(),
  {
    fields: () => [],
    columns: () => [],
    request: async () => ({ data: [], limit: 0 }),
    rowKey: 'id',
    selectable: false,
    defaultSpan: 8,
    searchLayout: 'horizontal',
    pageSizeOptions: () => [10, 20, 50, 100],
    pageSize: 20,
    scrollY: undefined,
    showToolbar: true,
    size: 'middle',
    initialSearch: () => ({}),
    columnHiddenKeys: undefined,
  },
)

const emit = defineEmits<{
  /** 搜索发起（含清洗后的查询参数） */
  search: [params: Record<string, unknown>]
  /** 重置发起 */
  reset: []
  /** 受控隐藏列同步（透传 ProTable） */
  'update:columnHiddenKeys': [keys: string[]]
  /** 行排序完成（透传 ProTable） */
  rowSort: [result: RowSortResult<Row>]
}>()

// ---- 内部数据流：useCrudTable 持有所有表格状态 ----
const crud = useCrudTable<Row>({
  request: props.request,
  rowKey: props.rowKey,
  pageSize: props.pageSize,
  pageSizeOptions: props.pageSizeOptions,
})

const searchRef = ref<ProSearchExpose>()
const tableRef = ref<ProTableExpose<Row>>()

// 注意：props.pageSize / props.pageSizeOptions 仅作为初始配置喂给 useCrudTable；
// 运行期状态一律取自 crud，故此处重命名避免与 props 冲突。
const {
  dataSource,
  loading,
  selectedRowKeys,
  pageIndex,
  pageSize: currentPageSize,
  total,
  pageSizeOptions: currentPageSizeOptions,
} = crud

// 受控分页对象：喂给 ProTable
const pagination = computed(() => ({
  current: pageIndex.value,
  pageSize: currentPageSize.value,
  total: total.value,
}))

// 受控隐藏列桥接：v-model:column-hidden-keys 双向透传。
// get 返回 undefined（而非 []）时表示「页面未受控」，恰好落在 ProTable 的非受控分支，
// 否则恒定 [] 会覆盖 ProTable 内部记忆态，导致列显隐失效。
const hiddenKeysModel = computed<string[] | undefined>({
  get: () => props.columnHiddenKeys,
  set: (value) => emit('update:columnHiddenKeys', value ?? []),
})

// 行排序事件透传
function onRowSort(result: RowSortResult<Row>) {
  emit('rowSort', result)
}

// ---- 事件接线 ----
async function onSearch(params: Record<string, unknown>) {
  emit('search', params)
  await crud.search(params)
}

async function onReset() {
  searchRef.value?.resetFields()
  emit('reset')
  await crud.reset()
}

async function onPageSelect(current: number, size: number) {
  // a-table 分页 change 会带出 current 与 pageSize，尺寸变化优先于页码
  if (size !== currentPageSize.value) {
    await crud.onPageSizeChange(size)
  } else {
    await crud.onPageChange(current)
  }
}

// 重新加载当前页（外部数据变更后调用，通过 expose）
async function refresh() {
  await crud.refresh()
}

onMounted(() => {
  void crud.load()
})

// ---- 对外暴露 ----
defineExpose<ProCrudPageExpose>({
  crud,
  refresh,
  searchRef,
  tableRef,
  clearSelection: crud.clearSelection,
})
</script>
