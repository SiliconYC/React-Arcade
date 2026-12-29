import { expect } from '@playwright/test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export function verifyGame(id, interact) {
  return async ({ page }, testInfo) => {
    const repo = resolve(import.meta.dirname, '..')
    const root = resolve(repo, 'games', id, '01')
    const require = createRequire(resolve(root, 'package.json'))
    const vite = await import(pathToFileURL(require.resolve('vite')).href)
    // 仅启动本次选择的游戏。使用实例实际绑定的地址，其他工作树的页面不可替代本轮预览。
    const published = testInfo.config.metadata.site === 'published' || process.env.ARCADE_SITE === 'published'
    const options = { host: '127.0.0.1', port: 0, strictPort: false, open: false }
    const server = published
      ? await vite.preview({ root: repo, configFile: false, build: { outDir: 'docs' }, preview: options })
      : await vite.createServer({ root, server: options })
    try {
      if (!published) await server.listen()
      const base = server.resolvedUrls.local[0]
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('response', response => {
        if (response.status() >= 400 && response.url().startsWith(base))
          errors.push(response.status() + ' ' + response.url())
      })
      const entry = (published ? 'games/' + id + '/01/' : '') + '?autostart=1'
      await page.goto(new URL(entry, base).href, { waitUntil: 'domcontentloaded' })
      const dock = page.getByRole('group', { name: '游戏操作' })
      if (id !== 'cylinder-tower') {
        await expect(dock).toBeVisible()
        await expect(dock.getByRole('button')).toHaveCount(5)
      }
      await expect(page.locator('canvas:visible').first()).toBeVisible()
      await interact(dock, expect, page)
      expect(errors).toEqual([])
    } finally {
      await server.close()
    }
  }
}
