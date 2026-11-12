import type { RowKey } from '@/composables/useCrudTable'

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
export interface ProTableExpose {
  /** 清空当前勾选 */
  clearSelection: () => void
  /** 设置指定 key 为勾选集（全选当前页可传入当页全部 key） */
  selectAll: (keys: RowKey[]) => void
  /** 取消全选 */
  unselectAll: () => void
}

export type { RowKey }
