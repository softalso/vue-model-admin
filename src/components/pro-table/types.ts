import type { RowKey } from '@/composables/useCrudTable'

/** 列设置配置：显隐 + 列宽调整的开关与记忆项 */
export interface ColumnSettings {
  /** 本地记忆 key（默认 `pro-crud:column:{routeName}`；同页多表/路由名取不到时必传区分） */
  storageKey?: string
  /** 不可隐藏的列 key（如「操作」列），面板中禁用 */
  fixedKeys?: string[]
  /**
   * 是否启用列宽拖拽调整（1.8.1 ColumnType.resizable），默认 true。
   *
   * 注意 antdv 1.6+ 的平衡策略：若全部列都带数值 width 且总和小于容器宽度，
   * 拖宽某列时其余列会被等比拉伸「补满」，导致落不到目标宽度。要让拖宽精确，
   * 需至少留一列不设 width 作为弹性列吸收余量（见 antdv table 文档 resizable）。
   */
  resizable?: boolean
}

/** 列设置持久化结构（藏在 localStorage 单对象下，随任意变更整体写入） */
export interface ColumnSettingsStorage {
  /** 隐藏列 key 集合（存隐藏集：新增列默认显示） */
  hiddenKeys: string[]
  /** 列宽记忆：columnKey -> width */
  columnWidths: Record<string, number>
}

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
  /** 重置列设置为默认（全部显示 + 默认列宽） */
  resetColumnSettings: () => void
  /** 手柄模式：页面拖动 sort 手柄时调用，记录拖拽源 */
  startRowDrag: (record: Row, event: DragEvent) => void
}

export type { RowKey }
