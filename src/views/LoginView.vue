<template>
  <div
    class="login-page min-h-screen overflow-x-hidden bg-slate-50 text-(--text)"
    :data-theme="isDark ? 'dark' : 'light'"
  >
    <div class="grid min-h-screen grid-cols-2 max-lg:grid-cols-1">
      <aside
        class="brand relative flex min-w-0 flex-col justify-between overflow-hidden px-14 py-11 text-(--brand-text) transition-colors duration-300 max-lg:min-h-72 max-lg:px-8 max-lg:py-8 max-sm:min-h-52 max-sm:p-6"
      >
        <div class="relative z-10">
          <div class="inline-flex items-center gap-3">
            <div
              class="grid size-10 place-items-center rounded-xl border border-(--brand-logo-border) bg-(--brand-logo-bg) text-sm tracking-wide text-(--brand-text) shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-colors duration-300 font-extrabold"
            >
              VM
            </div>
            <div>
              <div
                class="text-lg tracking-wide text-(--brand-text) transition-colors duration-300 font-semibold"
              >
                {{ t('app.name') }}
              </div>
              <div
                class="mt-0.5 text-xs uppercase tracking-widest text-(--brand-soft) transition-colors duration-300"
              >
                {{ t('auth.consoleLabel') }}
              </div>
            </div>
          </div>
        </div>

        <div class="relative z-10 max-w-xl py-10 max-lg:pb-2 max-lg:pt-7">
          <div
            class="mb-5 inline-flex items-center gap-2 rounded-full border border-(--brand-chip-border) bg-(--brand-chip-bg) px-3 py-2 text-xs tracking-wider text-(--brand-muted) transition-colors duration-300 max-sm:mb-3.5"
          >
            <span
              class="h-1.5 w-1.5 rounded-full bg-green-400 shadow-[0_0_0_4px_rgba(74,222,128,0.16)]"
            ></span>
            {{ t('auth.brandEyebrow') }}
          </div>
          <h1
            class="m-0 max-w-xl text-5xl leading-[1.12] tracking-tight font-bold max-lg:text-4xl max-sm:text-3xl"
          >
            {{ t('auth.brandTitle') }}<br />
            <span class="text-(--brand-accent) transition-colors duration-300">
              {{ t('auth.brandTitleAccent') }}
            </span>
          </h1>
          <p
            class="mt-5 max-w-lg text-base leading-[1.8] text-(--brand-muted) transition-colors duration-300 max-lg:hidden"
          >
            {{ t('auth.brandDesc') }}
          </p>
          <ul class="mt-8 grid list-none gap-3.5 p-0 max-lg:hidden">
            <li
              class="flex items-start gap-3 text-sm leading-normal text-(--brand-text-secondary) transition-colors duration-300"
            >
              <span
                class="mt-px grid size-5 shrink-0 place-items-center rounded-full border border-(--brand-check-border) bg-(--brand-check-bg) text-(--brand-check-color) transition-colors duration-300"
              >
                <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M3 8.5 6.2 11.5 13 4.5"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </span>
              {{ t('auth.featureSchema') }}
            </li>
            <li
              class="flex items-start gap-3 text-sm leading-normal text-(--brand-text-secondary) transition-colors duration-300"
            >
              <span
                class="mt-px grid size-5 shrink-0 place-items-center rounded-full border border-(--brand-check-border) bg-(--brand-check-bg) text-(--brand-check-color) transition-colors duration-300"
              >
                <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M3 8.5 6.2 11.5 13 4.5"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </span>
              {{ t('auth.featureApi') }}
            </li>
            <li
              class="flex items-start gap-3 text-sm leading-normal text-(--brand-text-secondary) transition-colors duration-300"
            >
              <span
                class="mt-px grid size-5 shrink-0 place-items-center rounded-full border border-(--brand-check-border) bg-(--brand-check-bg) text-(--brand-check-color) transition-colors duration-300"
              >
                <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M3 8.5 6.2 11.5 13 4.5"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </span>
              {{ t('auth.featureTests') }}
            </li>
          </ul>
        </div>

        <div
          class="relative z-10 flex items-center gap-2.5 text-xs text-(--brand-soft) transition-colors duration-300"
        >
          <span>{{ t('auth.footerStack') }}</span>
          <div class="ml-auto flex gap-6 max-lg:hidden">
            <div>
              <strong
                class="block text-lg text-(--brand-text) transition-colors duration-300 font-semibold"
              >
                8
              </strong>
              <span class="text-xs tracking-wider">{{ t('auth.statTables') }}</span>
            </div>
            <div>
              <strong
                class="block text-lg text-(--brand-text) transition-colors duration-300 font-semibold"
              >
                60
              </strong>
              <span class="text-xs tracking-wider">{{ t('auth.statTests') }}</span>
            </div>
            <div>
              <strong
                class="block text-lg text-(--brand-text) transition-colors duration-300 font-semibold"
              >
                6
              </strong>
              <span class="text-xs tracking-wider">{{ t('auth.statCi') }}</span>
            </div>
          </div>
        </div>
      </aside>

      <main
        class="panel relative flex min-w-0 flex-col overflow-hidden px-10 py-7 transition-colors duration-300 max-lg:min-h-155 max-lg:px-6 max-lg:py-5 max-sm:min-h-0 max-sm:px-4 max-sm:pb-6 max-sm:pt-4"
      >
        <div class="orb orb-a" aria-hidden="true"></div>
        <div class="orb orb-b" aria-hidden="true"></div>
        <div class="orb orb-c" aria-hidden="true"></div>

        <div class="relative z-20 flex items-center justify-end gap-2.5">
          <a-button
            class="icon-btn"
            type="text"
            :aria-label="t('common.themeLabel')"
            :aria-pressed="isDark"
            @click="onThemeClick"
          >
            <svg
              v-if="isDark"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.8" />
              <path
                d="M12 2.5v2M12 19.5v2M4.4 4.4l1.4 1.4M18.2 18.2l1.4 1.4M2.5 12h2M19.5 12h2M4.4 19.6l1.4-1.4M18.2 5.8l1.4-1.4"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
              />
            </svg>
            <svg v-else width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M20.2 14.2A8.4 8.4 0 0 1 9.8 3.8 8.5 8.5 0 1 0 20.2 14.2Z"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            {{ isDark ? t('common.light') : t('common.dark') }}
          </a-button>
        </div>

        <div class="relative z-10 grid flex-1 place-items-center py-8 max-lg:py-6 max-sm:py-5">
          <section
            class="form-card relative w-full max-w-md rounded-3xl border border-(--card-border) bg-(--card) p-8 shadow-(--shadow) backdrop-blur-2xl backdrop-saturate-150 max-sm:rounded-2xl max-sm:px-5 max-sm:py-6"
            aria-labelledby="login-title"
          >
            <div class="form-head">
              <span
                class="mb-4 inline-flex items-center gap-2 rounded-full border border-(--pill-border) bg-(--pill-bg) px-3 py-2 text-xs tracking-wide text-(--pill-text) shadow-(--pill-shadow) transition duration-300 font-semibold"
              >
                <span
                  class="size-2 rounded-full bg-(--pill-dot) shadow-[0_0_0_4px_var(--pill-dot-ring)] transition duration-300"
                ></span>
                {{ t('auth.sessionPill') }}
              </span>
              <h2 id="login-title" class="m-0 text-3xl tracking-tight font-bold max-sm:text-2xl">
                {{ t('auth.heading') }}
              </h2>
              <p class="mt-2 text-sm leading-relaxed text-(--muted)">
                {{ t('auth.subtitle') }}
              </p>
            </div>

            <a-alert
              v-if="error"
              class="login-alert"
              type="error"
              show-icon
              role="alert"
              :message="error"
            />

            <a-form
              class="mt-6"
              :model="form"
              :rules="rules"
              layout="vertical"
              :disabled="isLoading"
              @finish="onSubmit"
            >
              <a-form-item name="username">
                <a-input
                  v-model:value="form.username"
                  name="username"
                  autocomplete="username"
                  :aria-label="t('auth.username')"
                  :placeholder="t('auth.usernamePlaceholder')"
                >
                  <template #prefix>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <circle cx="12" cy="8" r="3.6" stroke="currentColor" stroke-width="1.8" />
                      <path
                        d="M4.8 20c.8-3.6 3.7-5.6 7.2-5.6s6.4 2 7.2 5.6"
                        stroke="currentColor"
                        stroke-width="1.8"
                        stroke-linecap="round"
                      />
                    </svg>
                  </template>
                </a-input>
              </a-form-item>

              <a-form-item name="password">
                <a-input-password
                  v-model:value="form.password"
                  name="password"
                  autocomplete="current-password"
                  :aria-label="t('auth.password')"
                  :placeholder="t('auth.passwordPlaceholder')"
                >
                  <template #prefix>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <rect
                        x="5"
                        y="10.5"
                        width="14"
                        height="9.5"
                        rx="2"
                        stroke="currentColor"
                        stroke-width="1.8"
                      />
                      <path
                        d="M8 10.5V8a4 4 0 0 1 8 0v2.5"
                        stroke="currentColor"
                        stroke-width="1.8"
                      />
                    </svg>
                  </template>
                </a-input-password>
              </a-form-item>

              <a-button
                class="submit"
                type="primary"
                html-type="submit"
                size="large"
                block
                :loading="isLoading"
              >
                {{ t('auth.submit') }}
              </a-button>
            </a-form>

            <div
              class="mt-5 rounded-lg border border-dashed border-(--card-border) bg-(--card-strong) px-3.5 py-3 text-xs leading-relaxed text-(--muted)"
            >
              {{ t('auth.demoHint') }}
              <br />
              {{ t('auth.editorHint') }}
              <br />
              {{ t('auth.viewerHint') }}
            </div>

            <div class="mt-4 flex items-center justify-center gap-1.5 text-xs text-(--muted) trust">
              <svg
                class="shrink-0"
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M12 3 5 6v5c0 4.4 2.9 8.2 7 9.5 4.1-1.3 7-5.1 7-9.5V6l-7-3Z"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linejoin="round"
                />
                <path
                  d="m9 12 2 2 4-4"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
              {{ t('auth.tokenTrust') }}
            </div>
          </section>
        </div>

        <div class="relative z-10 text-center text-xs text-(--muted)">
          {{ t('app.name') }} · {{ t('app.tagline') }}
        </div>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Rule } from 'antdv-next'

import { useSpotlight } from '@/composables/spotlight'
import { useDarkMode } from '@/composables/theme'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const { isDark } = useDarkMode()
const { captureOrigin, switchThemeWithSpotlight } = useSpotlight()

const form = reactive({ username: '', password: '' })
const error = ref('')
const submitting = ref(false)
const isLoading = computed(() => submitting.value || auth.loading)

const rules = computed<Record<'username' | 'password', Rule[]>>(() => ({
  username: [
    { required: true, whitespace: true, message: t('auth.usernameRequired'), trigger: 'blur' },
  ],
  password: [{ required: true, message: t('auth.passwordRequired'), trigger: 'blur' }],
}))

/** 只接受站内单斜杠路径：拒绝协议相对 // 与反斜杠（部分解析器会归一为 //），避免开放重定向 */
function redirectTarget(): string {
  const raw = route.query.redirect
  if (typeof raw !== 'string' || !raw.startsWith('/')) return '/'
  if (raw.startsWith('//') || raw.includes('\\')) return '/'
  return raw
}

/** 复用首页的圆形扩散：以点击位置为圆心切换主题 */
function onThemeClick(event: MouseEvent): void {
  captureOrigin(event.clientX, event.clientY)
  switchThemeWithSpotlight(isDark.value ? 'light' : 'dark')
}

async function onSubmit(): Promise<void> {
  error.value = ''
  submitting.value = true
  try {
    await auth.login({ username: form.username.trim(), password: form.password })
    await router.replace(redirectTarget())
  } catch (cause) {
    error.value = cause instanceof Error && cause.message ? cause.message : t('auth.error')
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
/* 主题变量、装饰性伪元素与 antd 内部样式无法用 Tailwind 工具类表达，保留在此 */
.login-page {
  --text: #0f172a;
  --text-secondary: #334155;
  --muted: #64748b;
  --card: rgba(255, 255, 255, 0.76);
  --card-strong: rgba(255, 255, 255, 0.92);
  --card-border: rgba(255, 255, 255, 0.72);
  --input: rgba(255, 255, 255, 0.72);
  --input-border: rgba(148, 163, 184, 0.45);
  --brand: #2563eb;
  --brand-hover: #1d4ed8;
  --danger: #b91c1c;
  --danger-soft: rgba(254, 226, 226, 0.92);
  --danger-border: rgba(248, 113, 113, 0.5);
  --shadow: 0 30px 90px rgba(15, 23, 42, 0.22);
  --focus: 0 0 0 3px rgba(37, 99, 235, 0.2);
  --toolbar: rgba(255, 255, 255, 0.56);
  --toolbar-border: rgba(255, 255, 255, 0.72);
  --panel-gradient: linear-gradient(135deg, #dbeafe 0%, #eff6ff 42%, #bfdbfe 100%);
  --brand-bg:
    radial-gradient(circle at 78% 18%, rgba(37, 99, 235, 0.18), transparent 34%),
    radial-gradient(circle at 8% 92%, rgba(59, 130, 246, 0.22), transparent 38%),
    linear-gradient(135deg, #f4f8ff 0%, #e4eeff 52%, #cfe2ff 100%);
  --brand-text: #0f172a;
  --brand-text-secondary: rgba(15, 23, 42, 0.78);
  --brand-muted: rgba(15, 23, 42, 0.66);
  --brand-soft: rgba(15, 23, 42, 0.48);
  --brand-accent: #1d4ed8;
  --brand-grid: rgba(37, 99, 235, 0.1);
  --brand-ring: rgba(37, 99, 235, 0.14);
  --brand-ring-soft: rgba(37, 99, 235, 0.05);
  --brand-ring-fainter: rgba(37, 99, 235, 0.03);
  --brand-chip-bg: rgba(255, 255, 255, 0.62);
  --brand-chip-border: rgba(37, 99, 235, 0.18);
  --brand-logo-bg: rgba(255, 255, 255, 0.72);
  --brand-logo-border: rgba(37, 99, 235, 0.18);
  --brand-check-bg: rgba(37, 99, 235, 0.12);
  --brand-check-border: rgba(37, 99, 235, 0.22);
  --brand-check-color: #1d4ed8;
  --pill-bg: rgba(37, 99, 235, 0.1);
  --pill-border: rgba(37, 99, 235, 0.28);
  --pill-text: #1e40af;
  --pill-shadow: 0 4px 14px rgba(37, 99, 235, 0.12);
  --pill-dot: #16a34a;
  --pill-dot-ring: rgba(22, 163, 74, 0.18);

  font-family:
    -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'PingFang SC',
    'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
  -webkit-font-smoothing: antialiased;
}

.login-page[data-theme='dark'] {
  --text: #f8fafc;
  --text-secondary: #cbd5e1;
  --muted: #94a3b8;
  --card: rgba(15, 23, 42, 0.66);
  --card-strong: rgba(15, 23, 42, 0.84);
  --card-border: rgba(148, 163, 184, 0.22);
  --input: rgba(15, 23, 42, 0.55);
  --input-border: rgba(148, 163, 184, 0.3);
  --brand: #60a5fa;
  --brand-hover: #93c5fd;
  --danger: #fecaca;
  --danger-soft: rgba(127, 29, 29, 0.36);
  --danger-border: rgba(248, 113, 113, 0.4);
  --shadow: 0 34px 100px rgba(0, 0, 0, 0.55);
  --focus: 0 0 0 3px rgba(96, 165, 250, 0.24);
  --toolbar: rgba(15, 23, 42, 0.5);
  --toolbar-border: rgba(148, 163, 184, 0.22);
  --panel-gradient: linear-gradient(135deg, #050b1a 0%, #0b1b3a 46%, #12275a 100%);
  --brand-bg:
    radial-gradient(circle at 78% 18%, rgba(96, 165, 250, 0.5), transparent 34%),
    radial-gradient(circle at 8% 92%, rgba(37, 99, 235, 0.55), transparent 38%),
    linear-gradient(135deg, #081228 0%, #10275c 46%, #1d4ed8 100%);
  --brand-text: #ffffff;
  --brand-text-secondary: rgba(255, 255, 255, 0.82);
  --brand-muted: rgba(255, 255, 255, 0.68);
  --brand-soft: rgba(255, 255, 255, 0.46);
  --brand-accent: #bfdbfe;
  --brand-grid: rgba(255, 255, 255, 0.075);
  --brand-ring: rgba(255, 255, 255, 0.16);
  --brand-ring-soft: rgba(255, 255, 255, 0.04);
  --brand-ring-fainter: rgba(255, 255, 255, 0.025);
  --brand-chip-bg: rgba(255, 255, 255, 0.08);
  --brand-chip-border: rgba(255, 255, 255, 0.18);
  --brand-logo-bg: rgba(255, 255, 255, 0.13);
  --brand-logo-border: rgba(255, 255, 255, 0.24);
  --brand-check-bg: rgba(37, 99, 235, 0.24);
  --brand-check-border: rgba(147, 197, 253, 0.3);
  --brand-check-color: #bfdbfe;
  --pill-bg: rgba(96, 165, 250, 0.14);
  --pill-border: rgba(96, 165, 250, 0.38);
  --pill-text: #bfdbfe;
  --pill-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
  --pill-dot: #4ade80;
  --pill-dot-ring: rgba(74, 222, 128, 0.18);
}

.brand {
  background: var(--brand-bg);
}

/* 左右分栏只保留极淡的分界高光，避免两栏对比过强 */
.panel {
  background: var(--panel-gradient);
  box-shadow: inset 1px 0 0 rgba(255, 255, 255, 0.42);
}

.login-page[data-theme='dark'] .panel {
  box-shadow: inset 1px 0 0 rgba(148, 163, 184, 0.12);
}

/* 左侧品牌区装饰 */
.brand::before {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(var(--brand-grid) 1px, transparent 1px),
    linear-gradient(90deg, var(--brand-grid) 1px, transparent 1px);
  background-size: 44px 44px;
  content: '';
  mask-image: linear-gradient(to bottom right, #000 20%, transparent 78%);
  pointer-events: none;
  transition: background-image 0.35s ease;
}

.brand::after {
  position: absolute;
  right: -160px;
  bottom: -190px;
  width: 460px;
  height: 460px;
  border: 1px solid var(--brand-ring);
  border-radius: 50%;
  box-shadow:
    0 0 0 60px var(--brand-ring-soft),
    0 0 0 130px var(--brand-ring-fainter);
  content: '';
  pointer-events: none;
  transition:
    border-color 0.35s ease,
    box-shadow 0.35s ease;
}

/* 背景光斑 */
.orb {
  position: absolute;
  z-index: 0;
  border-radius: 50%;
  filter: blur(10px);
  pointer-events: none;
  animation: float 14s ease-in-out infinite;
}

.orb-a {
  top: -160px;
  right: -90px;
  width: 540px;
  height: 540px;
  background: radial-gradient(circle, rgba(37, 99, 235, 0.52), rgba(37, 99, 235, 0) 68%);
}

.orb-b {
  bottom: -220px;
  left: -160px;
  width: 600px;
  height: 600px;
  background: radial-gradient(circle, rgba(96, 165, 250, 0.42), rgba(96, 165, 250, 0) 68%);
  animation-delay: -5s;
}

.orb-c {
  top: 40%;
  left: 16%;
  width: 260px;
  height: 260px;
  background: radial-gradient(circle, rgba(147, 197, 253, 0.36), rgba(147, 197, 253, 0) 70%);
  animation-delay: -9s;
}

.login-page[data-theme='dark'] .orb-a {
  background: radial-gradient(circle, rgba(37, 99, 235, 0.42), rgba(37, 99, 235, 0) 68%);
}

.login-page[data-theme='dark'] .orb-b {
  background: radial-gradient(circle, rgba(30, 64, 175, 0.5), rgba(30, 64, 175, 0) 68%);
}

.login-page[data-theme='dark'] .orb-c {
  background: radial-gradient(circle, rgba(96, 165, 250, 0.22), rgba(96, 165, 250, 0) 70%);
}

@keyframes float {
  0%,
  100% {
    transform: translate3d(0, 0, 0) scale(1);
  }
  50% {
    transform: translate3d(0, -18px, 0) scale(1.03);
  }
}

/* 卡片顶部高光 */
.form-card::before {
  position: absolute;
  inset: 0 0 auto;
  height: 1px;
  border-radius: 22px 22px 0 0;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.92), transparent);
  content: '';
  opacity: 0.72;
}

.login-page[data-theme='dark'] .form-card::before {
  background: linear-gradient(90deg, transparent, rgba(148, 163, 184, 0.5), transparent);
}

/* antd 控件内部样式：Tailwind 工具类无法穿透组件内部，保留 scoped 覆盖 */
.icon-btn.ant-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 11px;
  border: 1px solid var(--toolbar-border);
  border-radius: 10px;
  background: var(--toolbar);
  box-shadow: none;
  color: var(--text-secondary);
  font-size: 12px;
  backdrop-filter: blur(14px);
  transition:
    border-color 0.16s ease,
    color 0.16s ease;
}

.icon-btn.ant-btn:hover {
  border-color: var(--card-border);
  background: var(--toolbar);
  color: var(--text);
}

.icon-btn svg {
  transition: transform 0.35s ease;
}

.login-page[data-theme='dark'] .icon-btn svg {
  transform: rotate(180deg);
}

.form-card :deep(.ant-form-item) {
  margin-bottom: 18px;
}

.form-card :deep(.ant-form-item-explain-error) {
  margin-top: 5px;
  color: var(--danger);
  font-size: 12px;
}

.form-card :deep(.ant-input-affix-wrapper) {
  height: 43px;
  padding: 0 13px;
  border-color: var(--input-border);
  border-radius: 10px;
  background: var(--input);
  box-shadow: none;
  backdrop-filter: blur(8px);
  transition:
    border-color 0.16s ease,
    box-shadow 0.16s ease,
    background 0.16s ease;
}

.form-card :deep(.ant-input-affix-wrapper:hover) {
  border-color: var(--brand);
}

.form-card :deep(.ant-input-affix-wrapper-focused) {
  border-color: var(--brand);
  background: var(--card-strong);
  box-shadow: var(--focus);
}

.form-card :deep(.ant-input) {
  padding: 0;
  background: transparent;
  color: var(--text);
  font-size: 13.5px;
}

.form-card :deep(.ant-input::placeholder) {
  color: var(--muted);
  opacity: 0.78;
}

.form-card :deep(.ant-input-prefix) {
  margin-inline-end: 10px;
  color: var(--muted);
}

.form-card :deep(.ant-input-password-icon) {
  color: var(--muted);
}

.form-card :deep(.ant-form-item-has-error .ant-input-affix-wrapper) {
  border-color: var(--danger);
  box-shadow: none;
}

.login-alert {
  margin-top: 20px;
  margin-bottom: 20px;
  border: 1px solid var(--danger-border);
  border-radius: 11px;
  background: var(--danger-soft);
}

.login-alert :deep(.ant-alert-message) {
  color: var(--danger);
  font-size: 12.5px;
  line-height: 1.5;
}

.login-alert :deep(.ant-alert-icon) {
  color: var(--danger);
}

.submit.ant-btn-primary {
  height: 45px;
  margin-top: 4px;
  border: 0;
  border-radius: 10px;
  background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
  box-shadow: 0 12px 28px rgba(37, 99, 235, 0.34);
  font-size: 14px;
  font-weight: 650;
  transition:
    transform 0.16s ease,
    box-shadow 0.16s ease,
    filter 0.16s ease;
}

.submit.ant-btn-primary:not(:disabled):hover {
  background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
  box-shadow: 0 16px 34px rgba(37, 99, 235, 0.42);
  filter: brightness(1.04);
}

.submit.ant-btn-primary:not(:disabled):active {
  transform: translateY(1px);
}

.login-page[data-theme='dark'] .submit.ant-btn-primary {
  background: linear-gradient(135deg, #60a5fa 0%, #3b82f6 100%);
  box-shadow: 0 12px 28px rgba(37, 99, 235, 0.3);
  color: #081228;
}

.login-page[data-theme='dark'] .submit.ant-btn-primary:not(:disabled):hover {
  background: linear-gradient(135deg, #60a5fa 0%, #3b82f6 100%);
}

.trust svg {
  color: #16a34a;
}

.login-page[data-theme='dark'] .trust svg {
  color: #4ade80;
}

@media (prefers-reduced-motion: reduce) {
  .login-page *,
  .login-page *::before,
  .login-page *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
</style>
