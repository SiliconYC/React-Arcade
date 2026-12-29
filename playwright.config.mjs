import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  outputDir: './本地测试留痕/网页/浏览器',
  workers: 1,
  timeout: 90000,
  expect: { timeout: 25000 },
  use: {
    viewport: { width: 1280, height: 800 },
    launchOptions: {
      channel: process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'chrome' : undefined),
      args: ['--enable-unsafe-swiftshader', '--no-proxy-server'],
    },
  },
})
