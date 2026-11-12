<template>
  <div class="pro-table">
    <!-- 工具栏：左侧批量操作条 / 右侧扩展操作 -->
    <div v-if="showToolbar" class="mb-3 flex items-center justify-between gap-2">
      <a-space :size="12" wrap>
        <span v-if="selectable && selectedRowKeys.length" class="text-ant-text-secondary text-sm">
          {{ t('proTable.selected', { count: selectedRowKeys.length }) }}
        </span>
        <slot name="batch-actions" :selected-keys="selectedRowKeys" :clear="clearSelection" />
        <a-button
          v-if="selectable && selectedRowKeys.length"
          size="small"
          type="text"
          @click="clearSelection"
        >
          {{ t('proTable.clearSelect') }}
        </a-button>
        <slot name="toolbar-left" :selected-keys="selectedRowKeys" />
      </a-space>
      <a-space :size="12">
        <slot name="toolbar" :selected-keys="selectedRowKeys" />
      </a-space>
    </div>

    <!-- 表格：受控分页 + 受控勾选，统一经 change 事件上抛 current/pageSize。
         未在 props 声明的属性走 $attrs 透传给 a-table（sticky/expandable/summary 等），
         inherit-attrs=false 使其落到 a-table 而非外层 div。 -->
    <a-table
      v-bind="$attrs"
      :columns="columns"
      :data-source="dataSource"
      :loading="loading"
      :row-key="rowKeyResolver"
      :row-selection="rowSelectionConfig"
      :pagination="paginationConfig"
      :size="size"
      :bordered="bordered"
      :scroll="mergedScroll"
      @change="onTableChange"
    >
      <template #bodyCell="cell">
        <slot name="bodyCell" v-bind="cell" />
      </template>
    </a-table>
  </div>
</template>

<script setup lang="ts">
import type { TablePaginationConfig, TableProps } from 'antdv-next'
import { computed, useAttrs } from 'vue'
import { useI18n } from 'vue-i18n'

import type { RowKey } from '@/composables/useCrudTable'
import type { ProPagination, ProTableExpose } from './types'

/**
 * 行类型说明：antd 表格是“鸭子类型”消费者，内部统一以 AnyObject 处理行。
 * 这里直接复用 TableProps 的既有泛型（AnyObject），列/行类型穿透交给调用方
 * 在渲染期收窄，避免把业务行泛型塞进 Table props 触发的逆变冲突。
 */
defineOptions({ name: 'ProTable', inheritAttrs: false })

/** 行类型：与 antd 表格内部一致（AnyObject） */
type Row = NonNullable<NonNullable<TableProps['dataSource']>[number]>

const props = withDefaults(
  defineProps<{
    /** 列定义（页面可用 TableColumnsType 获得类型提示） */
    columns?: TableProps['columns']
    /** 行数据 */
    dataSource?: TableProps['dataSource']
    /** 行 key 取值：字段名或函数 */
    rowKey?: string | ((record: Row) => RowKey)
    /** 是否需要行勾选 */
    selectable?: boolean
    /** 勾选的 key 集合（受控） */
    selectedRowKeys?: RowKey[]
    /** 分页状态（受控）：不传则不显示分页 */
    pagination?: ProPagination | false
    /** 每页条数选项 */
    pageSizeOptions?: number[]
    /** 表格高度滚动配置，如 'calc(100vh - 300px)' 或数值 */
    scrollY?: string | number
    /** 是否显示头部工具栏 */
    showToolbar?: boolean
    /** 表格尺寸 */
    size?: 'large' | 'middle' | 'small'
    /** 是否需要边框 */
    bordered?: boolean
    /** 加载状态 */
    loading?: boolean
  }>(),
  {
    columns: () => [],
    dataSource: () => [],
    rowKey: 'id',
    selectable: false,
    selectedRowKeys: () => [],
    pagination: undefined,
    pageSizeOptions: () => [10, 20, 50, 100],
    scrollY: undefined,
    showToolbar: true,
    size: 'middle',
    bordered: false,
    loading: false,
  },
)

const emit = defineEmits<{
  /** 勾选变化（受控同步） */
  'update:selectedRowKeys': [keys: RowKey[]]
  /** 分页/条数变化：统一为 change 事件（current/pageSize），由上层判断走哪条 */
  change: [current: number, pageSize: number]
}>()

const { t } = useI18n()

const rowKeyResolver: TableProps['rowKey'] = (record) => {
  const def = props.rowKey as string | ((record: Row) => RowKey)
  if (typeof def === 'function') return def(record as Row)
  return readField(record, def)
}

function readField(record: Row, field: string): RowKey {
  if (record !== null && typeof record === 'object' && field in record) {
    return (record as unknown as Record<string, unknown>)[field] as RowKey
  }
  return ''
}

// ---- 勾选：受控 + preserveSelectedRowKeys 跨页保留 ----
const rowSelectionConfig = computed<TableProps['rowSelection']>(() => {
  if (!props.selectable) return undefined
  return {
    selectedRowKeys: props.selectedRowKeys,
    preserveSelectedRowKeys: true,
    onChange(keys) {
      emit('update:selectedRowKeys', [...keys])
    },
  }
})

function clearSelection() {
  emit('update:selectedRowKeys', [])
}

// ---- 分页：受控对象直接喂给 a-table（参照官方 ajax demo）----
const showTotal = (total: number) => t('proTable.total', { total })

const paginationConfig = computed<TableProps['pagination']>(() => {
  const p = props.pagination
  if (!p) return false
  return {
    current: p.current,
    pageSize: p.pageSize,
    total: p.total,
    pageSizeOptions: props.pageSizeOptions,
    showSizeChanger: true,
    showQuickJumper: true,
    showTotal,
  }
})

/** a-table @change：pager 同时承载页码与条数变化，从中提取 current/pageSize */
function onTableChange(pager: TablePaginationConfig) {
  const fallback =
    props.pagination && typeof props.pagination === 'object' ? props.pagination : undefined
  emit('change', pager?.current ?? 1, pager?.pageSize ?? fallback?.pageSize ?? 20)
}

// 表格滚动：页面通过 $attrs 传 scroll 则完全听它的；
// 否则由内部 scrollY（纵）与 max-content（横）兜底
const attrs = useAttrs()
const mergedScroll = computed<{ x?: string | number; y?: string | number }>(() => {
  const passthrough = attrs.scroll as { x?: string | number; y?: string | number } | undefined
  if (passthrough) return passthrough
  const s: { x?: string | number; y?: string | number } = { x: 'max-content' }
  if (props.scrollY !== undefined) s.y = props.scrollY
  return s
})

// ---- 暴露：清空 / 设置勾选 ----
defineExpose<ProTableExpose>({
  clearSelection,
  selectAll(keys: RowKey[]) {
    emit('update:selectedRowKeys', [...keys])
  },
  unselectAll() {
    emit('update:selectedRowKeys', [])
  },
})
</script>
