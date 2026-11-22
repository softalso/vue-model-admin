<template>
  <ModelCellValue :field="field" :value="row[field.prop]" variant="cell" />
</template>

<script setup lang="ts">
/**
 * ModelCell：表格单元格渲染（薄壳）。
 *
 * 值渲染规则全部收敛在 ModelCellValue（按 kind → 压缩态 cell），本组件只负责
 * 从行对象取值并投喂。详情（view）复用同一渲染核的 detail 态，见 ModelDetailModal。
 */
import ModelCellValue from '@/c/model-crud/ModelCellValue.vue'
import type { FieldDef } from '@/models/types'

defineOptions({ name: 'ModelCell' })

defineProps<{
  row: Record<string, unknown>
  field: FieldDef
}>()
</script>
