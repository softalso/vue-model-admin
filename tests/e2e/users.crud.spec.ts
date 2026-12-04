/**
 * users 端到端（T22 前置）：真实浏览器 + 完整应用 + 真实路由 + 真实 mock 服务。
 *
 * 数据隔离：scripts/e2e-server.mjs 每次运行使用临时 MOCK_DATA_DIR，不写仓库 mock/data；
 * 用例内用时间戳生成唯一姓名，避免重试时与上次残留行重名。
 * 定位：优先 getByRole；弹窗内避免 getByLabel（与搜索表单存在同名 id），表格行以 data-row-key 为锚点。
 */
import { expect, test } from '@playwright/test'

import { login } from './support/login'

test.describe('users 端到端', () => {
  test('新增 → 搜索可见 → 编辑 → 删除后消失', async ({ page }) => {
    const name = `E2E用户-${Date.now()}`
    const renamed = `${name}-改`

    /** 按列文本精确定位一行（避免前缀相同导致误命中） */
    const rowByName = (value: string) =>
      page.locator('tr[data-row-key]').filter({ has: page.getByText(value, { exact: true }) })

    const openDialog = () => page.getByRole('dialog')

    // MOCK_AUTH=1 下业务接口需要登录态，先走真实登录
    await login(page)
    await page.goto('/models/users')
    await expect(page.locator('tr[data-row-key]').first()).toBeVisible()

    // 新增：姓名、余额为必填
    await page.getByRole('button', { name: /新\s*增/ }).click()
    const addDialog = openDialog()
    await expect(addDialog).toBeVisible()
    // 注意：搜索表单与弹窗表单存在同名 id，getByLabel 会解析到弹窗外控件，
    // 这里用 role + 可访问名（弹窗作用域内唯一）定位。
    await addDialog.getByRole('textbox', { name: '姓名' }).fill(name)
    await addDialog.getByRole('spinbutton', { name: '余额' }).fill('100')
    await addDialog.getByRole('button', { name: /新\s*增/ }).click()
    await expect(addDialog).toBeHidden()

    // 搜索：确认新增行已落库并可被姓名过滤命中
    await page.getByRole('textbox', { name: '姓名' }).fill(name)
    await page.getByRole('button', { name: /查\s*询/ }).click()
    await expect(rowByName(name)).toHaveCount(1)

    // 编辑：改名后旧姓名不再命中，新姓名命中
    await rowByName(name)
      .getByRole('button', { name: /编\s*辑/ })
      .click()
    const editDialog = openDialog()
    await expect(editDialog).toBeVisible()
    await editDialog.getByRole('textbox', { name: '姓名' }).fill(renamed)
    await editDialog.getByRole('button', { name: /编\s*辑/ }).click()
    await expect(editDialog).toBeHidden()

    await page.getByRole('textbox', { name: '姓名' }).fill(renamed)
    await page.getByRole('button', { name: /查\s*询/ }).click()
    await expect(rowByName(renamed)).toHaveCount(1)
    await expect(rowByName(name)).toHaveCount(0)

    // 删除：确认后当前搜索结果里消失
    await rowByName(renamed)
      .getByRole('button', { name: /删\s*除/ })
      .click()
    const confirm = page.locator('.ant-modal-confirm')
    await expect(confirm).toBeVisible()
    // 确认框主按钮文案由 useModelCrud 定制为「删除」
    await confirm.getByRole('button', { name: /删\s*除/ }).click()
    await expect(rowByName(renamed)).toHaveCount(0)
  })
})
