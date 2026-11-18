# 模型表单联动：effect 钩子（显隐 / 禁用 / 级联数据源）

## 背景

模型引擎（ModelCrudPage + ModelFormModal + useModelCrud）目前把「新增 / 编辑 / 查看」收敛在同一个字段字典（FieldDef）上：`kind` 决定默认控件、`formOptions` 做局部覆盖。现有 `formOptions` 能表达的能力有限：

- `request`：纯数据源（`() => Promise<options>`），只解决「选项从哪来」，且缓存键固定（`#form:${prop}`），**无法表达"上一个字段变化后重新拉取"**。
- 无显隐、禁用、必填、自动赋值这些**联动行为**。

而真实表单最常见的诉求恰是这些联动：选省 → 重拉城市、选了某状态 → 某字段必填等等。本文记录这套联动能力的**最终设计**与**落地方式**。

## 设计总纲（一句话）

> **联动 = 开发者自己写的一段 `effect` 函数。** 引擎只提供三样东西给它：读写的 `form`（响应式）、`editing` 标记、改字段渲染状态的 `setState`。不预支任何需求枚举。

核心取舍：**不做 reactions 矩阵**（那是在预支未来所有需求，而需求枚举不完，枚举的终点永远是"留给用户自己写"，那不如直接从这一步开始）。

## 最终 API（types.ts 上）

```ts
/** 字段渲染状态：控制 v-if、以及透传给控件的全部 props */
interface FieldRenderState {
  /** v-if：是否渲染这个 form-item（模板级，非组件 props） */
  visible: boolean
  /** 其余一切组件 props 透传：disabled / options / placeholder / maxlength... 随 antd 原生属性走 */
  props?: Record<string, unknown>
}

/** effect 上下文 */
interface FieldEffectCtx {
  /** 当前表单响应式对象：读它 → Vue 自动建立依赖；写它 → 联动赋值 / 清空 */
  form: Record<string, unknown>
  /** 是否编辑态 */
  editing: boolean
  /** 写目标字段的渲染状态（改谁传谁的 prop） */
  setState: (prop: string, state: Partial<FieldRenderState> | undefined) => void
}

// FieldDef 上的形态
formOptions?: {
  /** 纯数据源：零参、可被搜索/表单/表格共享。不感知 form（保持现状，详见下文"request 与 effect 的分工"） */
  request?: () => Promise<SearchOption[]>
  /** 联动钩子：逐字段精确依赖追踪，依赖字段值变化自动重跑；打开弹窗先跑一次 */
  effect?: (ctx: FieldEffectCtx) => void
}
```

### 为什么 setState 只有两个键

- `disabled`、`options`、`placeholder` 这些**都是组件 props**，直接塞进 `props` 透传即可，模板一个 `v-bind` 打通，**不单列**。
- `visible` 控制的是 `v-if` 是否渲染整个 `a-form-item`——它不是任何 antd 组件的属性，是模板结构，必须单列。
- 所以只有"只多不少"的两个键：`props` 装一切组件属性，`visible` 装模板结构。

> **为什么没有"控件切换"**：同一字段在"展示 / 编辑"两态切换，绝大多数场景是「详情 ≠ 编辑」两套独立渲染路径（详情复用 `ModelCell` 值渲染，见"未决 / 后续"），或字段置灰/禁用/锁定（`props` 即可覆盖）；真正要整形态互换（文本 ↔ 输入框）的场景稀少，真遇到时用既有 `#field-{prop}` slot 全量接管即可，无需在引擎里为一个罕见需求保留概念。

## 接线方式（ModelFormModal 内）

**逐字段 `watchEffect`，靠 Vue 自动依赖追踪，不用 `depends` 声明、不用 deep watch 全表。**

```ts
// 打开弹窗 / fields 变化时，为每个有 effect 的字段注册一次
// watchEffect 默认立即跑一次 —— 恰好满足"打开弹窗就按初始 form 值算一次显隐/选项"，编辑态天然正确
for (const field of props.fields) {
  if (field.formOptions?.effect) {
    const ctx: FieldEffectCtx = {
      form: props.model,
      editing: Boolean(props.editing),
      setState: (prop, s) => patchFieldState(prop, s),
    }
    watchEffect(() => field.formOptions!.effect!(ctx), { flush: 'post' })
  }
}
```

模板侧只认一个渲染状态源：

```html
<!-- 显隐走 state.visible；控件仍按 kind 默认分支渲染，动态 props 走 state[prop].props -->
<a-form-item v-for="field in fields" v-if="state[prop].visible">
  <component
    :is="defaultControlFor(field)"
    v-bind="state[prop].props"
    v-model:value="model[field.prop]"
  />
</a-form-item>
```

### 触发粒度的关键结论

- **用自动追踪**（读谁追谁）：effect 里读了 `form.province`，只有 `province` 变化才重跑；读别的字段变化不会触发。字段很多的表也不会"多跑几次"，零配置。
- **不需要 `depends` 声明**。`depends` 只能作为"手工白名单"来限定触发范围——但在精确依赖追踪下这正确性已经天然达成，加 `depends` 反而带来声明负担和"漏声明 = bug"。
- 在 `watchEffect` 里**不要做异步副作用后写 form 以外的东西造成循环**——纯净的 `setState` 改渲染状态不会往复；改写 `form` 值时注意别让 effect 反过来读同一个依赖造成死循环（与普通 reactivity 规则一致）。

## 示例

### 1) 显隐 + 清脏值

```ts
textField('onSale', '是否上架', { kind: 'boolean' }),
textField('shelfTime', '上架时间', {
  kind: 'datetime',
  formOptions: {
    effect: ({ form, setState }) => {
      if (form.onSale === true) {
        setState('shelfTime', { visible: true })
      } else {
        setState('shelfTime', { visible: false })
        form.shelfTime = undefined   // 顺手清掉脏值
      }
    },
  },
}),
```

### 2) 级联数据源（选省 → 重拉城市）

```ts
textField('province', '省份', {
  kind: 'select',
  formOptions: { request: () => fetchProvinces() },
}),

textField('city', '城市', {
  kind: 'select',
  formOptions: {
    effect: async ({ form, setState }) => {
      if (!form.province) {
        setState('city', { props: { options: [], placeholder: '请先选择省份', disabled: true } })
        form.city = undefined
        return
      }
      setState('city', {
        props: { options: await fetchCities(form.province), disabled: false },
      })
    },
  },
}),
```

### 3) 值联动 + 禁用 + 必填（组合）

```ts
textField('country', '国家', { kind: 'select', options: [...] }),
textField('countryCode', '国家码', {
  kind: 'text',
  formOptions: {
    effect: ({ form, setState }) => {
      const isCustom = form.country === '__other__'
      setState('countryCode', {
        props: {
          placeholder: isCustom ? '请输入国家码' : '自动生成',
          disabled: !isCustom,
        },
      })
      if (!isCustom && form.country) form.countryCode = codeOf(form.country)
    },
  },
}),
```

## request 与 effect 的分工（承接现状，不破坏）

| 关注点                                  | 归属      | 说明                                                                                                                           |
| --------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 选项从哪来（静态 / 与 form 无关的远程） | `request` | 保持零参纯数据源，缓存键固定 `#form:${prop}`，可被搜索/表单/表格复用                                                           |
| 联动行为（依赖他字段）                  | `effect`  | 直接在函数里 `fetch` + 写 `setState` 的 `props.options`，**绕开 request 固定缓存键**（联动场景每次依赖变化重拉一次，简单直观） |

注意：级联场景**不要**用 `request` 快捷键——它的缓存键不含参数，上级变化后不会重新拉取。级联一律走 effect 内 fetch。`request` 只适用于无依赖的静态/远程选项，作为省事的快捷通道。

## 落地改动清单（待实现）

| 文件                                           | 改动                                                                                                             |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `src/models/types.ts`                          | 新增 `FieldRenderState` / `FieldEffectCtx`；`formOptions` 增补 `effect`                                          |
| `src/components/model-crud/ModelFormModal.vue` | 逐字段注册 `watchEffect`；模板按 kind 默认控件渲染 + `v-if="state[prop].visible"` + `v-bind="state[prop].props"` |
| `src/components/model-crud/useModelCrud.ts`    | 打开弹窗时初始化字段渲染状态（`visible: true`）                                                                  |
| `src/modules/products/model.ts` 等             | 挑字段做实示例（分类 → 品牌联动、编辑回显）                                                                      |

## 未决 / 后续

- **表单布局能力**（分栏 / 分组 / 折叠）不在本设计内，`FieldDef` 后续需预留分组元数据。
- **详情（view）只读形态**：确认不采用"全 disabled 灰色输入框"，复用值渲染（见 `ModelCell`）做只读展示，属独立迭代。
- **文件 / 图片上传**：字段值存 URL，弹框内 UploadFile 只是受控中间态（提交前抽 url 落库），属独立迭代。
- `setState` 需支持 `undefined` 重置（回到字段默认态），已列入 types 注释。
