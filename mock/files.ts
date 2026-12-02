/**
 * mock 文件上传/下载（与 src/components/pro-controls/uploadValue.ts 的文件字段契约对齐）。
 *
 * - POST /api/files：接收 multipart/form-data（字段名 file），真实字节流 → 落盘
 *   mock/data/uploads/<hash>.<ext>，返回 { url, name, size, ext }（url 即 GET 地址）。
 * - GET  /api/files/:name：回吐落盘字节流，Content-Type 按扩展名映射。
 *
 * 设计要点：
 * - 不引入 multipart 解析库：手按 boundary 切（mock 用，只处理单文件 + 若干文本字段足够；
 *   真实后端对接时换正式实现，契约不变）。
 * - 文件名以内容 hash 命名（同文件幂等覆盖），避免重名/路径穿越。
 * - 上传产物目录 mock/data/uploads/** 进 .gitignore（与「忽略 mock 运行时落盘数据」一致）。
 *
 * 环境变量（测试用，dev 不设时行为不变）：
 * - `MOCK_UPLOAD_DIR`：上传目录直接覆盖
 * - `MOCK_DATA_DIR`：未设 MOCK_UPLOAD_DIR 时，上传目录跟随为 `<MOCK_DATA_DIR>/uploads`，
 *   保证只设一个数据目录即可让上传契约不落进仓库
 *
 * 注意：本模块在加载期读取环境变量，测试需在动态 `import()` 之前设置。
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { IncomingMessage } from 'node:http'

/** 上传目录：MOCK_UPLOAD_DIR > MOCK_DATA_DIR/uploads > mock/data/uploads */
function resolveUploadDir(): string {
  const override = process.env.MOCK_UPLOAD_DIR?.trim()
  if (override) return resolve(override)
  const dataDir = process.env.MOCK_DATA_DIR?.trim()
  if (dataDir) return resolve(dataDir, 'uploads')
  return fileURLToPath(new URL('./data/uploads/', import.meta.url))
}

/** 上传落盘根目录（默认 mock/data/uploads/） */
export const UPLOAD_DIR = resolveUploadDir()

/** 扩展名 → Content-Type（预览/下载回它。未知类型回 application/octet-stream） */
const MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.zip': 'application/zip',
  '.rar': 'application/vnd.rar',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
}

export function mimeOf(name: string): string {
  const ext = extname(name).toLowerCase()
  return MIME[ext] ?? 'application/octet-stream'
}

/** 单文件 + 文本字段的 multipart 解析结果 */
interface MultipartResult {
  /** 上传的文件字节（字段名 file 对应的部分） */
  file?: Buffer
  /** 文件名（含扩展名） */
  filename?: string
  /** 其余文本字段（url 未提供时忽略） */
  fields: Record<string, string>
}

/**
 * 手解 multipart/form-data：只关心「name=file 的那个文件」，其余按文本字段收集。
 * 不处理分块 transfer-encoding / 多文件（antd Upload 单文件上传即够；
 * fileList 的多个文件是多次 POST 拼出来的，契约仍是单文件一次）。
 */
export function parseMultipart(req: IncomingMessage): Promise<MultipartResult> {
  return new Promise((resolve, reject) => {
    const contentTypeHeader = req.headers['content-type'] ?? ''
    const boundaryMatch = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentTypeHeader)
    if (!boundaryMatch) {
      reject(new Error('multipart 缺少 boundary'))
      return
    }
    const boundary = `--${boundaryMatch[1] ?? boundaryMatch[2]}`

    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      try {
        resolve(parseMultipartBody(Buffer.concat(chunks), boundary))
      } catch (e) {
        reject(e)
      }
    })
    req.on('error', reject)
  })
}

/** 按边界切分并提取（纯同步，读 Buffer） */
function parseMultipartBody(body: Buffer, boundary: string): MultipartResult {
  const result: MultipartResult = { fields: {} }
  const parts = splitByBoundary(body, boundary)
  for (const part of parts) {
    const headerEnd = part.indexOf('\r\n\r\n')
    if (headerEnd === -1) continue
    const headers = part.subarray(0, headerEnd).toString('utf8')
    const content = part.subarray(headerEnd + 4)

    const nameMatch = /name="([^"]+)"/.exec(headers)
    if (!nameMatch) continue
    const fieldName = nameMatch[1]

    const filenameMatch = /\bfilename="([^"]*)"/.exec(headers)
    if (fieldName === 'file' && filenameMatch) {
      result.file = content
      result.filename = filenameMatch[1] || undefined
    } else if (!filenameMatch) {
      result.fields[fieldName] = content.toString('utf8')
    }
  }
  return result
}

/** 按 boundary 把 body 切成若干 part（去掉首末分隔符与 CRLF 前缀后缀） */
function splitByBoundary(body: Buffer, boundary: string): Buffer[] {
  const parts: Buffer[] = []
  let cursor = 0
  while (true) {
    const start = body.indexOf(boundary, cursor)
    if (start === -1) break
    const sliceStart = start + boundary.length
    // 跳过紧随的 CRLF（或结束标记 "--"）
    let next = body.indexOf(boundary, sliceStart)
    if (next === -1) {
      // 最后一段到 body 尾，可能有结尾 "--"
      next = body.length
    }
    let partBody = body.subarray(sliceStart, next)
    // 头尾各可能带 CRLF；结尾 "----" 前缀也要剥离
    if (partBody.length >= 2 && partBody[0] === 0x0d && partBody[1] === 0x0a) {
      partBody = partBody.subarray(2)
    }
    if (partBody.length >= 2) {
      const tail = partBody.length - 2
      // CRLF 顺序是 \r\n（0x0d 0x0a）；写反会匹配不到，文件尾残留 2 字节 CRLF
      if (partBody[tail] === 0x0d && partBody[tail + 1] === 0x0a) {
        partBody = partBody.subarray(0, tail)
      }
    }
    // 结尾部分若是 "--"（收尾标记）则跳过
    if (partBody.length === 2 && partBody.toString() === '--') {
      cursor = next
      continue
    }
    if (partBody.length > 0 && partBody.toString() !== '--') parts.push(partBody)
    cursor = next
  }
  return parts
}

/** 安全文件名：只保留 base 名（防路径穿越），mock 用可接受不落元数据表 */
function safeBase(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'file'
  return base.replace(/[^\w.\-一-龥]/g, '_')
}

/**
 * POST 落盘：返回前端要存的 url 与元数据。
 * 文件名 = sha1(内容) + 原扩展名，避免重名且天然防穿越。
 */
export async function saveUpload(
  file: Buffer,
  originalName: string,
): Promise<{ url: string; name: string; size: number; ext: string }> {
  const ext = extname(originalName) || '.bin'
  const hash = createHash('sha1').update(file).digest('hex').slice(0, 16)
  const filename = `${hash}${ext}`
  mkdirSync(UPLOAD_DIR, { recursive: true })
  await writeFile(join(UPLOAD_DIR, filename), file)
  return {
    url: `/api/files/${filename}`,
    name: safeBase(originalName),
    size: file.length,
    ext: ext.slice(1),
  }
}

/** 不存在则 404（供 GET 路由判断） */
export async function loadUpload(name: string): Promise<Buffer | undefined> {
  const safe = safeBase(name)
  const filePath = join(UPLOAD_DIR, safe)
  if (!existsSync(filePath)) return undefined
  return readFile(filePath)
}

/** 写一个测试占位：确认 UPLOAD_DIR 可创建且可落盘（模块加载期不执行，避免副作用） */
export function ensureUploadDir(): void {
  mkdirSync(UPLOAD_DIR, { recursive: true })
}
