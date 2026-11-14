<template>
  <ModelCrudPage :model="invoicesModel" :api="invoicesApi" />
</template>

<script setup lang="ts">
import ModelCrudPage from '@/components/model-crud/ModelCrudPage.vue'
import { invoicesApi, invoicesModel } from '@/models/invoices'
</script>
