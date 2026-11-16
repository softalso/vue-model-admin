/**
 * 文章模型：覆盖 长文本正文/封面图/浏览量/点赞/布尔置顶/三态发布状态。
 */
import { createModelApi } from '@/api/model'
import { boolField, createdAtField, idField, tagField, textField } from '@/models/common'
import type { ModelDef, RowFromFields } from '@/models/types'

export const articlesFields = [
  idField(),
  textField('title', '标题', { required: true }),
  textField('author', '作者', { width: 90 }),
  textField('category', '分类', {
    kind: 'select',
    width: 90,
    options: ['技术', '产品', '运营', '公告'].map((c) => ({ label: c, value: c })),
  }),
  textField('summary', '摘要', { kind: 'longtext', hidden: true }),
  textField('content', '正文', {
    kind: 'longtext',
    hidden: true,
    formOptions: { props: { rows: 6 } },
  }),
  textField('cover', '封面图', { kind: 'image', hidden: true }),
  tagField('tags', '标签', [
    { label: '前端', value: '前端', color: 'geekblue' },
    { label: '工程化', value: '工程化', color: 'purple' },
    { label: 'Vue', value: 'Vue', color: 'green' },
    { label: 'TypeScript', value: 'TypeScript', color: 'blue' },
    { label: '团队分享', value: '团队分享', color: 'orange' },
  ]),
  textField('viewCount', '浏览量', { kind: 'number', hidden: true }),
  textField('likeCount', '点赞', { kind: 'number', hidden: true }),
  boolField('isTop', '置顶'),
  textField('status', '发布状态', {
    kind: 'status',
    width: 100,
    options: [
      { label: '草稿', value: 'draft' },
      { label: '已发布', value: 'published', color: 'green' },
      { label: '已归档', value: 'archived' },
    ],
  }),
  textField('publishedAt', '发布时间', { kind: 'datetime', editable: false, hidden: true }),
  createdAtField(),
] as const

export type ArticleRow = RowFromFields<typeof articlesFields>

export const articlesModel = {
  key: 'articles',
  rowKey: 'id',
  fields: [...articlesFields],
  permissions: ['add', 'edit', 'delete'],
} satisfies ModelDef

export const articlesApi = createModelApi<ArticleRow>('/articles')
