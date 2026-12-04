#!/usr/bin/env node
/**
 * Diff 覆盖率检查（T17）：只统计本次变更新增 / 修改的可执行行，覆盖率不足即阻断。
 *
 * 口径：
 * - 只认 `coverage/coverage-final.json` 中登记的可执行行，注释、空行、纯类型行不算分母；
 * - 文件范围与 `vitest.config.ts` 的 coverage.include 一致（api / composables / models /
 *   components / modules / stores），其余（main.ts、router、locales、views）不测量也不要求；
 * - 忽略类型与再导出文件，与 coverage.exclude 严格对齐（`src/api/types.ts`、
 *   `src/api/core/types.ts`、`src/components/**\/types.ts`、`src/models/index.ts`、`*.d.ts`）；
 *   注意 `src/models/types.ts` 含运行时常量，未被排除，仍需统计；
 * - 新增文件若未进入覆盖率报告，视为全部新增代码未覆盖。
 *
 * 用法：
 *   node scripts/check-diff-coverage.mjs                 # 默认对比 origin/main / origin/master / HEAD^
 *   node scripts/check-diff-coverage.mjs --base=origin/dev
 *   node scripts/check-diff-coverage.mjs --threshold=80  # 默认 80
 *
 * 退出码：0 达标或无可统计变更；1 低于阈值；2 环境异常（缺覆盖率报告 / 基准不可用）。
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'

/** 与 vitest.config.ts coverage.include 对齐的被测目录 */
const MEASURED_PREFIXES = [
  'src/api/',
  'src/composables/',
  'src/models/',
  'src/components/',
  'src/modules/',
  'src/stores/',
]
/** 与 vitest.config.ts coverage.exclude 对齐的忽略规则：纯类型 / 纯再导出 */
const IGNORED = [
  /\.d\.ts$/,
  /^src\/api\/types\.ts$/,
  /^src\/api\/core\/types\.ts$/,
  /^src\/components\/.+\/types\.ts$/,
  /^src\/models\/index\.ts$/,
]

const args = process.argv.slice(2)
const argValue = (name, fallback) => {
  const hit = args.find((item) => item.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : fallback
}

const threshold = Number(argValue('threshold', '80'))
const baseArg = argValue('base', '')
const coverageFile = resolve('coverage/coverage-final.json')

if (!existsSync(coverageFile)) {
  console.error('[diff-coverage] 缺少 coverage/coverage-final.json，请先执行 pnpm test:coverage')
  process.exit(2)
}

const git = (gitArgs) =>
  execFileSync('git', gitArgs, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

let root
try {
  root = git(['rev-parse', '--show-toplevel']).trim()
} catch {
  console.error('[diff-coverage] 当前目录不是 git 仓库')
  process.exit(2)
}

/** 选取比较基准：显式参数 > 约定分支 > 上一个提交 */
function resolveBase() {
  if (baseArg) return baseArg
  for (const candidate of ['origin/main', 'origin/master', 'HEAD^']) {
    try {
      git(['rev-parse', '--verify', '--quiet', `${candidate}^{commit}`])
      return candidate
    } catch {
      // 换下一个候选
    }
  }
  return ''
}

const base = resolveBase()
if (!base) {
  console.error('[diff-coverage] 找不到比较基准，请用 --base 指定')
  process.exit(2)
}

/** 覆盖率报告 → 每行命中次数；未登记的行不是可执行行 */
function readLineHits(file) {
  const data = JSON.parse(readFileSync(file, 'utf8'))
  const result = new Map()
  for (const [absPath, entry] of Object.entries(data)) {
    const rel = relative(root, absPath).split('\\').join('/')
    const lineHits = new Map()
    if (entry.l && Object.keys(entry.l).length) {
      for (const [line, hits] of Object.entries(entry.l)) lineHits.set(Number(line), hits)
    } else {
      for (const [id, statement] of Object.entries(entry.statementMap || {})) {
        const line = statement.start.line
        lineHits.set(line, Math.max(lineHits.get(line) || 0, entry.s?.[id] || 0))
      }
    }
    result.set(rel, lineHits)
  }
  return result
}

const measured = (file) => MEASURED_PREFIXES.some((prefix) => file.startsWith(prefix))
const ignored = (file) => IGNORED.some((pattern) => pattern.test(file))

/** 解析 git diff，收集新文件版本的新增行号（含未提交的工作区改动） */
function readAddedLines() {
  let diff
  try {
    diff = git(['diff', '--unified=0', '--no-color', '--diff-filter=ACMR', base, '--'])
  } catch {
    console.error(`[diff-coverage] 无法对比基准 ${base}`)
    process.exit(2)
  }

  const files = new Map()
  let current = null
  let pending = 0
  for (const line of diff.split(/\r?\n/)) {
    if (line.startsWith('+++ ')) {
      const path = line.slice(4).replace(/^b\//, '')
      current = path === '/dev/null' ? null : path
      if (current) files.set(current, new Set())
      pending = 0
      continue
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(line)
    if (hunk) {
      pending = Number(hunk[1])
      continue
    }
    if (!current || !line.startsWith('+')) continue
    // +++ 已在上文处理；这里只可能是新增内容
    files.get(current)?.add(pending)
    pending++
  }
  return files
}

/** 新增文件不在报告里时，空行与整行注释不算分母 */
const isCodeLine = (line) => {
  const text = line.trim()
  return text !== '' && !text.startsWith('//') && !text.startsWith('/*') && !text.startsWith('*')
}

const lineHitsByFile = readLineHits(coverageFile)
const added = readAddedLines()

let total = 0
let covered = 0
const failures = []
const details = []

for (const [file, lines] of added) {
  if (!measured(file) || ignored(file) || !lines.size) continue

  const hits = lineHitsByFile.get(file)
  const uncovered = []
  let fileTotal = 0
  let fileCovered = 0

  if (hits) {
    // 只把报告里登记的行算进分母：注释 / 空行 / 纯类型行天然不在其中
    for (const line of lines) {
      if (!hits.has(line)) continue
      fileTotal++
      if (hits.get(line) > 0) fileCovered++
      else uncovered.push(line)
    }
  } else {
    const diff = git(['diff', '--unified=0', '--no-color', base, '--', file])
    const addedText = diff
      .split(/\r?\n/)
      .filter((line) => line.startsWith('+') && !line.startsWith('+++'))
      .map((line) => line.slice(1))
      .filter(isCodeLine)
    fileTotal = addedText.length
    uncovered.push(...lines)
  }

  if (!fileTotal) continue
  total += fileTotal
  covered += fileCovered
  details.push(`  ${file}: ${fileCovered}/${fileTotal}`)
  if (uncovered.length) failures.push(`${file}:${compress(uncovered)}`)
}

/** 把行号压缩成 1-3,5,8-9 形式 */
function compress(lines) {
  const sorted = [...lines].sort((a, b) => a - b)
  const parts = []
  let start = sorted[0]
  let prev = sorted[0]
  for (const line of sorted.slice(1)) {
    if (line === prev + 1) {
      prev = line
      continue
    }
    parts.push(start === prev ? `${start}` : `${start}-${prev}`)
    start = line
    prev = line
  }
  if (start !== undefined) parts.push(start === prev ? `${start}` : `${start}-${prev}`)
  return parts.join(',')
}

if (!total) {
  console.log(`[diff-coverage] 基准 ${base} 下没有可统计的变更代码，跳过`)
  process.exit(0)
}

const pct = (100 * covered) / total
console.log(`[diff-coverage] 基准 ${base}，阈值 ${threshold}%`)
console.log(details.join('\n'))
console.log(`[diff-coverage] 新增代码行覆盖：${covered}/${total} = ${pct.toFixed(2)}%`)

if (pct < threshold) {
  console.error('[diff-coverage] 覆盖率不足，未覆盖行：')
  for (const item of failures) console.error(`  ${item}`)
  process.exit(1)
}
console.log('[diff-coverage] 通过')
