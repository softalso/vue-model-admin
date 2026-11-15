<template>
  <ModelCrudPage :model="articlesModel" :api="articlesApi" />
</template>

<script setup lang="ts">
import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import { articlesApi, articlesModel } from './model'
</script>
