/**
 * 跨标签页 RBAC 同步（R1）。
 *
 * 同一 BrowserContext 开两个 page：pageB 保持登录态且不刷新，另一个 page 负责
 * 触发真实的 BroadcastChannel 广播；管理员变更通过 API 完成。
 *
 * 说明：当前 access token 存在 localStorage（同 context 共享），因此两个标签页
 * 无法同时保持不同账号。这里用管理员 token 直接调用接口模拟「另一个标签页的
 * 管理员操作」，再由同源的第二个 page 发出广播，验证的仍是客户端广播 → /auth/me
 * → 菜单 / 按钮 / 页签收敛的完整链路，而不是 30s 聚焦节流。
 *
 * 每个用例结束都恢复角色与账号绑定，避免污染后续用例。
 */
import {
  expect,
  test,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from '@playwright/test'

import { login } from './support/login'

interface RoleRow {
  id: number
  code: string
  name: string
  system: boolean
  menus: string[]
  permissions: string[]
}

const ADMIN_HEADERS = async (request: APIRequestContext): Promise<Record<string, string>> => {
  const response = await request.post('/api/auth/login', {
    data: { username: 'admin', password: 'admin123' },
  })
  expect(response.ok()).toBeTruthy()
  const body = (await response.json()) as { data: { accessToken: string } }
  return { Authorization: `Bearer ${body.data.accessToken}` }
}

const getRole = async (
  request: APIRequestContext,
  headers: Record<string, string>,
  code: string,
): Promise<RoleRow> => {
  const response = await request.get('/api/roles', {
    headers,
    params: { page: 1, pageSize: 100 },
  })
  expect(response.ok()).toBeTruthy()
  const body = (await response.json()) as { rows: RoleRow[] }
  const role = body.rows.find((item) => item.code === code)
  if (!role) throw new Error(`role not found: ${code}`)
  return role
}

const putRole = async (
  request: APIRequestContext,
  headers: Record<string, string>,
  role: RoleRow,
): Promise<void> => {
  const response = await request.put(`/api/roles/${role.id}`, {
    headers,
    data: { name: role.name, menus: role.menus, permissions: role.permissions },
  })
  expect(response.ok()).toBeTruthy()
}

const bindRole = async (
  request: APIRequestContext,
  headers: Record<string, string>,
  accountId: number,
  roleCode: string,
): Promise<void> => {
  const response = await request.put(`/api/accounts/${accountId}/role`, {
    headers,
    data: { roleCode },
  })
  expect(response.ok()).toBeTruthy()
}

/** 打开同源第二个标签页，用于发出跨标签页广播 */
const openPeer = async (context: BrowserContext): Promise<Page> => {
  const peer = await context.newPage()
  await peer.goto('/about')
  return peer
}

const emitRbacBroadcast = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    const channel = new BroadcastChannel('vma:rbac-changed')
    channel.postMessage({ type: 'rbac:changed', at: Date.now() })
    channel.close()
  })
}

test.describe('跨标签页权限同步', () => {
  test('收回菜单后，另一个标签页不刷新即收敛并跳 403', async ({ page, context, request }) => {
    const headers = await ADMIN_HEADERS(request)
    const original = await getRole(request, headers, 'editor')

    await login(page, 'editor', 'editor123')
    await page.goto('/models/orders')
    await expect(page.locator('tr[data-row-key]').first()).toBeVisible()

    const peer = await openPeer(context)
    try {
      await putRole(request, headers, {
        ...original,
        menus: original.menus.filter((menu) => menu !== 'model.orders'),
        permissions: original.permissions.filter((code) => !code.startsWith('model.orders:')),
      })
      await emitRbacBroadcast(peer)

      await expect(page).toHaveURL(/\/forbidden/, { timeout: 10_000 })
    } finally {
      await putRole(request, headers, original)
      await peer.close()
    }
  })

  test('账号改绑后，另一个标签页写按钮立即消失', async ({ page, context, request }) => {
    const headers = await ADMIN_HEADERS(request)

    await login(page, 'editor', 'editor123')
    await page.goto('/models/orders')
    await expect(page.locator('tr[data-row-key]').first()).toBeVisible()
    await expect(page.getByRole('button', { name: /新\s*增/ })).toBeVisible()
    await expect(
      page
        .locator('tr[data-row-key]')
        .first()
        .getByRole('button', { name: /编\s*辑/ }),
    ).toBeVisible()

    const peer = await openPeer(context)
    try {
      // editor → viewer：菜单保留（viewer 也可查看全部模型），但写动作被收回
      await bindRole(request, headers, 2, 'viewer')
      await emitRbacBroadcast(peer)

      await expect(page.getByRole('button', { name: /新\s*增/ })).toHaveCount(0, {
        timeout: 10_000,
      })
      const firstRow = page.locator('tr[data-row-key]').first()
      await expect(firstRow.getByRole('button', { name: /编\s*辑/ })).toHaveCount(0)
      await expect(firstRow.getByRole('button', { name: /删\s*除/ })).toHaveCount(0)
      await expect(firstRow.getByRole('button', { name: /查\s*看/ })).toBeVisible()
    } finally {
      await bindRole(request, headers, 2, 'editor')
      await peer.close()
    }
  })

  test('调用已收回的写接口 403 后按钮自动收敛', async ({ page, request }) => {
    const headers = await ADMIN_HEADERS(request)
    const original = await getRole(request, headers, 'editor')

    await login(page, 'editor', 'editor123')
    await page.goto('/models/orders')
    const firstRow = page.locator('tr[data-row-key]').first()
    await expect(firstRow).toBeVisible()
    const rowDelete = firstRow.getByRole('button', { name: /删\s*除/ })
    await expect(rowDelete).toBeVisible()

    try {
      await putRole(request, headers, {
        ...original,
        permissions: original.permissions.filter((code) => code !== 'model.orders:delete'),
      })

      // 不广播：先点击删除，由写接口 403 驱动权限同步
      const forbidden = page.waitForResponse(
        (response) =>
          response.request().method() === 'DELETE' && response.url().includes('/api/orders/'),
      )
      await rowDelete.click()
      await page
        .getByRole('dialog')
        .getByRole('button', { name: /删\s*除/ })
        .click()

      expect((await forbidden).status()).toBe(403)
      await expect(rowDelete).toHaveCount(0, { timeout: 10_000 })
    } finally {
      await putRole(request, headers, original)
    }
  })
})
