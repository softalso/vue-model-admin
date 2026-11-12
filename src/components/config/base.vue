<template>
  <a-config-provider :locale="antdLocale" :theme="theme">
    <a-app>
      <ConfigRegister>
        <slot />
      </ConfigRegister>
    </a-app>
  </a-config-provider>
</template>

<script setup lang="ts">
import type { Locale } from 'antdv-next/locale/index'

import dayjs from 'dayjs'
import 'dayjs/locale/zh'
import 'dayjs/locale/en'
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import ConfigRegister from './register.vue'
import { useTheme } from './theme'

defineOptions({
  name: 'BaseConfig',
})

const { theme } = useTheme()
const { locale, messages } = useI18n()

// 每个语言包内都挂了一个 antd 组件语言包（locales/<locale>.ts 的 antd 字段）
const antdLocale = computed(() => {
  return (messages.value?.[locale.value]?.antd || undefined) as Locale | undefined
})

// 同步 dayjs 的 中/英文 语言包
watch(
  locale,
  () => {
    if (locale.value === 'zh-CN') {
      dayjs.locale('zh')
    } else {
      dayjs.locale('en')
    }
  },
  {
    immediate: true,
  },
)
</script>
