/**
 * orders 端到端（T22 前置）：真实浏览器 + 完整应用 + 真实路由 + 真实 mock 服务。
 *
 * 覆盖 orders 的差异点：列表走 POST /orders/search（条件数组协议）、表单走自定义 formLayout。
 * 数据隔离与定位策略同 users.crud.spec.ts。
 */
import { expect, test } from '@playwright/test'

import { login } from './support/login'

test.describe('orders 端到端', () => {
  test('新增 → 搜索可见 → 删除后消失', async ({ page }) => {
    const orderNo = `E2E-${Date.now()}`

    /** 按订单号精确定位一行 */
    const rowByOrderNo = (value: string) =>
      page.locator('tr[data-row-key]').filter({ has: page.getByText(value, { exact: true }) })

    // MOCK_AUTH=1 下业务接口需要登录态，先走真实登录
    await login(page)
    await page.goto('/models/orders')
    await expect(page.locator('tr[data-row-key]').first()).toBeVisible()

    // 新增：订单号、商户、订单金额为必填
    await page.getByRole('button', { name: /新\s*增/ }).click()
    const addDialog = page.getByRole('dialog')
    await expect(addDialog).toBeVisible()
    // 搜索表单与弹窗表单存在同名 id，getByLabel 会解析到弹窗外控件；
    // 用 role + 可访问名（弹窗作用域内唯一）定位。
    await addDialog.getByRole('textbox', { name: '订单号' }).fill(orderNo)
    await addDialog.getByRole('textbox', { name: '商户' }).fill('E2E 商户')
    // 金额是 InputNumber，标签 id 与搜索表单重复导致可访问名为空；按表单项作用域取控件
    await addDialog
      .locator('.ant-form-item')
      .filter({ hasText: '订单金额' })
      .getByRole('spinbutton')
      .fill('88')
    await addDialog.getByRole('button', { name: /新\s*增/ }).click()
    await expect(addDialog).toBeHidden()

    // 搜索：确认新增订单已落库
    await page.getByRole('textbox', { name: '订单号' }).fill(orderNo)
    await page.getByRole('button', { name: /查\s*询/ }).click()
    await expect(rowByOrderNo(orderNo)).toHaveCount(1)

    // 删除：确认后当前搜索结果里消失
    await rowByOrderNo(orderNo)
      .getByRole('button', { name: /删\s*除/ })
      .click()
    const confirm = page.locator('.ant-modal-confirm')
    await expect(confirm).toBeVisible()
    // 确认框主按钮文案由 useModelCrud 定制为「删除」
    await confirm.getByRole('button', { name: /删\s*除/ }).click()
    await expect(rowByOrderNo(orderNo)).toHaveCount(0)
  })
})
