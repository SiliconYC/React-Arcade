import { test } from '@playwright/test'
import { verifyGame } from './preview.mjs'

test('绒绒岛进入关卡后可以开关声音', verifyGame('plush-isle', async (dock, expect) => {
  const sound = dock.getByRole('button', { name: /声音/ })
  const before = await sound.getAttribute('aria-label')
  await sound.click()
  await expect(sound).not.toHaveAttribute('aria-label', before)
  await sound.click()
  await expect(sound).toHaveAttribute('aria-label', before)
}))
