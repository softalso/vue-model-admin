<script setup lang="ts">
import { RouterView } from 'vue-router'

const navLinks = [
  { to: '/', label: '首页' },
  { to: '/about', label: '关于' },
] as const
</script>

<template>
  <v-app>
    <v-toolbar color="primary" density="comfortable">
      <v-toolbar-title>vue3-ts-starter</v-toolbar-title>
      <template #append>
        <v-btn
          v-for="link in navLinks"
          :key="link.to"
          :to="link.to"
          variant="text"
          class="text-none"
        >
          {{ link.label }}
        </v-btn>
      </template>
    </v-toolbar>

    <v-main>
      <v-container class="py-8">
        <RouterView />
      </v-container>
    </v-main>
  </v-app>
</template>
