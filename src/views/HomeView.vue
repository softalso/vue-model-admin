<script setup lang="ts">
const accent = 'rgb(var(--v-theme-primary))'
const subtle = 'rgb(var(--v-theme-on-background) / 0.7)'

interface Tool {
  name: string
  purpose: string
  config: string
  icon: string
}

const stack: Tool[] = [
  {
    name: 'Vue 3',
    purpose: 'UI 框架（Composition API）',
    config: 'package.json',
    icon: 'mdi-vuejs',
  },
  {
    name: 'Vite',
    purpose: '构建与开发服务器',
    config: 'vite.config.ts',
    icon: 'mdi-lightning-bolt',
  },
  { name: 'Vue Router', purpose: '路由', config: 'src/router/index.ts', icon: 'mdi-route' },
  {
    name: 'TypeScript',
    purpose: '类型检查（严格）',
    config: 'tsconfig*.json',
    icon: 'mdi-language-typescript',
  },
  { name: 'ESLint', purpose: '代码约定与可维护性', config: 'eslint.config.js', icon: 'mdi-lint' },
  { name: 'Prettier', purpose: '统一格式化', config: '.prettierrc.json', icon: 'mdi-format-paint' },
  { name: 'Tailwind CSS', purpose: '原子化样式', config: 'src/style.css', icon: 'mdi-tailwind' },
  {
    name: 'Vuetify',
    purpose: 'Material 组件库',
    config: 'src/plugins/vuetify.ts',
    icon: 'mdi-vuetify',
  },
  {
    name: 'PostCSS',
    purpose: '样式后处理（autoprefixer）',
    config: 'postcss.config.js',
    icon: 'mdi-css',
  },
  {
    name: 'EditorConfig',
    purpose: '跨编辑器缩进/换行统一',
    config: '.editorconfig',
    icon: 'mdi-cog-outline',
  },
  {
    name: 'Husky + Commitlint',
    purpose: 'Git 提交规范与提交前检查',
    config: '.husky/*, commitlint.config.js',
    icon: 'mdi-source-commit',
  },
]

const languageOptions = [
  { title: 'Tailwind CSS', value: 'tailwind' },
  { title: 'Vuetify', value: 'vuetify' },
] as const
const preferredLanguage = 'tailwind'
</script>

<template>
  <section>
    <div class="mb-8 flex items-center justify-between">
      <div>
        <h1 class="text-3xl font-bold tracking-tight" :style="{ color: accent }">
          Vue 3 + TypeScript Starter
        </h1>
        <p class="mt-2" :style="{ color: subtle }">
          脚手架已预置完整工程化工具链，Vuetify 与 Tailwind CSS 已就绪。
        </p>
      </div>
      <v-btn color="primary" prepend-icon="mdi-rocket-launch" class="text-none"> 开始开发 </v-btn>
    </div>

    <v-row>
      <v-col v-for="item in stack" :key="item.name" cols="12" sm="6" md="4">
        <v-card :title="item.name" :subtitle="item.purpose" variant="outlined" class="rounded-lg">
          <template #prepend>
            <v-icon :icon="item.icon" color="primary" />
          </template>
          <template #append>
            <v-chip size="small" variant="tonal" label>
              {{ preferredLanguage === 'tailwind' ? 'tailwind 排版' : item.config }}
            </v-chip>
          </template>
        </v-card>
      </v-col>
    </v-row>

    <div class="mt-6 flex flex-wrap gap-3">
      <v-chip
        v-for="opt in languageOptions"
        :key="opt.value"
        :color="preferredLanguage === opt.value ? 'primary' : undefined"
        :variant="preferredLanguage === opt.value ? 'flat' : 'tonal'"
        closable
        class="font-medium"
      >
        <v-icon start>
          {{ opt.value === 'tailwind' ? 'mdi-tailwind' : 'mdi-vuetify' }}
        </v-icon>
        {{ opt.title }}
      </v-chip>
    </div>
  </section>
</template>
