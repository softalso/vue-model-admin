/**
 * 模型 schema 类型系统：一张表的「字段字典」。
 *
 * 引擎按 kind 驱动三件事：
 * 1. 表格列定义（fields.ts 的 toColumns / 单元格渲染走 ModelCell.vue）
 * 2. 搜索区控件（fields.ts 的 toSearchFields）
 * 3. 新增/编辑表单控件（ModelFormModal.vue，字段可用 formOptions / #field-xxx slot 覆盖）
 *
 * 想加一种字段表现：扩展 FieldKind 联合类型 → 补 fields.ts 映射 → 补 ModelCell/ModelFormModal 分支，
 * 或按字段用 formOptions / slot 局部覆盖。
 */
import type { ColProps, Rule, TableColumnType } from 'antdv-next'
import type { SearchField } from '@/c/pro-search/types'

/**
 * 表单控件默认的时间值格式：控件产出与 fromWire 回填共用同一份常量，
 * 避免组件与 normalize 两处硬编码导致格式漂移。
 */
export const DATE_VALUE_FORMAT = 'YYYY-MM-DD'
export const DATETIME_VALUE_FORMAT = 'YYYY-MM-DD HH:mm:ss'

/** 字段表现类型：决定表格单元格、搜索控件、表单控件三处渲染 */
export type FieldKind =
  /** 短文本：搜索/表单用 a-input，单元格默认文本 */
  | 'text'
  /** 长文本：表单用 a-textarea，单元格截断+tooltip */
  | 'longtext'
  /** 数字：a-input-number，单元格千分位 */
  | 'number'
  /** 金额：a-input-number(前缀¥)，单元格 ¥ 千分位 */
  | 'money'
  /** 百分比：表单 0-100 a-input-number(后缀%)，单元格 % 文本 */
  | 'percent'
  /** 单选枚举：options 驱动，表单/搜索 a-select */
  | 'select'
  /** 通用状态类枚举（如启用/停用）：渲染彩色 tag */
  | 'status'
  /** 标签集合：值为数组，多选控件，单元格渲染多个小 tag */
  | 'tag'
  /** 布尔：表单 a-switch，单元格渲染只读开关 */
  | 'boolean'
  /** 日期 YYYY-MM-DD：a-date-picker，搜索 a-range-picker */
  | 'date'
  /** 日期时间：a-date-picker showTime，搜索含时间区间 */
  | 'datetime'
  /** 头像地址：a-input 录入，单元格 a-avatar 渲染 */
  | 'avatar'
  /** 图片地址：单元格缩略图渲染 */
  | 'image'
  /** 文件上传/更换：仅表单编辑态（表单用 FormUpload），值 = url 或 url 列表按 valueMode 序列化 */
  | 'file'
  /** 嵌套对象：只读（editable 恒 false），单元格 JSON 缩略预览 */
  | 'json'

/** 单选项：渲染 tag 时可带 color（antd tag color 值） */
export interface ModelOption {
  label: string
  value: string | number
  color?: string
}

/** 下拉/树形选项形状（与 pro-search 的 SearchOption 同形；models 层持有一份，不依赖组件层） */
export interface SearchOption {
  label: string
  value: string | number
  children?: SearchOption[]
}

/**
 * 远程选项声明（统一源）：key 是选项集唯一标识，fetcher 拉出 SearchOption[]。
 * 搜索区 / 表单 / 表格三处共用同一份结果，接口只打一次（见 models/options.ts 解析层）。
 */
export interface OptionsRequest {
  /** 选项集唯一标识：同一 key 一次拉取、处处共享 */
  key: string
  /** 拉取函数（返回 { label, value, children? }[]） */
  fetcher: () => Promise<SearchOption[]>
}

/** 字段渲染状态：控制 v-if、以及透传给控件的全部 props（见 FormOptions.effect） */
export interface FieldRenderState {
  /** v-if：是否渲染该 form-item（模板级，非组件 props） */
  visible: boolean
  /**
   * 透传给控件的 props（disabled / options / placeholder / maxlength... 随 antd 原生属性走）。
   * 注意：setState 对 props 是**整体替换**（覆盖整个对象，非逐键合并），
   * 静态 formOptions.props 不受影响（渲染时先合并静态、再合动态）；
   * 同一 effect 多次 setState 相同字段时，后一次覆盖前一次，需自行拼接保留。
   */
  props?: Record<string, unknown>
}

/** effect 钩子上下文：读 form 自动建依赖，写 setState 改渲染状态 */
export interface FieldEffectCtx {
  /** 当前表单响应式对象：读它 → Vue 自动建立依赖；写它 → 联动赋值 / 清空 */
  form: Record<string, unknown>
  /** 是否编辑态 */
  editing: boolean
  /** 写目标字段的渲染状态（改谁传谁的 prop）；undefined 重置为默认态 */
  setState: (prop: string, state: Partial<FieldRenderState> | undefined) => void
}

/**
 * 表单层配置（原 formProps + formComponent 的收敛入口，并补充表单专属数据源）：
 * 三层对称设计——搜索层用 searchOptions、表单层用 formOptions、共享数据用 optionsRequest。
 */
export interface FormOptions {
  /** 覆盖表单控件：组件对象，或字符串短名（'radio-group'/'switch'/'tree-select' 等，查共享控件表） */
  formComponent?: string | Component
  /** 控件 props（placeholder / rows / min / max / options 等），等于原 formProps */
  props?: Record<string, unknown>
  /** 表单层专属远程源：优先于字段级 optionsRequest，仅表单消费，表单打开时拉取 */
  request?: () => Promise<SearchOption[]>
  /** 表单层静态选项：优先于字段级 optionsRequest 的已加载结果 */
  options?: ModelOption[]
  /**
   * 联动钩子：字段渲染状态的编程式入口。逐字段精确依赖追踪——函数里读 form 的哪个字段，
   * 只有它变化才重跑；打开弹窗先跑一次（编辑态天然按回显值算）。用它做：
   * 显隐（setState visible）、禁用/置灰（props.disabled / class）、动态选项（props.options，
   * 级联数据源在此 fetch——request 缓存键不含参数，不适用于联动）、必填（props 里带 rules）。
   * 不做"控件切换"：模型按 kind 默认控件渲染，整形态互换走 #field-{prop} slot（见 formOptions.effect）。
   */
  effect?: (ctx: FieldEffectCtx) => void
}

/** 字段定义 */
export interface FieldDef {
  /** 行字段名（行对象 key / 表单 model key） */
  prop: string
  /** 表头 / 表单标签（页面自行 t() 后传入） */
  label: string
  /** 表现类型 */
  kind: FieldKind
  /** select/status/tag/boolean 型选项；boolean 不传用通用文案 */
  options?: ModelOption[]
  /** 是否参与搜索区（默认 true；avatar/image/json/file 不参与搜索，不受此字段影响） */
  searchable?: boolean
  /** 是否出现在新增/编辑表单（默认 true；json 默认 false，id 恒不进表单） */
  editable?: boolean
  /** 是否必填（表单校验「请填写」） */
  required?: boolean
  /**
   * 是否出现在详情（view）中（缺省 true）。
   * 与 hidden（表格默认折叠列）完全独立：hidden 只影响表格列，详情默认带全部字段
   * （含 hidden），只有 detailable:false 才真正把字段从详情摘掉（如敏感字段）。
   */
  detailable?: boolean
  /** 表格列宽（不传按 kind 推算，见 fields.ts） */
  width?: number
  /** 默认隐藏列（超长/低频字段交列设置面板） */
  hidden?: boolean
  /**
   * antdv 列参数透传：任意列级配置直接写这里（fixed/sorter/filters/render/onCell/resizable/colSpan...），
   * 不做枚举透传，schema 声明覆盖 fields.ts 的 kind 默认（width/ellipsis/align）。
   */
  columnProps?: Partial<TableColumnType>
  /**
   * 搜索区配置（SearchField 契约）：
   * - span：栅格占位（默认 8，一行 3 个；密集布局给 6/12）
   * - props：透传给搜索控件的 props（showSearch/placeholder 等）
   * - 也可覆盖 options/type/request 等（高级用法），ProSearch 直接消费。
   *   注意：searchOptions.request 是"搜索层专属"的数据源入口，优先于本字段的 optionsRequest；
   *   正常场景直接配 optionsRequest 让搜索/表单/表格共享即可。
   */
  searchOptions?: Partial<SearchField>
  /**
   * 远程选项（统一源，推荐）：声明一次，搜索区 / 表单 / 表格单元格三处共享同一份数据，
   * 接口只打一次（见 models/options.ts 的解析层）。示例：
   *   optionsRequest: { key: 'product-categories', fetcher: fetchProductCategories }
   * 优先级：各层专属入口（searchOptions.request / formOptions.request）优先于本统一源；
   * 静态 options 是本统一源未加载时的兜底。
   */
  optionsRequest?: OptionsRequest
  /**
   * 表单层配置（与 searchOptions 对称的独立入口）：
   * - formComponent：覆盖表单控件（组件对象或字符串短名，见共享控件表）
   * - props：控件 props（placeholder / rows / min / max / options 等，等于原 formProps）
   * - request：表单层专属远程源，优先于字段级 optionsRequest；表单打开时拉取，
   *   适合做"随表单状态变化的选项"（如级联筛选）
   * - options：表单层静态选项，优先于字段级 optionsRequest 的已加载结果
   * 都不配时表单回退到：字段级 optionsRequest → 静态 field.options → kind 默认控件。
   */
  formOptions?: FormOptions
  /**
   * date/datetime 的线格式（后端契约），可选。
   * 缺省：字符串按控件产出原样下发/回填（不猜粒度）；Date/dayjs 走 apiConfig 兜底。
   * 声明后：提交时按控件格式解析并格式化到本格式，回填时反向解析到控件格式。
   */
  wireFormat?: string
  /** 新增弹窗的初始值（编辑时被行数据覆盖） */
  defaultValue?: unknown
  /** 新增/编辑弹窗校验规则（追加在 required 之后，antd Rule 形状） */
  formRules?: Rule[]
}

/** 模型按钮权限：显式白名单，缺省 = 空数组 = 纯只读 */
export type ModelPermission =
  /** 新增（工具栏「新增」按钮 → 打开创建表单） */
  | 'add'
  /** 编辑（操作列「编辑」按钮 → 打开编辑表单） */
  | 'edit'
  /** 删除（操作列「删除」+ 批量删除的确认流程） */
  | 'delete'
  /** 查看详情（操作列「查看」按钮 → 打开详情弹窗） */
  | 'view'
  /** 导入（工具栏「导入」按钮；当前为占位提示，待接入真实导入流程） */
  | 'import'
  /** 导出（工具栏「导出」按钮；当前为占位提示，待接入真实导出流程） */
  | 'export'
  /** 批量删除（工具栏，选中行时出现；存在该权限 → 强制开启勾选列） */
  | 'batchDelete'

/**
 * 模型按钮权限来源：
 * - 页面传值：静态数组（ModelDef.permissions）或运行时动态数组（页面 ref），当前用静态
 * - 后续对接后端：把这里改成 Ref/响应式/请求结果的折叠，消费侧已统一走
 *   canCreate/canEdit 等派生访问点，不感知来源变化
 */
export type ModelPermissions = readonly ModelPermission[]

/** 布局渲染上下文：render 节点回调可拿到响应式表单对象，直接读写值 */
export interface FormLayoutRenderCtx {
  /** 表单响应式对象（与 FieldEffectCtx.form 同源，直接读写其属性） */
  form: Record<string, unknown>
  /** 是否编辑态 */
  editing: boolean
}

/**
 * 布局树节点。字段叶子只引用 prop、不携带控件配置——控件三通道
 * （#field-{prop} slot / formComponent / kind 默认）全部由 ModelFormField 按
 * FieldDef 照常处理，布局只决定「摆在哪」，因此与既有表单模板零冲突。
 */
export type FormLayoutItem =
  /** 字段叶子（简写省略 type）：把该字段的 form-item 渲染到此位置 */
  | { field: string; span?: number; labelCol?: ColProps }
  /** 分组容器（简写省略 type）：带标题的分块，内嵌子节点递归渲染 */
  | { children: FormLayoutItem[]; title?: string; span?: number }
  /** 分割线（可带标题，渲染为 antd Divider） */
  | { type: 'divider'; title?: string }
  /** 页面具名 slot 占位：渲染 <template #slot名> 注入的任意 DOM */
  | { type: 'slot'; slot: string; span?: number }
  /** schema 内直接写 DOM：render 回调返回 VNode（如 h('div', ...)） */
  | { type: 'render'; render: (ctx: FormLayoutRenderCtx) => unknown; span?: number }

/**
 * 表单布局排版配置（挂 ModelDef.formLayout，可选——不配则完全维持现状）：
 * 一层结构、一行字段是基本配置；分组/插入件是高级能力。span 以「格」计，
 * 由 columns 折算为 24 栅格（columns:2 时 span:1 = 半行，span:2 = 整行）。
 */
export interface FormLayout {
  /** 弹窗宽度（默认 640） */
  width?: number
  /** 一行几格（1/2/3/4；缺省 1 = 单列，即现状） */
  columns?: number
  /**
   * label 布局（antd ColProps，默认 { span: 5 }）。**多列/跨列混合布局建议用
   * 固定像素 `{ flex: '120px' }`**——注意必须是**带 px 单位的字符串**：只有字符串
   * 才会被解析为 `flex: 0 0 120px`（固定宽）；写无单位数字 `{ flex: 120 }` 会被
   * 当成伸缩比例 `flex: 120 120 auto`，不是宽度！span 是相对栅格，字段列一宽一窄
   * 时换算出的 label 绝对宽度不一致，导致右倾或 label 挤没；flex 固定后 label 恒定、
   * 控件自动吃满剩余（antd form 的 control 区默认 flexGrow:1）。个别长 label 字段
   * 可在布局树节点上用 labelCol 单独覆盖。
   */
  labelCol?: ColProps
  /**
   * 布局树根：每项是一个字段 / 分组 / 插入件。缺省时 = 全部表单字段按序流式
   * 铺进 columns 网格（只配 columns 就能多列）。
   */
  groups?: FormLayoutItem[]
}

/** 一张表（模型）的完整描述：引擎只依赖这个对象渲染页面 */
export interface ModelDef {
  /** 模型唯一 key（路径 /models/:key 与后端 /api/:key 对齐） */
  key: string
  /** 行主键字段（默认 'id'） */
  rowKey?: string
  /** 字段字典（顺序即表格列顺序） */
  fields: FieldDef[]
  /**
   * 按钮权限白名单：数组里放什么就渲染哪些操作按钮（工具栏 + 操作列）。
   * 显式声明，缺省空数组 = 纯只读；后续可改为动态来源对接后端。
   */
  permissions?: ModelPermissions
  /**
   * 勾选列独立入口（列头 checkbox 排）。
   * 注意：存在 batchDelete 权限时强制开启，即使该值为 false/缺省。
   */
  selectable?: boolean
  /**
   * 行拖拽排序（纯本地重排当前页，不持久化）：
   * - false / 缺省：不开启
   * - { mode: 'handle' }：拖拽手柄列（渲染手柄列 + 仅手柄可拖）
   * - { mode: 'row' }：整行任意位置可拖（不渲染手柄列）
   */
  sortable?: false | { mode: 'handle' | 'row' }
  /** 默认每页条数（默认 10，可被页面透传覆盖） */
  defaultPageSize?: number
  /** 后端列表接口路径（默认 '/' + key） */
  listPath?: string
  /** 详情渲染选项（view 权限的详情弹窗） */
  detailOptions?: {
    /** 空值处理：true = 空字段整行收起；false/缺省 = 显示占位「—」（对齐 antd Descriptions） */
    hideEmpty?: boolean
  }
  /** 新增/编辑表单布局排版（可选；不配则维持现有单列布局） */
  formLayout?: FormLayout
}

/** 文件字段存储值里的一项（files valueMode 用）：url 必填，元数据可选 */
export interface StoredFileMeta {
  url: string
  name?: string
  size?: number
  ext?: string
}

/** 行值类型：按字段 kind 推导（schema 单一来源，api 行类型自动生成，无需 8 份镜像） */
export type FieldValueOf<F extends FieldDef> = F['kind'] extends 'tag'
  ? string[]
  : F['kind'] extends 'boolean'
    ? boolean
    : F['kind'] extends 'json'
      ? unknown
      : F['kind'] extends 'file'
        ? string | string[] | StoredFileMeta[]
        : F['kind'] extends 'number' | 'money' | 'percent'
          ? number
          : F['kind'] extends 'select' | 'status'
            ? string | number
            : string

/** 从模型字段字典推导行对象类型 */
export type RowFromFields<F extends readonly FieldDef[]> = {
  [P in F[number] as P['prop']]?: FieldValueOf<P>
} & { id: number }
