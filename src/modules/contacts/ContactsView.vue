<template>
  <ModelCrudPage :model="contactsModel" :api="contactsApi" />
</template>

<script setup lang="ts">
import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import { contactsApi, contactsModel } from './model'
</script>
