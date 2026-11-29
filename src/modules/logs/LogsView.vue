<template>
  <ModelCrudPage :model="logsModel" :api="logsApi" />
</template>

<script setup lang="ts">
import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import { logsApi, logsModel } from './model'
</script>
