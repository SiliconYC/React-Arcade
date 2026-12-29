import { test } from '@playwright/test'
import { verifyGame } from './preview.mjs'

test('旋转高塔使用键盘暂停后可继续', verifyGame('cylinder-tower', async (dock, expect, page) => {
  // PlayingHud 关闭了底部操作栏，桌面上实际显示的是顶部操作与快捷键。
  await expect(dock).toHaveCount(0)
  const pause = page.getByRole('button', { name: '暂停游戏' })
  await expect(pause).toBeVisible()
  await page.keyboard.press('p')
  const resume = page.getByRole('button', { name: '继续游戏' })
  await expect(resume).toBeVisible()
  await resume.click()
  await expect(resume).toBeHidden()
  await expect(pause).toBeVisible()
}))
