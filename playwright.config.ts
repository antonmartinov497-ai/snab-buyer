import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:18374'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  // Два одновременных запуска WebGL конкурируют за ресурсы на машинах без видеокарты.
  workers: 1,
  use: {
    baseURL,
    channel: process.env.BROWSER_CHANNEL || undefined,
    locale: 'ru-RU',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1366, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: process.platform === 'win32' ? 'build\\bin\\snab.exe' : './build/bin/snab',
    env: { PORT: '18374', HOST: '127.0.0.1', DB_PATH: ':memory:' },
    url: baseURL + '/health',
  },
})
