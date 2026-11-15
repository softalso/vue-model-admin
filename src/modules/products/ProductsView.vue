<template>
  <!-- 演示：ModelCrudPage 薄壳默认拼装 + 页面按需覆盖（不影响其余模型页） -->
  <ModelCrudPage :model="productsModel" :api="productsApi">
    <!-- 1) 工具栏：新增按钮从 scope 取 create 句柄 + can-create 权限开关，同时追加业务动作「导出」。
         若不需要自定义，可不写 #toolbar 让默认「新增」按钮自动出现 -->
    <template #toolbar="{ create, canCreate }">
      <a-button v-if="canCreate" type="primary" size="small" @click="create()">
        {{ t('modelCrud.add') }}
      </a-button>
      <a-button size="small" @click="onExport">
        {{ t('modelCrud.export') }}
      </a-button>
    </template>

    <!-- 2) 单列定向覆盖：SKU 列用等宽字体 + 眼睛图标，不触碰 dragsort/action/其他列渲染 -->
    <template #cell-sku="{ record }">
      <span class="font-mono text-ant-text" :title="String(record.sku)">
        <EyeOutlined /> {{ record.sku }}
      </span>
    </template>

    <!-- 3) 表单字段级覆盖：description 下方追加说明文字（该字段控件仍走默认 textarea） -->
    <template #field-description="{ field, model }">
      <a-textarea
        v-model:value="model[field.prop] as string | undefined"
        :rows="4"
        :placeholder="field.label"
      />
      <div class="mt-1 text-xs text-ant-text-secondary">
        {{ t('modelCrud.descriptionHint') }}
      </div>
    </template>
  </ModelCrudPage>
</template>

<script setup lang="ts">
import { EyeOutlined } from '@antdv-next/icons'
import { useApp } from '@/composables/app'
import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import { productsApi, productsModel } from './model'

const { t } = useI18n()
const { message } = useApp()

function onExport() {
  message.info(t('modelCrud.exportPlaceholder'))
}
</script>
