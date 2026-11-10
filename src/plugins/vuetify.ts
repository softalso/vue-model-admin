import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import { aliases, mdi } from 'vuetify/iconsets/mdi'

export default createVuetify({
  theme: {
    defaultTheme: 'light',
    themes: {
      light: {
        dark: false,
        colors: {
          primary: '#2563eb',
          secondary: '#475569',
          background: '#fafaf9',
          surface: '#ffffff',
          'on-background': '#1c1917',
          'on-surface': '#1c1917',
          error: '#dc2626',
          info: '#0ea5e9',
          success: '#16a34a',
          warning: '#d97706',
        },
      },
      dark: {
        dark: true,
        colors: {
          primary: '#60a5fa',
          secondary: '#94a3b8',
          background: '#111827',
          surface: '#1f2937',
          'on-background': '#fafaf9',
          'on-surface': '#fafaf9',
          error: '#f87171',
          info: '#38bdf8',
          success: '#4ade80',
          warning: '#fbbf24',
        },
      },
    },
  },
  icons: {
    defaultSet: 'mdi',
    aliases,
    sets: { mdi },
  },
})
