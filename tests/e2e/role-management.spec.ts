/**
 * 角色管理端到端：admin 创建仅「用户管理」的自定义角色 → 绑定 viewer 账号 →
 * viewer 重新登录后菜单 / 页面 / 接口按新角色收敛。
 */
import { expect, test, type Page } from '@playwright/test'

import { login } from './support/login'

interface RoleRow {
  id: number
  code: string
  menus: string[]
  permissions: string[]
}

/** 直接走 API 取 admin token（用例内做前置授权 / 收尾还原，避免依赖 UI） */
async function adminToken(page: Page): Promise<string> {
  const response = await page.request.post('/api/auth/login', {
    data: { username: 'admin', password: 'admin123' },
  })
  const body = (await response.json()) as { data: { accessToken: string } }
  return body.data.accessToken
}

async function fetchRoles(page: Page, token: string): Promise<RoleRow[]> {
  const response = await page.request.get('/api/roles', {
    headers: { Authorization: `Bearer ${token}` },
  })
  const body = (await response.json()) as { rows: RoleRow[]; total: number }
  return body.rows
}

test.describe('角色管理', () => {
  test('创建角色、绑定账号、重新登录后生效', async ({ page }) => {
    const stamp = Date.now().toString(36)
    const code = `e2e-${stamp}`
    const name = `E2E 受限 ${stamp}`

    await login(page)
    await page.goto('/system/roles')
    // 页面标题由页签/面包屑承担，内容区是 Card + ProTable
    await expect(page.locator('.ant-card').first()).toBeVisible()
    await expect(page.locator('tbody tr[data-row-key]').first()).toBeVisible()

    // 新建：只勾选「用户管理」菜单（默认只读，无动作）
    await page.getByRole('button', { name: /新建角色/ }).click()
    const modal = page.locator('.ant-modal')
    await expect(modal).toBeVisible()

    const inputs = modal.locator('input')
    await inputs.first().fill(code)
    await inputs.nth(1).fill(name)

    const usersRow = modal.locator('tbody tr[data-row-key]').filter({ hasText: '用户管理' })
    await usersRow.locator('.ant-checkbox-wrapper').first().click()

    await modal.getByRole('button', { name: /保\s*存/ }).click()
    await expect(modal).toBeHidden()

    const roleRow = page.locator('tbody tr[data-row-key]').filter({ hasText: code })
    await expect(roleRow).toBeVisible()

    // 成员抽屉：把 viewer 账号改绑到新角色
    await roleRow.getByRole('button', { name: /成\s*员/ }).click()
    const drawer = page.locator('.ant-drawer')
    await expect(drawer).toBeVisible()

    const viewerRow = drawer.locator('tbody tr[data-row-key]').filter({ hasText: 'viewer' })
    await viewerRow.locator('.ant-select').click()
    await page
      .locator('.ant-select-dropdown:visible .ant-select-item-option')
      .filter({ hasText: code })
      .click()

    await drawer.locator('.ant-drawer-close').click()

    // 重新以 viewer 登录（清空本地会话，模拟重新登录）
    await page.evaluate(() => localStorage.clear())
    await login(page, 'viewer', 'viewer123')

    // 只保留用户管理菜单
    await expect(page.getByRole('menuitem', { name: '订单管理' })).toHaveCount(0)
    await page.goto('/models/users')
    await expect(page.locator('tr[data-row-key]').first()).toBeVisible()
    await expect(page.getByRole('button', { name: /新\s*增/ })).toHaveCount(0)

    // 无权限页面进入 403
    await page.goto('/models/orders')
    await expect(page).toHaveURL(/\/forbidden/)
    await expect(page.getByRole('heading', { name: '无访问权限' })).toBeVisible()

    // 自定义角色未授予 system.roles，直接访问角色管理同样 403
    await page.goto('/system/roles')
    await expect(page).toHaveURL(/\/forbidden/)
  })

  test('取消自己角色的角色管理权限后立即跳 403 并清理页签', async ({ page }) => {
    // 前置：临时给 editor 角色授予 system.roles 菜单 + edit 动作（页面访问靠菜单键）
    const token = await adminToken(page)
    const roles = await fetchRoles(page, token)
    const editorRole = roles.find((role) => role.code === 'editor')
    if (!editorRole) throw new Error('种子数据缺少 editor 角色')
    const original = { menus: editorRole.menus, permissions: editorRole.permissions }

    await page.request.put(`/api/roles/${editorRole.id}`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        menus: [...new Set([...original.menus, 'system.roles'])],
        permissions: [...new Set([...original.permissions, 'system.roles:edit'])],
      },
    })

    try {
      await login(page, 'editor', 'editor123')
      await page.goto('/system/roles')
      await expect(page.locator('tbody tr[data-row-key]').first()).toBeVisible()

      const editorRow = page.locator('tbody tr[data-row-key]').filter({ hasText: 'editor' })
      await editorRow.getByRole('button', { name: /编\s*辑/ }).click()
      const modal = page.locator('.ant-modal')
      await expect(modal).toBeVisible()

      // 取消「角色管理」菜单（矩阵会同步清掉 system.roles:*）
      const roleMenuRow = modal.locator('tbody tr[data-row-key]').filter({ hasText: '角色管理' })
      await roleMenuRow.locator('.ant-checkbox-wrapper').first().click()
      await modal.getByRole('button', { name: /保\s*存/ }).click()

      // 防自锁二次确认：确认后才会真正保存
      await page.getByRole('button', { name: '仍然继续' }).click()

      // 保存后立即失去当前页权限：跳 403，且「角色管理」页签被清理
      await expect(page).toHaveURL(/\/forbidden/, { timeout: 10_000 })
      await expect(page.getByRole('heading', { name: '无访问权限' })).toBeVisible()
      await expect(page.getByRole('button', { name: '角色管理' })).toHaveCount(0)
    } finally {
      // 还原 editor 角色，避免污染后续用例
      const restoreToken = await adminToken(page)
      await page.request.put(`/api/roles/${editorRole.id}`, {
        headers: { Authorization: `Bearer ${restoreToken}` },
        data: original,
      })
    }
  })
})
