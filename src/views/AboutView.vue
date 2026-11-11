<script setup lang="ts">
import type { TableColumnsType } from 'antdv-next'

interface Command {
  cmd: string
  desc: string
}

const columns: TableColumnsType<Command> = [
  { title: '命令', dataIndex: 'cmd', key: 'cmd' },
  { title: '说明', dataIndex: 'desc', key: 'desc' },
]

const commands: Command[] = [
  { cmd: 'npm run dev', desc: '启动开发服务器' },
  { cmd: 'npm run build', desc: '类型检查 + 生产构建' },
  { cmd: 'npm run lint / lint:fix', desc: 'ESLint 检查 / 自动修复' },
  { cmd: 'npm run format / format:check', desc: 'Prettier 格式化 / 校验' },
  { cmd: 'npm run type-check', desc: '仅做 vue-tsc 类型检查' },
]
</script>

<template>
  <section class="max-w-3xl">
    <h2 class="mb-2 text-2xl font-bold text-ant-primary">关于此工程</h2>
    <p class="mb-6 text-ant-text-secondary">
      配置好的 Vue 3 + TypeScript 起步工程：路由、Lint、格式化、PostCSS、 antdv-next、Tailwind 与
      Git 提交规范一应俱全。
    </p>

    <a-alert type="info" show-icon class="mb-6">
      本页同时使用了 antdv-next（表格 / 提示条）与 Tailwind（间距 / 文字工具类），用于演示二者协同。
    </a-alert>

    <h3 class="mb-3 text-lg font-semibold">常用命令</h3>
    <a-table
      :columns="columns"
      :data-source="commands"
      :pagination="false"
      size="middle"
      class="mb-8 rounded-lg"
    />

    <h3 class="mb-3 text-lg font-semibold">提交规范</h3>
    <a-alert type="success" show-icon class="mb-2">
      采用 Conventional Commits：<code>type(scope): subject</code>。commit-msg 由 commitlint
      校验，pre-commit 由 lint-staged 执行 ESLint 与 Prettier。
    </a-alert>
  </section>
</template>
