<template>
  <ModelCrudPage :model="contactsModel" :api="contactsApi" />
</template>

<script setup lang="ts">
import ModelCrudPage from '@/components/model-crud/ModelCrudPage.vue'
import { contactsApi, contactsModel } from '@/models/contacts'
</script>
