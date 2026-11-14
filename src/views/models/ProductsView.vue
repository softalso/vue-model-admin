<template>
  <ModelCrudPage :model="productsModel" :api="productsApi" />
</template>

<script setup lang="ts">
import ModelCrudPage from '@/components/model-crud/ModelCrudPage.vue'
import { productsApi, productsModel } from '@/models/products'
</script>
