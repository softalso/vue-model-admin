<template>
  <ModelCrudPage :model="usersModel" :api="usersApi" />
</template>

<script setup lang="ts">
// useI18n 等由 unplugin-auto-import 自动导入
import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import { usersApi, usersModel } from './model'
</script>
