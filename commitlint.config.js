/**
 * Commitlint —— Git 提交信息规范（Conventional Commits）。
 * 格式：type(scope): subject
 *   feat / fix / docs / style / refactor / perf / test / build / ci / chore / revert
 * 例：feat(router): 新增首页路由  /  fix(style): 修正按钮对齐
 */
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'feat',
        'fix',
        'docs',
        'style',
        'refactor',
        'perf',
        'test',
        'build',
        'ci',
        'chore',
        'revert',
        'wip',
      ],
    ],
    'subject-empty': [2, 'never'],
    'type-empty': [2, 'never'],
  },
}
