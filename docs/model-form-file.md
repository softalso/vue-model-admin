# 模型文件字段：FormUpload 组件化设计（上传 / 图片 / 文件展示）

## 背景

模型引擎（ModelCrudPage + ModelFormModal + useModelCrud + ModelCell）目前只能展示「纯 url 字符串」的媒体字段（`kind: 'image'` / `'avatar'`，值存 `/images/xxx.svg` 这类地址），**编辑弹框无法上传/更换文件**——`useModelCrud.isEditableOf` 硬编码把 `avatar/image/json` 挡在表单外，且 antd `Upload` 的受控形状（`fileList` + `onChange`）与引擎通道二写死的 `v-model:value` 对不上。

本文记录「文件上传全链路」的最终设计：**上传、图片、文件展示在模型内的统一入口 `kind: 'file'`，以及一个可独立复用的通用组件 FormUpload**。

## 设计总纲（一句话）

> **`kind: 'file'` 就是一个普通字段，它的值就是 url**（单个字符串，或按 `valueMode` 序列化的列表）。字段字典只声明「它的值是什么形状 + 传给上传控件的 props」，引擎不做任何文件感知；UploadFile⇄url 的双向转换、上传过程、校验，全部收敛在通用组件 **FormUpload** 内部。

三个必须写死的结论（避免后续绕回）：

1. **不需要虚拟字段**。集成前讨论过「组装一个本不存在的字段承载上传」，被组件化方案取代——编辑器读的字段、表格展示的字段、行里真实的 url 字段，三者合一，值就是 `row[prop]` 的 url。本方案不引入「不存在的中间字段」概念。
2. **不需要 `formComponent: 'upload'`**。`kind: 'file'` 的默认控件就是 FormUpload（ModelFormModal 按 kind 默认渲染分支加一条）。`formComponent` 是「给非 file 字段临时换件」的机制，`file` 字段用不到，不重复声明。
3. **`valueMode` 是 FormUpload 的 props**，走既有 `formOptions.props` 透传，不新增 `formOptions.valueMode`。props 即契约。

## 最终 API

### FieldKind 扩展

```ts
// src/models/types.ts
export type FieldKind =
  | 'text'
  | 'longtext'
  | 'number'
  | 'money'
  | 'percent'
  | 'select'
  | 'status'
  | 'tag'
  | 'boolean'
  | 'date'
  | 'datetime'
  | 'avatar'
  | 'image'
  | 'json'
  | 'file' // ← 新增：仅承担表单上传/编辑；表格展示不归它管（见「表格展示」）
```

### 字段字典用法（配置侧全部）

```ts
// 单文件（图片/PDF 等）：
textField('cover', '封面图', { kind: 'file', required: true })

// 多文件（附件集），限格式/上限走 props 透传：
textField('attachments', '附件', {
  kind: 'file',
  formOptions: {
    props: {
      valueMode: 'urls-array',
      accept: '.pdf,.docx',
      maxCount: 3,
    },
  },
})

// 固定前缀目录（存相对路径，渲染自动拼 baseURL）：
textField('logo', 'Logo', {
  kind: 'file',
  formOptions: {
    props: { valueMode: 'prefixed', baseURL: '/api/files/', maxCount: 1 },
  },
})

// 自定义上传（beforeUpload 拦截后自己走逻辑，见「自定义上传」）：
textField('chart', '图表', {
  kind: 'file',
  formOptions: {
    props: { valueMode: 'url', beforeUpload: myBizUpload },
  },
})
```

### FormUpload 通用组件（src/c/pro-controls/FormUpload.vue）

不感知 ModelDef，props 即契约，可独立用于任何页面/表单。

```ts
props:
  value: string | string[] | undefined   // 按 valueMode 决定；只读回显或受控值
  valueMode:
    | { type: 'url' }            // 单文件：'http://x/1.jpg'
    | { type: 'urls-csv' }       // 多文件：'http://x/1.jpg,http://x/2.jpg'
    | { type: 'urls-array' }     // 多文件：['http://x/1.jpg', 'http://x/2.jpg']
    | { type: 'files' }          // 多文件：[{ url, name, size, ext? }, ...]
    | { type: 'prefixed', baseURL: string }  // 相对路径存储 + base 拼接渲染
  action?: string                 // 默认上传接口（自定义上传时被 beforeUpload 旁路）
  method?: string                 // 默认 'POST'
  name?: string                   // 上传字段名，默认 'file'
  accept?: string                 // 'image/*' / '.pdf,.docx' / 缺省全部
  maxSizeMB?: number
  maxCount?: number               // 1 = 单文件（后者覆盖前者）；>1 = 多文件
  beforeUpload?: (file) => boolean | Promise<File>   // 拦截自动上传，自定义逻辑（同 a-upload）
  customRequest?: (options) => void                  // 完全接管上传（同 a-upload）
  listType?: 'text' | 'picture' | 'picture-card'
  disabled?: boolean              // 只读/详情态：展示文件列表，不发请求
  // ...其余 props 原样透传 a-upload（showUploadList / onPreview / onRemove 等）

emits:
  update:value   // 值已就绪（按 valueMode 序列化后的 url 形态）
  change         // UploadFile[] 原始变更（透传，供高级层使用）

expose:
  validate(): Promise<boolean>    // 状态级校验：存在 uploading/error 项 → false
  getFileList(): UploadFile[]     // 高级用：取原始文件列表
```

### 内部状态机（url ⇄ UploadFile 双向转换）

```
回显（读）: value → (resolveUploadValue: 按 valueMode 解析成 url[]) → 合成
            UploadFile[{ uid:'u-<hash(url)>', url, name, status:'done' }]
编辑（写）: fileList 受控变化 → 过滤 status==='done' 且带 url 的项 → 抽 {url,name}
            → (serializeToValue: 按 valueMode 序列化) → emit update:value
```

- 顺序敏感：UploadFile 数组顺序即多文件顺序（urls-csv/array/files 的顺序即展示顺序）。
- uid 基于 url 生成（`u-<hash(url)>`），避免同文件两次打开产生两个副本；`destroy-on-hidden` 每次开弹窗重建可接受。
- name/size 从 UploadFile 取；`prefixed` 模式下存储 `url` 存相对路径，展示/预览用 `baseURL + url`。

## 校验（值级 + 状态级两层）

**值级校验（url 有没有 / 格式）走 `formRules`，照旧，零改动**：

```ts
textField('cover', '封面图', {
  kind: 'file',
  required: true, // 必填：url 存在即通过（与普通字段一致）
  formRules: [{ pattern: /^\/api\//, message: '封面需来自上传接口' }], // 可选格式
})
```

**状态级校验（上传中 / 失败项不允许保存）走 FormUpload.validate()**：

必须新增——`fieldRules` 只能校验 `model[prop]` 这个值，而「正在上传、还没完成」是 FormUpload 内部的 fileList 状态，不在值里（极端误判：新增时已选文件但 url 未回写，required 会错拦；编辑时删旧图重传中 url 仍是旧值，required 会放行）。

接线：ModelFormModal `onOk`（`validateFields()` 之后）对 `kind:'file'` 的字段实例统一调 `validate()`，失败则提示「存在未完成的文件，请等待上传完成」。

```ts
// ModelFormModal.onOk 伪代码
async function onOk() {
  try {
    await formRef.value?.validateFields() // 值级：formRules
    for (const upload of uploadInstances()) await upload.validate() // 状态级
    emit('ok')
  } catch {
    /* 校验未通过：高亮错误，静默拦截 */
  }
}
```

## 表格展示——`kind:'file'` 不管表格，用现有能力

`kind:'file'` **只做表单上传/更换**，不做任何单元格渲染，`ModelCell.vue` 不改。

表格侧不需要为文件字段发明任何新东西：

- 想在表格显示文字（url/文件名）→ 值落下后由 `ModelCell` 兜底文本渲染自动显示，或字段声明成 `textField` 的展示逻辑
- 不想在表格显示 → `hidden: true`
- 图片要缩略图展示 → 那是 `kind:'image'` 的能力（`a-image`），与 `kind:'file'` 是两回事，不发生关联

一句话：**文件上传归 file，表格展示归现有 kind，二者不耦合。**

## mock 上传接口契约

```
POST /api/files                multipart/form-data (字段名 file)，真实字节流
  → mock 拆 boundary → md5+扩展名落盘 mock/data/uploads/<md5>.<ext>
  → 元数据入 files.json（JsonDb 机制）
  → 200 { code:0, data: { url: '/api/files/<md5>.<ext>', name, size, ext } }
     返回完整 url（前端直接存，不做 fileId 反查；后续对接真实后端再议）

GET  /api/files/:name          读取落盘字节流，Content-Type 按扩展名映射
  → 浏览器原生 viewer 直接消费（PDF/图片/音视频/文本）
```

- mock 侧复用 `readBody` 的 Buffer 收集（routes.ts），落盘复用 JsonDb 写队列。
- 上传产物目录 `mock/data/uploads/` **进 gitignore**（与既有「忽略 mock 运行时落盘数据」一致）。

## 落地改动清单（实现顺序）

| 文件                                           | 改动                                                        |
| ---------------------------------------------- | ----------------------------------------------------------- |
| `src/models/types.ts`                          | FieldKind 加 `'file'`                                       |
| `src/c/pro-controls/FormUpload.vue`            | 新增通用组件（状态机 + validate）                           |
| `src/c/pro-controls/uploadValue.ts`            | `resolveUploadValue` / `serializeToValue`（valueMode 矩阵） |
| `src/components/model-crud/ModelFormModal.vue` | `kind:'file'` 默认渲染分支；`onOk` 状态级校验接线           |
| `src/components/model-crud/useModelCrud.ts`    | `isEditableOf` 放行 `kind:'file'`（现在 174 行硬编码档住）  |
| `mock/routes.ts`                               | POST/GET `/api/files` 字节流落盘 + 回吐                     |
| `mock/db.ts`                                   | files.json 表（可选，或单文件目录 + 元数据 jsonDb）         |
| `.gitignore`                                   | mock/data/uploads/                                          |

## 未决 / 后续

- **运行中预览能力分层**：本期只做 image/pdf/audio/video/text 原生预览 + docx/xlsx/pptx 下载兜底；`docx-preview` / SheetJS 前端解析、或 kkFileView/OnlyOffice 自建渲染服务，属独立迭代。
- **孤儿文件清理**：新建未保存产生的 mock 落盘文件不清理（mock 阶段接受）；删业务行时是否回删文件，后续对真实后端再定。
- **裁剪/压缩/大图预览**（antd Upload 需额外组件），本期不做。
- **`formOnly` 概念被搁置**：组件化方案下「编辑=展示=行内 url 字段」齐一，不含「仅表单、不进列」的虚拟字段；若后续出现真实的多存储字段聚合诉求（url+name+size 分裂存储），再引入该概念，本期不预支。
