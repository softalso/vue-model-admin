/**
 * 模型 schema 类型系统：一张表的「字段字典」。
 *
 * ModelCrudPage 引擎按 kind 驱动三件事：
 * 1. 表格列渲染（单元格自定义渲染，见 fields.ts 的 makeCellKindMap）
 * 2. 搜索区控件（searchable 字段按 kind 映射控件）
 * 3. 新增/编辑表单控件（editable 字段按 kind 映射控件）
 *
 * 想加一种字段表现：扩展 FieldKind 联合类型 → fields.ts 渲染映射 → 表单映射，
 * 单点改动即对所有模型生效（依赖 antdv-next 组件，用前已过 antdv_info / antdv_demo）。
 */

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
  /** 嵌套对象：只读（editable 恒 false），单元格 JSON 缩略预览 */
  | 'json'

/** 单选项：渲染 tag 时可带 color（antd tag color 值） */
export interface ModelOption {
  label: string
  value: string | number
  color?: string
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
  /** 是否参与搜索区（默认 true，avatar/image/json 强制 false） */
  searchable?: boolean
  /** 是否出现在新增/编辑表单（avatar/image/json/id/createdAt 默认 false） */
  editable?: boolean
  /** 是否必填（表单校验「请填写」） */
  required?: boolean
  /** 表格列宽（不传按 kind 推算，见 fields.ts） */
  width?: number
  /** 默认隐藏列（超长/低频字段交列设置面板） */
  hidden?: boolean
  /** longtext 表单行数 */
  rows?: number
}

/** 一张表（模型）的完整描述：引擎只依赖这个对象渲染页面 */
export interface ModelDef {
  /** 模型唯一 key（路径 /models/:key 与后端 /api/:key 对齐） */
  key: string
  /** 页面标题（t() 后传入） */
  title: string
  /** 页面一句话说明 */
  desc: string
  /** 行主键字段（默认 'id'） */
  rowKey?: string
  /** 字段字典（顺序即表格列顺序） */
  fields: FieldDef[]
  /** 是否允许新增/编辑/删除/排序（logs 等只读表传 false） */
  editableModel?: boolean
  /** 是否开启表格行拖拽排序（纯本地重排当前页，不持久化；控制手柄列与 row-sortable） */
  sortable?: boolean
  /** 后端列表接口路径（默认 '/' + key） */
  listPath?: string
}

/** 行值类型：按字段 kind 推导（schema 单一来源，api 行类型自动生成，无需 8 份镜像） */
export type FieldValueOf<F extends FieldDef> = F['kind'] extends 'tag'
  ? string[]
  : F['kind'] extends 'boolean'
    ? boolean
    : F['kind'] extends 'json'
      ? unknown
      : F['kind'] extends 'number' | 'money' | 'percent'
        ? number
        : F['kind'] extends 'select' | 'status'
          ? string | number
          : string

/** 从模型字段字典推导行对象类型 */
export type RowFromFields<F extends readonly FieldDef[]> = {
  [P in F[number] as P['prop']]?: FieldValueOf<P>
} & { id: number }
