<template>
  <!-- 查询区 / 表格区拆为两块独立卡片，用 flex 列直接拉开间距（不依赖子级 margin） -->
  <div class="pro-crud-page flex flex-col gap-6">
    <!-- 查询区卡片：规则驱动，搜索/重置由内部接线到 useCrudTable。
         显式 border 轮廓（token 类在 compat 下不可靠，用项目 CSS 变量 + 标准色兜底） -->
    <a-card class="border border-stone-200 bg-stone-50 dark:border-zinc-700 dark:bg-zinc-800/60">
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
    </a-card>

    <!-- 表格区卡片：数据/分页/勾选全部交由 useCrudTable 驱动。
         未声明属性（sticky/scroll/expandable 等）经 tableAttrs 透传给 ProTable → a-table -->
    <a-card variant="borderless">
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
  </div>
</template>

<script setup lang="ts">
import type { TableColumnsType, TableProps } from 'antdv-next'
import { computed, onMounted, ref, useAttrs } from 'vue'

import ProSearch from '@/c/pro-search/ProSearch.vue'
import type { ProSearchExpose, SearchField } from '@/c/pro-search/types'
import ProTable from '@/c/pro-table/ProTable.vue'
import type { ProTableExpose, RowSortResult } from '@/c/pro-table/types'
import type { SortInput } from '@/api/core/types'
import {
  useCrudTable,
  type BuildParams,
  type DefaultCrudParams,
  type ListResult,
  type UseCrudTableReturn,
} from '@/composables/useCrudTable'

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
    /**
     * 请求函数（必填）：获取列表数据。
     * 入参默认 \{ ...查询条件, page: \{ pageIndex, pageSize \} \} 形状；自定义 build-params 时
     * 与页面约定一致（页面可按实际形状声明，模板不做强制）。
     * 回包不强制 \{ data, limit \}——默认探测 data/rows/list + limit/total/count，特殊形状配 parse-response。
     */
    request?: (params: DefaultCrudParams) => Promise<unknown>
    /**
     * 出参构建器（可选）：替换默认 { ...查询条件, page: { pageIndex, pageSize } } 形状。
     * 适配新后端时「查询条件 + 分页参数」的拼接在此整体接管；
     * 返回的 Record 形状与页面 request 入参声明保持对应即可。
     */
    buildParams?: BuildParams<Record<string, unknown>>
    /**
     * 回包解析器（可选）：默认白名单探测 data/rows/list + limit/total/count；
     * 后端回包字段更特殊时在此自定义解析为 { data, limit }。
     */
    parseResponse?: (res: unknown) => ListResult<Row>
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
    buildParams: undefined,
    parseResponse: undefined,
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
// 传入用宽 TParams：页面请求函数的入参/返回形状由页面自定，模板（本层）只负责转交。
// request 桥接：默认形状入参一致；自定义 build-params 时页面以其约定的实际形状声明即可。
const crud = useCrudTable<Row, Record<string, unknown>>({
  request: async (params) => props.request(params as DefaultCrudParams),
  buildParams: props.buildParams,
  parseResponse: props.parseResponse,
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

async function onPageSelect(current: number, size: number, nextSort: SortInput[]) {
  // 排序变化优先：更新排序并页码回 1；翻页/改条数时 antd 会带回当前排序，值不变则走分页逻辑
  if (JSON.stringify(nextSort) !== JSON.stringify(crud.sort.value)) {
    await crud.onSortChange(nextSort)
    return
  }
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
