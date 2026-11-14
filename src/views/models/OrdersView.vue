<template>
  <ModelCrudPage :model="ordersModel" :api="ordersApi" />
</template>

<script setup lang="ts">
import ModelCrudPage from '@/components/model-crud/ModelCrudPage.vue'
import { ordersApi, ordersModel } from '@/models/orders'
</script>
