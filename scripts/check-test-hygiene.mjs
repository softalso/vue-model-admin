#!/usr/bin/env node
/**
 * 测试卫生检查（T07）：拦截会让用例静默失效的写法。
 *
 * 规则：
 * 1. 禁止 `.only`：`it.only` / `describe.only` / `test.only` / `context.only`；
 * 2. `skip` / `fails` / `todo` 必须带追踪编号（`#123`、`T08`、`CQ-08`）或链接，
 *    允许写在同一行或前两行内（注释里说明阻塞原因）。
 *
 * 用法：
 *   node scripts/check-test-hygiene.mjs           # 默认扫 tests/
 *   node scripts/check-test-hygiene.mjs tests     # 指定目录
 *
 * 违规输出 `<file>:<line> <reason>`，有违规时退出码为 1。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const targets = process.argv.slice(2)
const roots = (targets.length ? targets : ['tests']).map((dir) => resolve(dir))

/** 需要扫描的用例文件 */
const SPEC = /\.spec\.[cm]?[jt]sx?$/
/** 追踪编号：issue 号、任务号（T08）、缺陷编号（CQ-08）或链接 */
const TRACE = /(#\d+|T\d{2}|CQ-\d+|https?:\/\/)/
const ONLY = /\b(?:it|test|describe|context|suite)\s*\.\s*only\s*\(/
const PENDING = /\b(?:it|test|describe|context|suite)\s*\.\s*(?:skip|fails|todo)\s*\(/
/** skip/fails/todo 允许从当前行往上找几行内的注释作为追踪依据 */
const TRACE_LOOKBACK = 2

/** 递归收集 spec 文件 */
function collect(dir) {
  const files = []
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules') continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) files.push(...collect(full))
    else if (SPEC.test(entry)) files.push(full)
  }
  return files
}

const violations = []

for (const root of roots) {
  let files
  try {
    files = collect(root)
  } catch {
    console.error(`[test-hygiene] 目录不存在：${root}`)
    process.exit(2)
  }

  for (const file of files) {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/)
    lines.forEach((line, index) => {
      const where = `${relative(process.cwd(), file)}:${index + 1}`

      if (ONLY.test(line)) {
        violations.push(`${where} 禁止提交 .only（会让其余用例静默跳过）`)
        return
      }

      if (PENDING.test(line)) {
        const context = lines.slice(Math.max(0, index - TRACE_LOOKBACK), index + 1).join('\n')
        if (!TRACE.test(context)) {
          violations.push(`${where} skip/fails/todo 缺少追踪编号（issue 链接或 Txx / CQ-xx）`)
        }
      }
    })
  }
}

if (violations.length) {
  console.error(`[test-hygiene] 发现 ${violations.length} 处违规：`)
  for (const item of violations) console.error(`  ${item}`)
  process.exit(1)
}

console.log('[test-hygiene] 通过：无 .only，skip/fails/todo 均带追踪编号')
