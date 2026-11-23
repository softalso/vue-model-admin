<template>
  <a-modal
    :open="open"
    :title="t('modelCrud.detail')"
    width="720"
    :footer="null"
    :destroy-on-hidden="true"
    centered
    @cancel="emit('update:open', false)"
  >
    <!-- 详情：值渲染走 ModelCellValue（detail 舒展态），不做只读输入框表单 -->
    <!-- 排版：固定单列纵排（一行一个字段，label 左 + 值右），跟表单弹窗的阅读节奏一致 -->
    <a-descriptions
      v-if="visibleFields.length"
      bordered
      :column="1"
      :label-style="{ width: 120 }"
      content-style="background: transparent"
    >
      <a-descriptions-item v-for="field in visibleFields" :key="field.prop" :label="field.label">
        <div class="min-h-6 leading-relaxed">
          <slot :name="`detail-cell-${field.prop}`" :field="field" :record="record">
            <ModelCellValue :field="field" :value="record[field.prop]" variant="detail" />
          </slot>
        </div>
      </a-descriptions-item>
    </a-descriptions>
    <a-empty v-else :description="t('modelCrud.noDetailFields')" class="py-8" />
  </a-modal>
</template>

<script setup lang="ts">
/**
 * ModelDetailModal：行详情查看弹窗。
 *
 * 定位：
 * - 不是只读输入框表单——用 a-descriptions 栅格 + ModelCellValue（detail 舒展态）
 *   展示字段值，满足"可复制、可扫视、浏览友好"（区别于灰色 disabled 表单）。
 * - 字段来源 = model.fields 全量（含 hidden 列），过滤 detailable === false；
 *   detailOptions.hideEmpty 为 true 时空值字段整行收起。
 * - 页面可逐字段覆盖：给 #detail-cell-{prop} slot 传组件即可替换该字段的详情渲染。
 */
import ModelCellValue from '@/c/model-crud/cell/ModelCellValue.vue'
import type { FieldDef } from '@/models/types'

defineOptions({ name: 'ModelDetailModal' })

const props = defineProps<{
  open: boolean
  /** 行数据（列表行对象，详情字段从这里取值） */
  record: Record<string, unknown>
  /** 待展示字段（已过滤 detailable；详情默认全量含 hidden） */
  fields: FieldDef[]
  /** 空值是否整行收起（缺省 false：显示占位 → 对齐 antd Descriptions） */
  hideEmpty?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const { t } = useI18n()

/** 详情字段：detailable:false → 摘掉；hideEmpty → 空值收起（其余保留） */
const visibleFields = computed(() =>
  props.fields.filter((f) => {
    if (f.detailable === false) return false
    if (props.hideEmpty) {
      const v = props.record[f.prop]
      const isEmpty = v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)
      if (isEmpty) return false
    }
    return true
  }),
)
</script>
