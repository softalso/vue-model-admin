<template>
  <ModelCrudPage :model="ordersModel" :api="ordersApi" />
</template>

<script setup lang="ts">
import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import { ordersApi, ordersModel } from './model'
</script>
