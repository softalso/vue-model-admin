/**
 * antdv 控件统一解析表：字符串 → 组件对象 的唯一事实来源。
 *
 * 为什么需要这张表：antdv 走 unplugin-vue-components 按需编译模板标签，
 * 组件未全局注册。<component :is="'a-radio-group'"> 这类运行时字符串
 * resolveDynamicComponent 找不到，必须先经本表解析成组件对象。
 *
 * 两处消费：
 * - ProSearch 的 resolveControl：按 SearchField.type 查抽象 key（input/select/...）
 * - ModelFormModal 的 formOptions.formComponent：按组件名查（'radio-group'/'switch'/...）
 *
 * 规则：key 不含 a- 前缀（antdv 内部名），编译器按需引入，新增控件在此单点扩容。
 */
import type { Component } from 'vue'
import {
  Cascader,
  CheckboxGroup,
  DatePicker,
  Input,
  InputNumber,
  RadioGroup,
  Rate,
  Select,
  Slider,
  Switch,
  TimePicker,
  TimeRangePicker,
  TreeSelect,
} from 'antdv-next'

/** 搜索区控件：key 用 SearchField.type 抽象语义（与 ProSearch 历史 key 一致） */
export const searchControlMap: Record<string, Component> = {
  input: Input,
  select: Select,
  'date-range': DatePicker.RangePicker,
  cascader: Cascader,
  'tree-select': TreeSelect,
  time: TimePicker,
  'time-range': TimeRangePicker,
}

/** 表单控件：key 用 antdv 组件短名（无 a- 前缀），供 ModelFormModal 的 formOptions.formComponent 字符串命中 */
export const formControlMap: Record<string, Component> = {
  checkbox: CheckboxGroup,
  'input-number': InputNumber,
  'radio-group': RadioGroup,
  rate: Rate,
  select: Select,
  slider: Slider,
  switch: Switch,
}

/** 双表合一查询：formComponent 想用真实组件名（如 'DatePicker'）也在表内可用 */
export const controlMap: Record<string, Component> = {
  ...searchControlMap,
  ...formControlMap,
}

/** 解析搜索控件：永不 undefined，未知 type 兜底 input */
export function resolveControl(type: string | undefined): Component {
  return controlMap[type ?? 'input'] ?? Input
}

/**
 * 解析 formComponent：
 * - 传组件对象 → 原样返回
 * - 传字符串 → 查 controlMap，未知字符串兜底 Input（避免 :is=undefined 空渲染）
 */
export function resolveFormComponent(spec: unknown): Component {
  if (typeof spec !== 'string') return (spec as Component) ?? Input
  return controlMap[spec] ?? Input
}
