// @vitest-environment jsdom
/**
 * articles 核心链路（T21）：列表加载 → 长文本单元格截断 → 详情完整展示。
 *
 * 边界：MSW 只承担列表回包；截断规则走真实 ModelCell，详情展示走页面 openDetail。
 * 需要 jsdom：被测行为是页面渲染与详情弹窗。
 */
import { mount } from '@vue/test-utils'
import { http as mswHttp, HttpResponse } from 'msw'
import { nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, expect, it, vi } from 'vitest'

const { messageError, messageSuccess, messageInfo, modalConfirm } = vi.hoisted(() => ({
  messageError: vi.fn(),
  messageSuccess: vi.fn(),
  messageInfo: vi.fn(),
  modalConfirm: vi.fn(),
}))

vi.mock('@/composables/app', () => ({
  useApp: () => ({
    message: { error: messageError, success: messageSuccess, info: messageInfo },
    notification: { error: vi.fn(), success: vi.fn() },
    modal: { confirm: modalConfirm },
  }),
}))

import ModelCell from '@/c/model-crud/cell/ModelCell.vue'
import ModelCrudPage from '@/c/model-crud/ModelCrudPage.vue'
import ProCrudPage from '@/c/pro-crud/ProCrudPage.vue'
import { i18n } from '@/locales'
import { articlesFields, articlesModel } from '@/modules/articles/model'
import ArticlesView from '@/modules/articles/ArticlesView.vue'
import { seedArticles } from '../../mock/seed.ts'

import { createAuthPinia } from '../helpers/auth'
import { setupMswServer } from '../helpers/msw'

const server = setupMswServer()
const API_BASE = `${window.location.origin}/api`

type SeedArticle = ReturnType<typeof seedArticles>[number]

let store: SeedArticle[]
let listQueries: URLSearchParams[]

/** 页面真实 articlesApi 的 baseURL 为 /api，这里按同一路径提供列表桩 */
function useArticlesHandlers() {
  server.use(
    mswHttp.get(`${API_BASE}/articles`, ({ request }) => {
      const params = new URL(request.url).searchParams
      listQueries.push(params)

      const status = params.get('status')
      const category = params.get('category')
      const title = params.get('title')
      const filtered = store.filter(
        (row) =>
          (!status || String(row.status) === status) &&
          (!category || String(row.category) === category) &&
          (!title || String(row.title).includes(title)),
      )
      const pageIndex = Math.max(1, Number(params.get('pageIndex') ?? 1))
      const pageSize = Math.max(1, Number(params.get('pageSize') ?? 10))
      const start = (pageIndex - 1) * pageSize

      return HttpResponse.json({
        code: 0,
        rows: filtered.slice(start, start + pageSize),
        total: filtered.length,
      })
    }),
  )
}

beforeEach(() => {
  store = seedArticles()
  listQueries = []
  window.localStorage.clear()
  messageError.mockReset()
  messageSuccess.mockReset()
  messageInfo.mockReset()
  modalConfirm.mockReset()
})

/** 按 prop 取字段声明 */
function fieldOf(prop: string) {
  const field = articlesFields.find((item) => item.prop === prop)
  if (!field) throw new Error(`articles 模型缺少字段：${prop}`)
  return field
}

async function mountView() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/articles', name: 'articles-list-flow', component: { template: '<div />' } }],
  })
  await router.push('/articles')
  await router.isReady()

  const wrapper = mount(ArticlesView, {
    global: { plugins: [i18n, router, createAuthPinia()] },
  })
  const tableCrud = wrapper.getComponent(ProCrudPage).vm.crud
  await vi.waitFor(() => expect(tableCrud.loading.value).toBe(false), { timeout: 5000 })
  return { wrapper, tableCrud }
}

it('首屏加载文章列表并回填总数，折叠列初始值来自 schema hidden', async () => {
  useArticlesHandlers()
  const { wrapper, tableCrud } = await mountView()

  expect(tableCrud.total.value).toBe(20)
  expect(tableCrud.pageSize.value).toBe(10)
  expect(wrapper.findAll('tbody tr[data-row-key]')).toHaveLength(10)
  expect(wrapper.text()).toContain('Vue 3 组合式 API 最佳实践')

  const page = wrapper.getComponent(ModelCrudPage)
  const expected = articlesModel.fields.filter((field) => field.hidden).map((field) => field.prop)
  expect(page.vm.crud.hiddenKeys.value).toEqual(expected)
}, 15_000)

it('长文本正文在表格单元格截断为 80 字符并保留完整 tooltip', () => {
  const content = store[0]!.content
  expect(content.length).toBeGreaterThan(80)

  const wrapper = mount(ModelCell, {
    props: { row: { content }, field: fieldOf('content') },
    global: { plugins: [i18n] },
  })

  const text = wrapper.find('span').text()
  expect(text).toHaveLength(81)
  expect(text.endsWith('…')).toBe(true)
  expect(text).toBe(`${content.slice(0, 80)}…`)
  expect(wrapper.text()).not.toContain('三、边界讨论')
})

it('详情弹窗展示完整长文本，不受表格截断影响', async () => {
  useArticlesHandlers()
  const { wrapper, tableCrud } = await mountView()

  const target = tableCrud.dataSource.value[0]!
  const page = wrapper.getComponent(ModelCrudPage)
  page.vm.crud.openDetail(target)
  await nextTick()
  await nextTick()

  expect(page.vm.crud.detailOpen.value).toBe(true)
  const detailContent = page.vm.crud.detailModel.content
  expect(detailContent).toBe(target.content)
  expect(String(detailContent).length).toBeGreaterThan(80)
  expect(document.body.textContent).toContain('三、边界讨论')
}, 15_000)
