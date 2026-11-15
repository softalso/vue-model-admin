<template>
  <ModelCrudPage :model="invoicesModel" :api="invoicesApi" />
</template>

<script setup lang="ts">
import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import { invoicesApi, invoicesModel } from './model'
</script>
