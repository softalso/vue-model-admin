import type { RowKey } from '@/composables/useCrudTable'

/** 列显隐配置（列设置面板）：记忆与固定列 */
export interface ColumnVisibilitySettings {
  /** 本地记忆 key（默认 `pro-crud:column:{routeName}`；同页多表/路由名取不到时必传区分） */
  storageKey?: string
  /** 不可隐藏的列 key（如「操作」列），面板中禁用 */
  fixedKeys?: string[]
}

/** 列显隐持久化结构：隐藏列 key 集合（存隐藏集：新增列默认显示） */
export interface ColumnVisibilityStorage {
  hiddenKeys: string[]
}

/** 列宽记忆：columnKey -> width */
export type ColumnWidths = Record<string, number>

/** 行排序结果事件参数 */
export interface RowSortResult<Row = unknown> {
  /** 源位置（拖动前下标） */
  fromIndex: number
  /** 目标位置（放置后下标） */
  toIndex: number
  /** 重排后的完整行数组（当前页） */
  sortedRows: Row[]
}

/** 分页配置（沿用 antd Table 分页的受控属性子集） */
export interface ProPagination {
  current: number
  pageSize: number
  total: number
}

/** 表格工具栏配置：可根据需要显隐批量操作条能力 */
export interface ProToolbarConfig {
  /** 是否展示"已选 N 项"的批量操作横条（依赖勾选功能开启） */
  showBatchBar?: boolean
  /** 批量操作按钮文案（页面自行 t() 后传入） */
  batchText?: string
}

/** ProTable 暴露的方法 */
export interface ProTableExpose<Row = unknown> {
  /** 清空当前勾选 */
  clearSelection: () => void
  /** 设置指定 key 为勾选集（全选当前页可传入当页全部 key） */
  selectAll: (keys: RowKey[]) => void
  /** 取消全选 */
  unselectAll: () => void
  /** 重置列显隐为默认（全部显示） */
  resetColumnSettings: () => void
  /** 重置列宽为默认（清空拖宽记忆） */
  resetColumnWidths: () => void
  /** 手柄模式：页面拖动 sort 手柄时调用，记录拖拽源 */
  startRowDrag: (record: Row, event: DragEvent) => void
}

export type { RowKey }
