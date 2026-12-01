#!/usr/bin/env node
/**
 * 用例有效性巡检（T22）
 *
 * 一条命令产出阶段 4 需要的全部指标：
 * 1. 耗时 Top 10：来自 vitest JSON reporter 的逐条用例耗时；
 * 2. flaky 列表：只对带 `@flaky-watch` 标记的用例做多轮执行，比对通过/失败结果；
 * 3. 零覆盖文件：读取 `coverage/coverage-final.json`，行覆盖为 0 的被测文件；
 * 4. 重复断言候选：同一 spec 文件内出现相同断言文本的行；
 * 5. Markdown 片段：指标表 + 异常清单 + 处置建议，便于粘贴进月度报告。
 *
 * 用法：
 *   node scripts/test-audit.mjs                      # 完整巡检，Markdown 输出到 stdout
 *   node scripts/test-audit.mjs --out=report.md      # 同时写入文件
 *   node scripts/test-audit.mjs --month=2026-12      # 指定报告月份（默认当前月）
 *   node scripts/test-audit.mjs --flaky-rounds=3     # @flaky-watch 用例多轮次数（默认 3）
 *   node scripts/test-audit.mjs --redundancy-threshold=5 --flaky-threshold=1
 *
 * 退出码：
 *   0  巡检完成，指标在阈值内；
 *   1  发现严重异常（flaky 率或冗余率超阈值，或本轮存在失败用例）；
 *   2  环境异常（找不到 vitest / 用例无法产出报告），此时不产出结论。
 *
 * 说明：本脚本不进 CI 必过门禁；退出码仅用于人工巡检判断。
 */
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'

const root = process.cwd()
const args = process.argv.slice(2)
const argValue = (name, fallback) => {
  const hit = args.find((item) => item.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : fallback
}

const flakyRounds = Math.max(2, Number(argValue('flaky-rounds', '3')) || 3)
const redundancyThreshold = Number(argValue('redundancy-threshold', '5'))
const flakyThreshold = Number(argValue('flaky-threshold', '1'))
const outFile = argValue('out', '')
const month = argValue('month', new Date().toISOString().slice(0, 7))

const vitestCli = resolve(root, 'node_modules/vitest/vitest.mjs')
const coverageFile = resolve(root, 'coverage/coverage-final.json')
const SPEC = /\.spec\.[cm]?[jt]sx?$/
const WATCH_TAG = '@flaky-watch'

if (!existsSync(vitestCli)) {
  console.error('[test-audit] 找不到 node_modules/vitest/vitest.mjs，请先安装依赖')
  process.exit(2)
}

const workDir = mkdtempSync(join(tmpdir(), 'test-audit-'))

/** 执行一次 vitest，返回 { code, json } */
function runVitest(label, extraArgs) {
  const jsonPath = join(workDir, `run-${label}.json`)
  const result = spawnSync(
    process.execPath,
    [
      vitestCli,
      'run',
      ...extraArgs,
      '--reporter=default',
      '--reporter=json',
      `--outputFile.json=${jsonPath}`,
    ],
    { cwd: root, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 },
  )
  if (!existsSync(jsonPath)) {
    if (result.stderr) console.error(result.stderr.slice(-4000))
    return { code: result.status ?? 1, json: null }
  }
  return { code: result.status ?? 0, json: JSON.parse(readFileSync(jsonPath, 'utf8')) }
}

/** 展开 JSON reporter 的用例列表 */
function collectTests(report) {
  const tests = []
  for (const suite of report.testResults || []) {
    const file = relative(root, suite.name).split('\\').join('/')
    for (const item of suite.assertionResults || []) {
      tests.push({
        file,
        fullName: item.fullName,
        status: item.status,
        duration: Number(item.duration) || 0,
        tags: item.tags || [],
      })
    }
  }
  return tests
}

/** 零覆盖文件：按 coverage-final.json 的行命中统计 */
function readZeroCoverage() {
  if (!existsSync(coverageFile)) return null
  const data = JSON.parse(readFileSync(coverageFile, 'utf8'))
  const files = []
  for (const [absPath, entry] of Object.entries(data)) {
    const lineHits = entry.l && Object.keys(entry.l).length ? Object.values(entry.l) : []
    if (!lineHits.length) continue
    const covered = lineHits.filter((hit) => hit > 0).length
    if (covered === 0) {
      files.push(relative(root, absPath).split('\\').join('/'))
    }
  }
  return files.sort()
}

/** 递归收集 spec 文件 */
function collectSpecs(dir) {
  const files = []
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules') continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) files.push(...collectSpecs(full))
    else if (SPEC.test(entry)) files.push(full)
  }
  return files
}

/**
 * 重复断言统计。
 *
 * 口径（对齐路线图 §6.3「同函数、同分支、同断言」）：
 * - 候选：同一 spec 文件内相同断言文本出现 2 次及以上（任务要求的「同文件同断言文本」）；
 * - 真实重复：候选进一步要求落在同一个 it/test 用例块内（同一执行路径），
 *   跨用例重复通常是不同输入的场景化断言，不计入冗余率。
 */
function readDuplicateAssertions() {
  const specsDir = resolve(root, 'tests')
  if (!existsSync(specsDir)) {
    return { total: 0, trueDuplicates: 0, candidateGroups: [], trueGroups: [], candidates: 0 }
  }

  const candidateGroups = []
  const trueGroups = []
  let total = 0
  let trueDuplicates = 0
  let candidates = 0
  const TEST_BLOCK = /\b(?:it|test|specify)(?:\.[a-zA-Z]+)?\s*\(/

  for (const file of collectSpecs(specsDir)) {
    const rel = relative(root, file).split('\\').join('/')
    const lines = readFileSync(file, 'utf8').split(/\r?\n/)
    const byText = new Map()
    const byBlock = new Map()
    let blockId = 0

    lines.forEach((line, index) => {
      if (TEST_BLOCK.test(line)) blockId = index + 1
      const matches = line.match(/\bexpect\s*\(/g)
      if (!matches) return
      total += matches.length
      const text = line.trim().replace(/\s+/g, ' ').replace(/;+$/, '')
      const record = byText.get(text) || { text, lines: [] }
      record.lines.push(index + 1)
      byText.set(text, record)

      const blockKey = `${blockId}::${text}`
      const blockRecord = byBlock.get(blockKey) || { blockId, text, lines: [] }
      blockRecord.lines.push(index + 1)
      byBlock.set(blockKey, blockRecord)
    })

    for (const record of byText.values()) {
      if (record.lines.length < 2) continue
      candidates += record.lines.length - 1
      candidateGroups.push({ file: rel, text: record.text, lines: record.lines })
    }
    for (const record of byBlock.values()) {
      if (record.lines.length < 2) continue
      trueDuplicates += record.lines.length - 1
      trueGroups.push({ file: rel, text: record.text, lines: record.lines })
    }
  }

  candidateGroups.sort((a, b) => b.lines.length - a.lines.length)
  trueGroups.sort((a, b) => b.lines.length - a.lines.length)
  return { total, trueDuplicates, candidateGroups, trueGroups, candidates }
}

/** 多轮执行 @flaky-watch 用例，返回结果不一致的用例 */
function detectFlaky(watchTests) {
  const files = [...new Set(watchTests.map((test) => test.file))]
  if (!files.length) return { rounds: 0, flaky: [] }

  const history = new Map()
  const record = (tests) => {
    for (const test of tests) {
      if (!watchTests.some((watch) => watch.file === test.file && watch.fullName === test.fullName))
        continue
      const key = `${test.file} :: ${test.fullName}`
      const set = history.get(key) || new Set()
      set.add(test.status)
      history.set(key, set)
    }
  }

  // 首轮复用完整巡检结果
  record(watchTests)

  for (let round = 2; round <= flakyRounds; round++) {
    const { json } = runVitest(`flaky-${round}`, files)
    if (!json) continue
    record(collectTests(json))
  }

  const flaky = []
  for (const [key, statuses] of history) {
    const outcome = new Set(
      [...statuses].filter((status) => status === 'passed' || status === 'failed'),
    )
    if (outcome.size > 1) flaky.push({ key, statuses: [...statuses].join(' / ') })
  }
  return { rounds: flakyRounds, flaky }
}

const fmt = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms.toFixed(1)}ms`)
const pct = (value) => `${value.toFixed(2)}%`

// ---- 1. 完整巡检（覆盖率 + JSON 报告）----
console.log('[test-audit] 执行用例并采集覆盖率，请稍候…')
const auditRun = runVitest('main', ['--coverage'])
if (!auditRun.json) {
  console.error('[test-audit] 用例未能产出 JSON 报告，巡检中止')
  rmSync(workDir, { recursive: true, force: true })
  process.exit(2)
}

const tests = collectTests(auditRun.json)
const totalTests = auditRun.json.numTotalTests ?? tests.length
const passed =
  auditRun.json.numPassedTests ?? tests.filter((item) => item.status === 'passed').length
const failed = auditRun.json.numFailedTests ?? 0
const pending = auditRun.json.numPendingTests ?? 0
const totalDuration = tests.reduce((sum, test) => sum + test.duration, 0)

// ---- 2. 耗时 Top 10 ----
const slowest = [...tests].sort((a, b) => b.duration - a.duration).slice(0, 10)

// ---- 3. flaky ----
const watchTests = tests.filter(
  (test) => test.tags.includes(WATCH_TAG) || test.fullName.includes(WATCH_TAG),
)
const flaky = detectFlaky(watchTests)
const flakyRate = totalTests ? (flaky.flaky.length / totalTests) * 100 : 0

// ---- 4. 零覆盖 ----
const zeroCoverage = readZeroCoverage()

// ---- 5. 重复断言 ----
const duplicates = readDuplicateAssertions()
const redundancyRate = duplicates.total ? (duplicates.trueDuplicates / duplicates.total) * 100 : 0

const redundancyOk = redundancyRate <= redundancyThreshold
const flakyOk = flakyRate <= flakyThreshold
const failedOk = failed === 0

// ---- 6. 生成 Markdown ----
const lines = []
const push = (line = '') => lines.push(line)

push(`# 用例有效性巡检报告（${month}）`)
push()
push(`- 执行时间：${new Date().toLocaleString('zh-CN', { hour12: false })}`)
push('- 巡检命令：`node scripts/test-audit.mjs`')
push('- 数据来源：vitest unit + components + integration（含 coverage）')
push()
push('## 一、指标表')
push()
push('| 指标 | 数值 | 健康阈值 | 结论 |')
push('| --- | --- | --- | --- |')
push(`| 用例总数 | ${totalTests} | — | — |`)
push(
  `| 通过 / 失败 / 跳过 | ${passed} / ${failed} / ${pending} | 失败 0 | ${failedOk ? '达标' : '未达标'} |`,
)
push(`| 用例耗时合计 | ${fmt(totalDuration)} | 单元 ≤ 5 分钟，集成 ≤ 8 分钟 | — |`)
push(
  `| 冗余率（同一用例块内重复断言） | ${pct(redundancyRate)} | ≤ ${redundancyThreshold}% | ${redundancyOk ? '达标' : '超标'} |`,
)
push(
  `| Flaky 率 | ${pct(flakyRate)}（样本 ${watchTests.length}，${flaky.rounds} 轮） | ≤ ${flakyThreshold}% | ${flakyOk ? '达标' : '超标'} |`,
)
push(
  `| 零覆盖文件 | ${zeroCoverage ? zeroCoverage.length : '缺少覆盖率报告'} | 0 | ${zeroCoverage && zeroCoverage.length === 0 ? '达标' : '待清理'} |`,
)
push(
  `| 重复断言候选（跨用例同文本） | ${duplicates.candidateGroups.length} 组；其中同用例块 ${duplicates.trueDuplicates} 行计入冗余率 | — | — |`,
)
push()
push('## 二、异常清单')
push()
push('### 2.1 耗时 Top 10')
push()
if (slowest.length) {
  push('| # | 文件 | 用例 | 耗时 |')
  push('| --- | --- | --- | --- |')
  slowest.forEach((test, index) => {
    push(`| ${index + 1} | ${test.file} | ${test.fullName} | ${fmt(test.duration)} |`)
  })
} else {
  push('_无用例数据_')
}
push()
push('### 2.2 Flaky 列表')
push()
if (!watchTests.length) {
  push(
    `_未发现带 \`${WATCH_TAG}\` 标记的用例；按约定只对标记用例做多轮执行，本轮 flaky 率按 0 统计。_`,
  )
} else if (!flaky.flaky.length) {
  push(`_${watchTests.length} 条 \`${WATCH_TAG}\` 用例连续 ${flaky.rounds} 轮结果一致。_`)
} else {
  push('| 用例 | 观察到的结果 |')
  push('| --- | --- |')
  for (const item of flaky.flaky) push(`| ${item.key} | ${item.statuses} |`)
}
push()
push('### 2.3 零覆盖文件')
push()
if (!zeroCoverage) {
  push('_缺少 `coverage/coverage-final.json`，无法统计；请确认巡检命令带 `--coverage`。_')
} else if (!zeroCoverage.length) {
  push('_无零覆盖文件。_')
} else {
  for (const file of zeroCoverage) push(`- ${file}`)
}
push()
push('### 2.4 重复断言候选（同文件同断言文本）')
push()
push('_候选需人工确认：跨用例的相同断言多为不同输入的场景化断言，不计入冗余率。_')
push()
if (!duplicates.candidateGroups.length) {
  push('_未发现同文件重复断言。_')
} else {
  push('| 文件 | 次数 | 断言 | 行号 |')
  push('| --- | --- | --- | --- |')
  for (const group of duplicates.candidateGroups.slice(0, 20)) {
    push(
      `| ${group.file} | ${group.lines.length} | \`${group.text.replace(/\|/g, '\\|')}\` | ${group.lines.join(', ')} |`,
    )
  }
  if (duplicates.candidateGroups.length > 20) {
    push(`\n_仅展示前 20 组，共 ${duplicates.candidateGroups.length} 组。_`)
  }
}
push()
push('### 2.5 同用例块重复断言（计入冗余率）')
push()
if (!duplicates.trueGroups.length) {
  push('_无用例块内的重复断言。_')
} else {
  push('| 文件 | 次数 | 断言 | 行号 |')
  push('| --- | --- | --- | --- |')
  for (const group of duplicates.trueGroups) {
    push(
      `| ${group.file} | ${group.lines.length} | \`${group.text.replace(/\|/g, '\\|')}\` | ${group.lines.join(', ')} |`,
    )
  }
}
push()
push('## 三、处置建议')
push()
const suggestions = []
if (!failedOk)
  suggestions.push(
    `- 本轮有 ${failed} 条失败用例，先定位失败原因，修复后再执行巡检，避免把失败混入 flaky。`,
  )
if (!redundancyOk)
  suggestions.push(
    `- 冗余率 ${pct(redundancyRate)} 超过 ${redundancyThreshold}%，按 2.5 列表合并同执行路径的重复断言（保留最贴近业务语义的一条）。`,
  )
if (!flakyOk)
  suggestions.push(
    `- Flaky 率 ${pct(flakyRate)} 超过 ${flakyThreshold}%，对 2.2 列表逐条改造（去真实时间/随机/顺序依赖）。`,
  )
if (zeroCoverage && zeroCoverage.length)
  suggestions.push(
    `- ${zeroCoverage.length} 个零覆盖文件：确认是否为纯类型/再导出（应加入 exclude），否则补最小用例。`,
  )
else if (duplicates.trueDuplicates)
  suggestions.push(
    `- 冗余率 ${pct(redundancyRate)} 在阈值内；2.5 的 ${duplicates.trueDuplicates} 行同块重复断言需人工确认，若同一执行步骤重复断言则保留其一。`,
  )
if (!suggestions.length)
  suggestions.push('- 指标均在阈值内，保持当前用例集，按月度复跑并比对趋势。')
suggestions.push('- 删除用例前先确认被测代码已废弃；无法确定时保留并标注跟踪编号。')
push(...suggestions)
push()

const markdown = lines.join('\n')
console.log('')
console.log(markdown)

if (outFile) {
  const target = resolve(root, outFile)
  writeFileSync(target, `${markdown}\n`, 'utf8')
  console.log(`\n[test-audit] 报告已写入 ${relative(root, target)}`)
}

rmSync(workDir, { recursive: true, force: true })

if (!failedOk || !redundancyOk || !flakyOk) {
  console.error(
    `[test-audit] 发现严重异常：失败 ${failed}，冗余率 ${pct(redundancyRate)}，flaky 率 ${pct(flakyRate)}`,
  )
  process.exit(1)
}
console.log('[test-audit] 巡检完成，指标在阈值内')
