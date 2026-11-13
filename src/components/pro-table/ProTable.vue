<template>
  <div class="pro-table">
    <!-- 工具栏：左侧批量操作条 / 右侧扩展操作 + 列设置下拉。
         列设置开启且无工具栏时,容器仍渲染(左侧留空,按钮靠右)。 -->
    <div
      v-if="showToolbar || showColumnSettings"
      class="mb-3 flex items-center justify-between gap-2"
    >
      <a-space v-if="showToolbar" :size="12" wrap>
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
        <slot v-if="showToolbar" name="toolbar" :selected-keys="selectedRowKeys" />
        <a-popover v-if="showColumnSettings" trigger="click" placement="bottomRight">
          <template #content>
            <div class="w-52">
              <div class="mb-2 flex items-center justify-between">
                <a-checkbox
                  :checked="checkAllState.checked"
                  :indeterminate="checkAllState.indeterminate"
                  @change="toggleCheckAll"
                >
                  {{ t('proTable.columnSettingsAll') }}
                </a-checkbox>
                <a-button type="text" size="small" class="-mr-2" @click="resetColumnSettings">
                  {{ t('proTable.columnSettingsReset') }}
                </a-button>
              </div>
              <a-divider class="my-2" />
              <a-checkbox-group v-model:value="visibleColumnKeys" class="flex flex-col gap-1.5">
                <a-checkbox
                  v-for="opt in columnSettingOptions"
                  :key="opt.key"
                  :value="opt.key"
                  :disabled="opt.disabled"
                  class="!ml-0"
                >
                  {{ opt.title }}
                </a-checkbox>
              </a-checkbox-group>
            </div>
          </template>
          <a-button size="small">
            <template #icon><UnorderedListOutlined /></template>
            {{ t('proTable.columnSettings') }}
            <span v-if="hiddenKeys.length" class="text-ant-text-secondary">
              {{ t('proTable.columnSettingsHidden', { count: hiddenKeys.length }) }}
            </span>
          </a-button>
        </a-popover>
      </a-space>
    </div>

    <!-- 表格：受控分页 + 受控勾选，统一经 change 事件上抛 current/pageSize。
         未在 props 声明的属性走 $attrs 透传给 a-table（sticky/expandable/summary 等），
         inherit-attrs=false 使其落到 a-table 而非外层 div。 -->
    <a-table
      v-bind="$attrs"
      :columns="widthAdjustedColumns"
      :data-source="renderData"
      :loading="loading"
      :row-key="rowKeyResolver"
      :row-selection="rowSelectionConfig"
      :pagination="paginationConfig"
      :size="size"
      :bordered="bordered"
      :scroll="mergedScroll"
      :table-layout="tableLayout"
      :on-row="rowDnDHandlers"
      @change="onTableChange"
      @resize-column="onColumnResize"
    >
      <template #bodyCell="cell">
        <slot name="bodyCell" v-bind="cell" />
      </template>
    </a-table>
  </div>
</template>

<script setup lang="ts">
import { UnorderedListOutlined } from '@antdv-next/icons'
import type { TableColumnsType, TablePaginationConfig, TableProps } from 'antdv-next'
import { computed, ref, useAttrs, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import type { RowKey } from '@/composables/useCrudTable'
import type {
  ColumnVisibilitySettings,
  ColumnVisibilityStorage,
  ColumnWidths,
  ProPagination,
  ProTableExpose,
  RowSortResult,
} from './types'

/**
 * 行类型说明：antd 表格是“鸭子类型”消费者，内部统一以 AnyObject 处理行。
 * 这里直接复用 TableProps 的既有泛型（AnyObject），列/行类型穿透交给调用方
 * 在渲染期收窄，避免把业务行泛型塞进 Table props 触发的逆变冲突。
 */
defineOptions({ name: 'ProTable', inheritAttrs: false })

/** 行类型：与 antd 表格内部一致（AnyObject） */
type Row = NonNullable<NonNullable<TableProps['dataSource']>[number]>

/** 单列 key：优先显式 key，否则回退 dataIndex（字符串）/字段 path */
function columnKeyOf(col: NonNullable<NonNullable<TableProps['columns']>>[number]): string {
  if (typeof col.key === 'string' || typeof col.key === 'number') return String(col.key)
  if (typeof col.dataIndex === 'string') return col.dataIndex
  if (Array.isArray(col.dataIndex)) return col.dataIndex.join('.')
  return ''
}

/** 是否有子列（分组列） */
function isColumnGroup(col: NonNullable<NonNullable<TableProps['columns']>>[number]): boolean {
  return (
    Array.isArray((col as { children?: unknown }).children) &&
    ((col as { children: unknown[] }).children.length ?? 0) > 0
  )
}

const props = withDefaults(
  defineProps<{
    /** 列定义（页面可用 TableColumnsType 获得类型提示） */
    columns?: TableProps['columns']
    /** 行数据（受控：行序变更由内部副本承载，外部数据变化时同步） */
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
    /** 是否渲染「列设置」下拉（默认 false） */
    showColumnSettings?: boolean
    /** 列显隐配置：记忆与固定列 */
    columnVisibilitySettings?: ColumnVisibilitySettings
    /** 受控隐藏列 key（可选；不传则内部维护并写 storage） */
    columnHiddenKeys?: string[]
    /** 启用列宽拖拽调整（默认 false；列级 resizable:false/minWidth 尊重列自身声明） */
    columnResizable?: boolean
    /** 列宽记忆 key（默认 `pro-crud:column-width:{routeName}`；与列显隐存储独立） */
    columnResizableStorageKey?: string
    /** 开启行拖拽排序 */
    rowSortable?: boolean
    /** 手柄模式：仅手柄可拖（配合页面渲染 sort 列），默认 false=整行拖 */
    rowSortByHandle?: boolean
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
    showColumnSettings: false,
    columnVisibilitySettings: undefined,
    columnHiddenKeys: undefined,
    columnResizable: false,
    columnResizableStorageKey: undefined,
    rowSortable: false,
    rowSortByHandle: false,
  },
)

const emit = defineEmits<{
  /** 勾选变化（受控同步） */
  'update:selectedRowKeys': [keys: RowKey[]]
  /** 分页/条数变化：统一为 change 事件（current/pageSize），由上层判断走哪条 */
  change: [current: number, pageSize: number]
  /** 受控隐藏列同步 */
  'update:columnHiddenKeys': [keys: string[]]
  /** 行排序完成：交给页面决定「调后端 / 存本地 / 忽略」 */
  rowSort: [result: RowSortResult<Row>]
}>()

const { t } = useI18n()
const route = useRoute()

// ---- 列显隐：记忆与过滤 ----
/** 显隐记忆 key：显式 storageKey > 默认 pro-crud:column:{routeName} */
const columnStorageKey = computed(() => {
  const custom = props.columnVisibilitySettings?.storageKey
  if (custom) return custom
  const name = typeof route.name === 'string' ? route.name : ''
  return name ? `pro-crud:column:${name}` : 'pro-crud:column:default'
})

/** 从 localStorage 读取隐藏列（防 JSON 损坏） */
function readHiddenKeys(): string[] {
  try {
    const raw = window.localStorage.getItem(columnStorageKey.value)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Partial<ColumnVisibilityStorage>
    return Array.isArray(parsed.hiddenKeys) ? parsed.hiddenKeys : []
  } catch {
    return []
  }
}

/** 隐藏列 key 集（内部默认值；父级传 columnHiddenKeys 时受控接管） */
const innerHiddenKeys = ref<string[]>(readHiddenKeys())

/** 隐藏列 key：受控与非受控统一出口 */
const hiddenKeys = computed<string[]>({
  get() {
    return props.columnHiddenKeys ?? innerHiddenKeys.value
  },
  set(value) {
    innerHiddenKeys.value = value
    emit('update:columnHiddenKeys', value)
  },
})

/** 不可隐藏列 key 集合 */
const fixedKeySet = computed(() => new Set(props.columnVisibilitySettings?.fixedKeys ?? []))

/** 有效列：仅过滤隐藏列（分组列保持透传） */
const effectiveColumns = computed<TableColumnsType>(() => {
  const cols = props.columns ?? []
  const hidden = new Set(hiddenKeys.value)
  return cols.filter((col) => !hidden.has(columnKeyOf(col)))
})

/** 列设置面板选项：非分组列，title 取列标题（字符串），固定列标 disabled */
const columnSettingOptions = computed(() => {
  const cols = props.columns ?? []
  return cols
    .filter((col) => !isColumnGroup(col))
    .map((col) => {
      const key = columnKeyOf(col)
      // title 为 VNode/函数时不渲染，回退显示 key（避免出现 [object Object]）
      const title = typeof col.title === 'string' ? col.title : key
      return { key, title, disabled: fixedKeySet.value.has(key) }
    })
})

/** 面板勾选的是「显示集」，内部存储/透出的是隐藏集 */
const visibleColumnKeys = computed<string[]>({
  get() {
    const all = columnSettingOptions.value.map((o) => o.key)
    const hidden = new Set(hiddenKeys.value)
    return all.filter((k) => !hidden.has(k))
  },
  set(value) {
    const all = columnSettingOptions.value.map((o) => o.key)
    const selected = new Set(value)
    // 固定列强制显示，不参与隐藏
    const hidden = all.filter((k) => !selected.has(k) && !fixedKeySet.value.has(k))
    hiddenKeys.value = hidden
  },
})

/** 全选状态与半选 */
const checkAllState = computed(() => {
  const candidates = columnSettingOptions.value.filter((o) => !o.disabled)
  if (candidates.length === 0) return { checked: false, indeterminate: false }
  const checkedCount = candidates.filter((o) => visibleColumnKeys.value.includes(o.key)).length
  return {
    checked: checkedCount === candidates.length,
    indeterminate: checkedCount > 0 && checkedCount < candidates.length,
  }
})

function toggleCheckAll() {
  const all = columnSettingOptions.value.map((o) => o.key)
  visibleColumnKeys.value = checkAllState.value.checked ? [] : all
}

/** 恢复默认列显隐：清空隐藏 */
function resetColumnSettings() {
  hiddenKeys.value = []
}

// ---- 列显隐记忆写入：防抖落盘 ----
let hiddenKeysTimer: number | undefined
watch(
  hiddenKeys,
  () => {
    window.clearTimeout(hiddenKeysTimer)
    hiddenKeysTimer = window.setTimeout(() => {
      const data: ColumnVisibilityStorage = { hiddenKeys: [...hiddenKeys.value] }
      window.localStorage.setItem(columnStorageKey.value, JSON.stringify(data))
    }, 200)
  },
  { deep: true },
)

// ---- 列宽：独立开关 / 独立记忆 / 独立注入 ----
/** 列宽记忆 key：显式 columnResizableStorageKey > 默认 pro-crud:column-width:{routeName} */
const columnWidthStorageKey = computed(() => {
  const custom = props.columnResizableStorageKey
  if (custom) return custom
  const name = typeof route.name === 'string' ? route.name : ''
  return name ? `pro-crud:column-width:${name}` : 'pro-crud:column-width:default'
})

/** 从 localStorage 读取列宽记忆 */
function readColumnWidths(): ColumnWidths {
  try {
    const raw = window.localStorage.getItem(columnWidthStorageKey.value)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Partial<ColumnWidths>
    return parsed && typeof parsed === 'object' ? (parsed as ColumnWidths) : {}
  } catch {
    return {}
  }
}

/** 列宽记忆表：columnKey -> width */
const columnWidths = ref<ColumnWidths>(readColumnWidths())

/**
 * 列宽应用：开启 columnResizable 时给显隐过滤后的列注 `resizable: true`，
 * 并按回写记忆覆盖 `width`。
 *
 * antdv 的宽度记忆陷阱：内部 `resizedWidths` 只在 `base === column.width`
 * 时生效；若我们把回写宽度设回去导致 base 与 column.width 错位，内部记忆
 * 会被丢弃，与回写互相踩，产生「左拉反增宽」的基准错乱。因此这里必须保证
 * 只有一套宽度源——回写记忆始终写回列定义，且列定义保持稳定引用。
 */
const widthAdjustedColumns = computed<TableColumnsType>(() => {
  if (!props.columnResizable) return effectiveColumns.value
  return effectiveColumns.value.map((col) => {
    if (isColumnGroup(col)) return col
    const key = columnKeyOf(col)
    const next = { ...col } as Record<string, unknown> & typeof col
    if (next.key === undefined && key) next.key = key
    // 仅当本次注入过 resizable 的列才回写（列自身 resizable:false 单列关闭）
    if (next.resizable === undefined) next.resizable = true
    const savedWidth = columnWidths.value[key]
    if (savedWidth !== undefined) next.width = savedWidth
    return next as NonNullable<TableColumnsType>[number]
  })
})

/** 列宽拖动结束：回写列宽记忆；同时列定义经 widthAdjustedColumns 应用后，
 * 与 antdv 内部 resizedWidths 的 base 保持同步，判定恒真，宽度源唯一 */
function onColumnResize(width: number, _column: unknown, columnKey: unknown) {
  const key = String(columnKey ?? '')
  if (!key) return
  columnWidths.value = { ...columnWidths.value, [key]: width }
}

/** 恢复默认列宽：清空记忆 */
function resetColumnWidths() {
  columnWidths.value = {}
}

let widthsTimer: number | undefined
watch(
  columnWidths,
  () => {
    window.clearTimeout(widthsTimer)
    widthsTimer = window.setTimeout(() => {
      window.localStorage.setItem(columnWidthStorageKey.value, JSON.stringify(columnWidths.value))
    }, 200)
  },
  { deep: true },
)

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

// ---- 行排序：内部副本承载拖拽重排，外部数据变化时同步 ----
/** 实际渲染的行（开启行排序时基于内部副本，否则直接用 props 数据） */
const renderData = ref<Row[]>(props.dataSource as Row[])

/** 外部数据变化（翻页/查询/刷新）时同步副本为最新数据 */
watch(
  () => props.dataSource,
  (next) => {
    renderData.value = next ? [...(next as Row[])] : []
  },
  { immediate: true },
)

/** 当前拖拽源行 key */
const dragRowKey = ref<RowKey | null>(null)

function resolveRowKey(record: Row): RowKey {
  const def = props.rowKey as string | ((record: Row) => RowKey)
  const key = typeof def === 'function' ? def(record) : readField(record, def)
  return key
}

/** 行 DnD 处理器：整行拖或手柄拖共用（onRow + HTML5 原生事件透传） */
const rowDnDHandlers: TableProps['onRow'] = (record) => {
  if (!props.rowSortable) return {}
  const base = { draggable: !props.rowSortByHandle }
  return {
    ...base,
    onDragstart: () => {
      dragRowKey.value = resolveRowKey(record as Row)
    },
    onDragover: (event: DragEvent) => {
      event.preventDefault()
    },
    onDrop: () => {
      const fromKey = dragRowKey.value
      if (fromKey === null) return
      const toKey = resolveRowKey(record as Row)
      if (fromKey === toKey) {
        dragRowKey.value = null
        return
      }
      const current = [...renderData.value]
      const fromIndex = current.findIndex((r) => resolveRowKey(r) === fromKey)
      const toIndex = current.findIndex((r) => resolveRowKey(r) === toKey)
      if (fromIndex === -1 || toIndex === -1) {
        dragRowKey.value = null
        return
      }
      const [moved] = current.splice(fromIndex, 1)
      current.splice(toIndex, 0, moved!)
      renderData.value = current
      dragRowKey.value = null
      emit('rowSort', { fromIndex, toIndex, sortedRows: current })
    },
  }
}

/** 手柄模式：外部页面拖动手柄时通知内部记录拖拽源 */
function startRowDrag(record: Row, event: DragEvent) {
  dragRowKey.value = resolveRowKey(record)
  event.dataTransfer?.setData('text/plain', String(dragRowKey.value))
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

// 表格布局：resizable 列要求 tableLayout:'fixed'（antdv 在 scroll.x:'max-content' 时会解析成 auto，
// 导致列宽被内容自动撑开、拖拽基准错乱）。开启 columnResizable 时强制 fixed；
// 页面通过 $attrs 显式传 table-layout 则尊重之（用户明确覆盖优先）。
const tableLayout = computed<'fixed' | 'auto' | undefined>(() => {
  const passthrough = attrs.tableLayout as 'fixed' | 'auto' | undefined
  if (passthrough) return passthrough
  return props.columnResizable ? 'fixed' : undefined
})

// ---- 暴露：清空 / 设置勾选 / 列设置重置 / 列宽重置 / 手柄拖源 ----
defineExpose<ProTableExpose<Row>>({
  clearSelection,
  selectAll(keys: RowKey[]) {
    emit('update:selectedRowKeys', [...keys])
  },
  unselectAll() {
    emit('update:selectedRowKeys', [])
  },
  resetColumnSettings,
  resetColumnWidths,
  startRowDrag,
})
</script>
