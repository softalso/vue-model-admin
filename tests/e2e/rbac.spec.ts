/**
 * RBAC 端到端：viewer 只读、admin 不受影响。
 *
 * 演示账号均为全菜单（menuKey 过滤的缺菜单场景由 useMenu 单测模拟）；
 * 这里验证按钮动作权限的真实 UI 收敛与写接口 403。
 */
import { expect, test } from '@playwright/test'

import { login } from './support/login'

test.describe('RBAC 只读角色', () => {
  test('viewer 在 users 页只有查看，无新增 / 编辑 / 删除', async ({ page }) => {
    await login(page, 'viewer', 'viewer123')
    await page.goto('/models/users')
    await expect(page.locator('tr[data-row-key]').first()).toBeVisible()

    await expect(page.getByRole('button', { name: /新\s*增/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /查\s*看/ }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /编\s*辑/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /删\s*除/ })).toHaveCount(0)
  })

  test('viewer 在 tasks 页无新增 / 导入', async ({ page }) => {
    await login(page, 'viewer', 'viewer123')
    await page.goto('/models/tasks')
    await expect(page.locator('tr[data-row-key]').first()).toBeVisible()

    await expect(page.getByRole('button', { name: /新\s*增/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /导\s*入/ })).toHaveCount(0)
  })

  test('viewer 直接调用写接口返回 403', async ({ page }) => {
    await login(page, 'viewer', 'viewer123')
    const token = await page.evaluate(() => localStorage.getItem('token'))
    expect(token).toBeTruthy()

    const response = await page.request.delete('/api/users/1', {
      headers: { Authorization: `Bearer ${token}` },
    })
    expect(response.status()).toBe(403)
    await expect(response.json()).resolves.toMatchObject({
      code: 403,
      message: '无权限执行该操作',
    })
  })
})

test.describe('RBAC 资源级编辑角色', () => {
  test('editor 在 orders 页可写，在 users 页仍只读', async ({ page }) => {
    await login(page, 'editor', 'editor123')

    await page.goto('/models/orders')
    await expect(page.locator('tr[data-row-key]').first()).toBeVisible()
    await expect(page.getByRole('button', { name: /新\s*增/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /编\s*辑/ }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /删\s*除/ }).first()).toBeVisible()

    await page.goto('/models/users')
    await expect(page.locator('tr[data-row-key]').first()).toBeVisible()
    await expect(page.getByRole('button', { name: /新\s*增/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /查\s*看/ }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /编\s*辑/ })).toHaveCount(0)
  })

  test('editor 直接调用 users 写接口 403，orders 写接口放行', async ({ page }) => {
    await login(page, 'editor', 'editor123')
    const token = await page.evaluate(() => localStorage.getItem('token'))
    expect(token).toBeTruthy()
    const headers = { Authorization: `Bearer ${token}` }

    const forbidden = await page.request.delete('/api/users/1', { headers })
    expect(forbidden.status()).toBe(403)

    const updated = await page.request.put('/api/orders/1', {
      headers,
      data: { merchant: `E2E-运营-${Date.now()}` },
    })
    expect(updated.status()).toBe(200)
  })
})

test.describe('RBAC 管理员', () => {
  test('admin 在 users 页保留完整 CRUD 入口', async ({ page }) => {
    await login(page)
    await page.goto('/models/users')
    await expect(page.locator('tr[data-row-key]').first()).toBeVisible()

    await expect(page.getByRole('button', { name: /新\s*增/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /编\s*辑/ }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /删\s*除/ }).first()).toBeVisible()
  })
})
