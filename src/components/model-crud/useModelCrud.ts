/**
 * 模型 CRUD 引擎逻辑层（推倒重来的核心）：把 ModelCrudPage 里所有 schema 派生与
 * CRUD 流程搬进 composable，返回完全开放的状态与 handlers。
 *
 * 设计边界：本 composable 只负责「数据 + 行为」，不负责「长什么样」。
 * 页面用 ProCrudPage + ModelCell + ModelFormModal 自由拼装，这里只提供
 * 默认的 columns / searchFields / request / 表单状态 / 增删改批删流程，
 * 任何一项都能被调用方覆盖或替换：
 * - 想改提交逻辑：不调 submitForm，自己发 api（或包一层再调）
 * - 想改列/搜索区：覆盖 crud.columns / crud.searchFields 后再传入 ProCrudPage
 * - 想整体重做删除确认：不调 confirmDelete，自己写 modal.confirm
 *
 * 协作约定：表单「校验」在 ModelFormModal 内部完成（它持 formRef），校验通过后
 * 向上 emit('ok')；composable 的 submitForm 只负责「组装 payload + 调 api +
 * 提示 + 关闭 + 刷新」，二者通过 @ok="() => crud.submitForm()" 衔接，互不感知细节。
 */
import { useApp } from '@/composables/app'
import type { ModelApi } from '@/api/model'
import type { PageResult } from '@/api/http'
import type { TableColumnsType } from 'antdv-next'
import { toColumns, toSearchFields } from '@/models/fields'
import type { FieldDef, ModelDef, ModelPermission } from '@/models/types'

export interface UseModelCrudOptions {
  model: MaybeRefOrGetter<ModelDef>
  api: MaybeRefOrGetter<ModelApi<{ id: number }>>
}

/** 行拖拽代理所需最小形状（与 ProTableExpose 的泛型解耦） */
export interface TableDragSource {
  startRowDrag: (record: Record<string, unknown>, event: DragEvent) => void
}

export interface UseModelCrudReturn {
  // ---- 派生数据（页面可覆盖后传入 ProCrudPage / ModelFormModal）----
  searchFields: ComputedRef<ReturnType<typeof toSearchFields>>
  columns: ComputedRef<TableColumnsType>
  formFields: ComputedRef<FieldDef[]>
  rowKey: ComputedRef<string>
  /** 按钮权限来源（后续对接后端时把这里改成动态来源，消费侧不感知） */
  permissions: ComputedRef<readonly ModelPermission[]>
  /** 勾选列是否开启：selectable 显式 true，或存在 batchDelete 权限时强制开 */
  selectable: ComputedRef<boolean>
  /** 拖拽排序模式：'handle' | 'row' | null（null = 不排序） */
  sortableMode: ComputedRef<'handle' | 'row' | null>
  /** 权限判定（页面覆盖工具栏/操作列按钮时直接用） */
  canCreate: ComputedRef<boolean>
  canEdit: ComputedRef<boolean>
  canDelete: ComputedRef<boolean>
  canBatchDelete: ComputedRef<boolean>
  canView: ComputedRef<boolean>
  canImport: ComputedRef<boolean>
  canExport: ComputedRef<boolean>
  /** 是否有需要渲染按钮的权限（决定 action 列是否出现） */
  hasRowActions: ComputedRef<boolean>
  fieldOf: (key: string) => FieldDef | undefined
  // ---- 数据流（ProCrudPage 直接消费）----
  buildParams: (
    query: Record<string, unknown>,
    pageIndex: number,
    pageSize: number,
  ) => Record<string, unknown>
  request: (params: Record<string, unknown>) => Promise<PageResult<Record<string, unknown>>>
  // ---- 表单状态（ModelFormModal 消费）----
  formOpen: Ref<boolean>
  formModel: Record<string, unknown>
  editingId: Ref<number | null>
  formSubmitting: Ref<boolean>
  openCreate: () => void
  openEdit: (record: Record<string, unknown>) => void
  // ---- 详情状态（ModelDetailModal 消费）----
  detailOpen: Ref<boolean>
  detailModel: Record<string, unknown>
  /** 详情展示字段 = fields 全量（含 hidden，hidden 只约束表格列），detailable:false 摘掉 */
  detailFields: ComputedRef<FieldDef[]>
  openDetail: (record: Record<string, unknown>) => void
  /** 提交：组装 payload → api → 提示 → 关闭 → 刷新（校验已由 Modal 完成） */
  submitForm: () => Promise<void>
  /** 默认折叠列（hidden 字段），页面可接管初始态 */
  hiddenKeys: Ref<string[]>
  // ---- 删除 / 批量删除（默认流程，页面可整体替换）----
  confirmDelete: (record: Record<string, unknown>) => void
  confirmBatchDelete: (keys: unknown[] | readonly unknown[]) => void
  // ---- 钩子接线（composable 不持有组件 ref，刷新/清勾选由页面注入）----
  bindCrudRef: (handle: { refresh?: () => Promise<void>; clearSelection?: () => void }) => void
  /** 行拖拽手柄：代理给页面传入的 ProTable 实例 */
  onHandleDragStart: (
    record: Record<string, unknown>,
    event: DragEvent,
    tableRef?: Ref<TableDragSource | undefined>,
  ) => void
}

export function useModelCrud(options: UseModelCrudOptions): UseModelCrudReturn {
  const { t } = useI18n()
  const { message, modal } = useApp()

  const model = computed(() => toValue(options.model))
  const api = computed(() => toValue(options.api))
  const rowKey = computed(() => model.value.rowKey ?? 'id')

  // ---- 按钮权限：白名单显式声明，缺省空数组 = 只读 ----
  // 留后端口：后续对接后端时，把 permissions 换成 Ref/响应式/请求结果仍未此形状，
  // 下面全部 canXxx 派生访问点与页面消费都不需要改。
  const permissions = computed<readonly ModelPermission[]>(() => model.value.permissions ?? [])

  const can = (perm: ModelPermission) => new Set(permissions.value).has(perm)
  const canCreate = computed(() => can('add'))
  const canEdit = computed(() => can('edit'))
  const canDelete = computed(() => can('delete'))
  const canBatchDelete = computed(() => can('batchDelete'))
  const canView = computed(() => can('view'))
  const canImport = computed(() => can('import'))
  const canExport = computed(() => can('export'))
  /**
   * 操作列出现条件：任一「行内按钮」权限存在。
   * 注意不含 canCreate——新增是工具栏按钮，不该触发操作列出现（否则会出现空操作列）。
   */
  const hasRowActions = computed(() => canEdit.value || canDelete.value || canView.value)

  /**
   * 勾选列：selectable 显式声明，或存在 batchDelete 权限时强制开启。
   * 注意「勾选 ≠ 批量删除」：勾选列可能用于导出等其它用途，故独立可配。
   */
  const selectable = computed(() => model.value.selectable === true || canBatchDelete.value)

  /** 拖拽排序模式解析：对象式配置，handle/row 两种拖法分开 */
  const sortableMode = computed<'handle' | 'row' | null>(() =>
    model.value.sortable === false || model.value.sortable === undefined
      ? null
      : model.value.sortable.mode,
  )

  /** 搜索区字段 */
  const searchFields = computed(() => toSearchFields(model.value.fields))

  /** 表格列：拖拽手柄列 + 业务列 + 操作列（均以按钮权限/排序模式驱动出现） */
  const columns = computed<TableColumnsType>(() => [
    ...(sortableMode.value === 'handle'
      ? [{ key: 'dragsort', width: 48, align: 'center' as const }]
      : []),
    ...toColumns(model.value.fields),
    ...(hasRowActions.value ? [{ title: t('modelCrud.action'), key: 'action', width: 140 }] : []),
  ])

  /** 字段索引（列 key → FieldDef） */
  const fieldsByKey = computed(() => {
    const map = new Map<string, FieldDef>()
    for (const f of model.value.fields) map.set(f.prop, f)
    return map
  })

  function fieldOf(key: string): FieldDef | undefined {
    return fieldsByKey.value.get(key)
  }

  /** 默认折叠列：schema 里 hidden 的字段 */
  const hiddenKeys = ref<string[]>(model.value.fields.filter((f) => f.hidden).map((f) => f.prop))

  /** 平铺出参：查询条件 + pageIndex/pageSize（对齐 mock 后端契约） */
  const buildParams = (query: Record<string, unknown>, pageIndex: number, pageSize: number) => ({
    ...query,
    pageIndex,
    pageSize,
  })

  /** 列表请求：拆行 + 总数 */
  const request = async (
    params: Record<string, unknown>,
  ): Promise<PageResult<Record<string, unknown>>> => {
    const res = await api.value.list(params)
    return { rows: res.rows as Record<string, unknown>[], total: res.total }
  }

  // ---- 表单字段 / 状态 ---------------------------------------------------
  const formFields = computed(() => model.value.fields.filter((f) => isEditableOf(f)))

  function isEditableOf(field: FieldDef): boolean {
    // json 嵌套对象只读展示不进表单（显式 editable:true 可放行）；id 主键不可编辑
    if (field.kind === 'json') return field.editable ?? false
    if (field.prop === 'id') return false
    // image/avatar/file 默认进表单（表内 FormUpload 上传/更换，url 由 FormUpload 收敛回写）
    return field.editable ?? true
  }

  const formOpen = ref(false)
  const formSubmitting = ref(false)
  const editingId = ref<number | null>(null)
  const formModel = reactive<Record<string, unknown>>({})

  function openCreate() {
    editingId.value = null
    clearForm()
    // 注入字段声明中的 defaultValue（编辑态被行数据覆盖）
    for (const f of formFields.value) {
      if (f.defaultValue !== undefined) formModel[f.prop] = f.defaultValue
    }
    formOpen.value = true
  }

  function openEdit(record: Record<string, unknown>) {
    editingId.value = Number(record[model.value.rowKey ?? 'id'])
    clearForm()
    Object.assign(formModel, record)
    formOpen.value = true
  }

  // ---- 详情：把行对象拷进 detailModel 打开弹窗（对称 openEdit，只读不写）----
  const detailOpen = ref(false)
  const detailModel = reactive<Record<string, unknown>>({})
  /** 详情展示字段 = 全量 fields（详情默认看全量，含表格折叠列），只摘 detailable:false */
  const detailFields = computed(() => model.value.fields.filter((f) => f.detailable !== false))

  function openDetail(record: Record<string, unknown>) {
    clearDetail()
    Object.assign(detailModel, record)
    detailOpen.value = true
  }

  function clearDetail() {
    for (const key of Object.keys(detailModel)) delete detailModel[key]
  }

  function clearForm() {
    for (const key of Object.keys(formModel)) delete formModel[key]
  }

  /**
   * 编辑态空值归一：用户清空字段后必须显式提交空值，
   * 否则 merge 型更新会把旧值留在记录里。
   * - 文本 / 长文本：''
   * - 标签：[]；布尔：false
   * - 数字 0、布尔 false、空数组等有效值原样保留
   * - 其余（日期 / 选择 / 文件等）：null
   */
  function normalizeEmptyValue(field: FieldDef, value: unknown): unknown {
    if (value !== '' && value !== undefined && value !== null) return value
    switch (field.kind) {
      case 'text':
      case 'longtext':
        return ''
      case 'tag':
        return []
      case 'boolean':
        return false
      default:
        return null
    }
  }

  /** 新增：空值不提交，交给服务端默认值 */
  function buildCreatePayload(): Record<string, unknown> {
    const payload: Record<string, unknown> = {}
    for (const field of formFields.value) {
      const v = formModel[field.prop]
      if (v !== '' && v !== undefined && v !== null) payload[field.prop] = v
    }
    return payload
  }

  /** 编辑：全量提交所有可编辑字段，清空字段显式带上空值 */
  function buildUpdatePayload(): Record<string, unknown> {
    const payload: Record<string, unknown> = {}
    for (const field of formFields.value) {
      payload[field.prop] = normalizeEmptyValue(field, formModel[field.prop])
    }
    return payload
  }

  /** 提交：新增省略空值 / 编辑全量提交 → api → 提示 → 关闭 → 刷新 */
  async function submitForm(): Promise<void> {
    formSubmitting.value = true
    try {
      const id = editingId.value
      const payload = id !== null ? buildUpdatePayload() : buildCreatePayload()
      if (id !== null) {
        await api.value.update(id, payload)
        message.success(t('modelCrud.updateSuccess'))
      } else {
        await api.value.create(payload)
        message.success(t('modelCrud.createSuccess'))
      }
      formOpen.value = false
      await refreshTable()
    } finally {
      formSubmitting.value = false
    }
  }

  // ---- 删除 / 批量删除 --------------------------------------------------
  function confirmDelete(record: Record<string, unknown>) {
    modal.confirm({
      title: t('modelCrud.deleteConfirmTitle'),
      content: t('modelCrud.deleteConfirmContent', {
        id: record[model.value.rowKey ?? 'id'],
      }),
      okText: t('modelCrud.delete'),
      cancelText: t('modelCrud.cancel'),
      centered: true,
      onOk: () => removeOneAndRefresh(Number(record[model.value.rowKey ?? 'id'])),
    })
  }

  async function removeOneAndRefresh(id: number) {
    await api.value.remove(id)
    message.success(t('modelCrud.deleteSuccess'))
    await refreshTable()
  }

  function confirmBatchDelete(keys: unknown[] | readonly unknown[]) {
    const ids = keys.map((k) => Number(k))
    if (ids.length === 0) return
    modal.confirm({
      title: t('modelCrud.batchDeleteConfirmTitle'),
      content: t('modelCrud.batchDeleteConfirmContent', { count: ids.length }),
      okText: t('modelCrud.batchDelete'),
      cancelText: t('modelCrud.cancel'),
      centered: true,
      onOk: () => removeManyAndRefresh(ids),
    })
  }

  async function removeManyAndRefresh(ids: number[]) {
    await api.value.batchRemove(ids)
    message.success(t('modelCrud.batchDeleteSuccess'))
    await refreshTable()
    clearSelection?.()
  }

  // ---- 钩子接线：刷新 / 清勾选由页面注入（本 composable 不持有任何组件 ref）----
  let refreshTable: () => Promise<void> = async () => {}
  let clearSelection: (() => void) | undefined

  function bindCrudRef(handle: { refresh?: () => Promise<void>; clearSelection?: () => void }) {
    // 包装为 async：页面传入的可选链 ref 调用（crudPageRef.value?.refresh()）可能返回 undefined
    if (handle.refresh) {
      const refresh = handle.refresh
      refreshTable = () => Promise.resolve(refresh())
    }
    if (handle.clearSelection) clearSelection = handle.clearSelection
  }

  /** 行拖拽手柄：代理给页面传入的 ProTable 实例 */
  function onHandleDragStart(
    record: Record<string, unknown>,
    event: DragEvent,
    tableRef?: Ref<TableDragSource | undefined>,
  ) {
    tableRef?.value?.startRowDrag?.(record, event)
  }

  return {
    searchFields,
    columns,
    formFields,
    rowKey,
    permissions,
    selectable,
    sortableMode,
    canCreate,
    canEdit,
    canDelete,
    canBatchDelete,
    canView,
    canImport,
    canExport,
    hasRowActions,
    fieldOf,
    buildParams,
    request,
    formOpen,
    formModel,
    editingId,
    formSubmitting,
    openCreate,
    openEdit,
    submitForm,
    hiddenKeys,
    detailOpen,
    detailModel,
    detailFields,
    openDetail,
    confirmDelete,
    confirmBatchDelete,
    bindCrudRef,
    onHandleDragStart,
  }
}
