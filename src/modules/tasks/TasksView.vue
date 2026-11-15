<template>
  <ModelCrudPage :model="tasksModel" :api="tasksApi" />
</template>

<script setup lang="ts">
import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import { tasksApi, tasksModel } from './model'
</script>
