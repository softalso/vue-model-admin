<template>
  <ModelCrudPage :model="articlesModel" :api="articlesApi" />
</template>

<script setup lang="ts">
import ModelCrudPage from '@/components/model-crud/ModelCrudPage.vue'
import { articlesApi, articlesModel } from '@/models/articles'
</script>
