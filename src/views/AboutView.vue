<script setup lang="ts">
interface Command {
  cmd: string
  desc: string
  icon: string
}

const commands: Command[] = [
  { cmd: 'npm run dev', desc: '启动开发服务器', icon: 'mdi-play' },
  { cmd: 'npm run build', desc: '类型检查 + 生产构建', icon: 'mdi-hammer-wrench' },
  { cmd: 'npm run lint / lint:fix', desc: 'ESLint 检查 / 自动修复', icon: 'mdi-lint' },
  {
    cmd: 'npm run format / format:check',
    desc: 'Prettier 格式化 / 校验',
    icon: 'mdi-format-paint',
  },
  { cmd: 'npm run type-check', desc: '仅做 vue-tsc 类型检查', icon: 'mdi-code-tags-check' },
]
</script>

<template>
  <section class="max-w-3xl">
    <h2 class="mb-2 text-2xl font-bold text-blue-600 dark:text-blue-300">关于此工程</h2>
    <p class="mb-6 text-stone-600 dark:text-stone-300">
      配置好的 Vue 3 + TypeScript 起步工程：路由、Lint、格式化、PostCSS、 Vuetify、Tailwind 与 Git
      提交规范一应俱全。
    </p>

    <v-alert type="info" variant="tonal" icon="mdi-information-outline" class="mb-6">
      本页同时使用了 Vuetify（表格 / 提示条）与 Tailwind（间距 / 文字工具类），用于演示二者协同。
    </v-alert>

    <h3 class="mb-3 text-lg font-semibold">常用命令</h3>
    <v-table density="comfortable" class="mb-8 rounded-lg">
      <template #default>
        <thead>
          <tr>
            <th>命令</th>
            <th>说明</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in commands" :key="c.cmd">
            <td>
              <v-icon :icon="c.icon" size="small" color="primary" class="mr-2" />
              <code>{{ c.cmd }}</code>
            </td>
            <td>{{ c.desc }}</td>
          </tr>
        </tbody>
      </template>
    </v-table>

    <h3 class="mb-3 text-lg font-semibold">提交规范</h3>
    <v-alert type="success" variant="outlined" icon="mdi-source-commit">
      采用 Conventional Commits：<code>type(scope): subject</code>。 commit-msg 由 commitlint
      校验，pre-commit 由 lint-staged 执行 ESLint 与 Prettier。
    </v-alert>
  </section>
</template>
