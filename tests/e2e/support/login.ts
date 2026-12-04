import { expect, type Page } from '@playwright/test'

/** E2E 登录助手：默认使用演示管理员账号，成功后等待进入后台壳层 */
export async function login(page: Page, username = 'admin', password = 'admin123'): Promise<void> {
  await page.goto('/login')
  await page.getByLabel('用户名').fill(username)
  await page.getByLabel('密码').fill(password)
  await page.getByRole('button', { name: /登\s*录/ }).click()

  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('button', { name: '用户菜单' })).toBeVisible()
}
