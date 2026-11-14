<template>
  <ModelCrudPage :model="tasksModel" :api="tasksApi" />
</template>

<script setup lang="ts">
import ModelCrudPage from '@/components/model-crud/ModelCrudPage.vue'
import { tasksApi, tasksModel } from '@/models/tasks'
</script>
