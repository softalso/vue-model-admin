<template>
  <ModelCrudPage :model="logsModel" :api="logsApi" />
</template>

<script setup lang="ts">
import ModelCrudPage from '@/components/model-crud/ModelCrudPage.vue'
import { logsApi, logsModel } from '@/models/logs'
</script>
