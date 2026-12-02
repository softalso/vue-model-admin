/**
 * 认证端到端：未登录拦截、错误密码、登录后登出。
 *
 * E2E server 通过 MOCK_AUTH=1 开启真实 Bearer 校验；
 * 守卫与登录态由真实应用 + 真实 mock 认证接口共同验证。
 */
import { expect, test } from '@playwright/test'

import { login } from './support/login'

test.describe('认证流程', () => {
  test('未登录访问受保护页面跳登录，登录后回跳', async ({ page }) => {
    await page.goto('/models/users')
    await expect(page).toHaveURL(/\/login\?redirect=/)
    await expect(page.getByRole('heading', { name: '欢迎回来' })).toBeVisible()

    await page.getByLabel('用户名').fill('admin')
    await page.getByLabel('密码').fill('admin123')
    await page.getByRole('button', { name: /登\s*录/ }).click()

    await expect(page).toHaveURL(/\/models\/users$/)
    await expect(page.locator('tr[data-row-key]').first()).toBeVisible()
  })

  test('错误密码显示内联提示', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('密码').fill('wrong-password')
    await page.getByRole('button', { name: /登\s*录/ }).click()

    await expect(page.getByRole('alert')).toContainText('用户名或密码错误')
    await expect(page).toHaveURL(/\/login/)
  })

  test('登录后显示当前用户并可退出', async ({ page }) => {
    await login(page)
    await expect(page.getByRole('button', { name: '用户菜单' })).toBeVisible()

    await page.getByRole('button', { name: '用户菜单' }).click()
    await page.getByRole('menuitem', { name: /退出登录/ }).click()

    await expect(page).toHaveURL(/\/login/)
    await expect(page.getByRole('heading', { name: '欢迎回来' })).toBeVisible()
  })
})
