/**
 * model-crud 组件树内的 provide/inject 契约。
 *
 * 布局树（FormLayoutRenderer）会打破组件边界——字段叶子不再直属于
 * ModelFormModal。跨层共享的上下文（上传校验上报）统一走这里，避免
 * 通过模板 ref 逐层转发。
 */
import type { InjectionKey } from 'vue'

/** 上传字段校验上报：字段组件把「校验函数」注册到表单层，onOk 时统一调用 */
export interface FormUploadRegistrar {
  /** 注册一个上传字段的校验函数（返回 false = 存在未完成/失败项） */
  register(prop: string, validate: () => Promise<boolean>): void
  /** 卸载时注销（销毁弹窗清场，防残留调用） */
  unregister(prop: string): void
}

export const FormUploadKey: InjectionKey<FormUploadRegistrar> = Symbol('model-crud:form-upload')
