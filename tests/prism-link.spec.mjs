import { test } from '@playwright/test'
import { verifyGame } from './preview.mjs'

test('虫虫魔方可切换连线和旋转', verifyGame('prism-link', async (dock, expect) => {
  const orbit = dock.getByRole('button', { name: '旋转', exact: true })
  await orbit.click()
  await expect(orbit).toHaveAttribute('aria-pressed', 'true')
  await dock.getByRole('button', { name: '连线' }).click()
  await expect(orbit).toHaveAttribute('aria-pressed', 'false')
}))
