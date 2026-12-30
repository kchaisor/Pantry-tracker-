import { createHash } from 'node:crypto'
import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(__dirname, '..')

const tessDest = path.join(root, 'public', 'vendor', 'tesseract')
await mkdir(tessDest, { recursive: true })
await cp(
  path.join(root, 'node_modules', 'tesseract.js', 'dist', 'worker.min.js'),
  path.join(tessDest, 'worker.min.js'),
)
await cp(path.join(root, 'node_modules', 'tesseract.js-core'), tessDest, { recursive: true })

const ppDest = path.join(root, 'public', 'vendor', 'ppocr')
await mkdir(ppDest, { recursive: true })

const onnxDist = path.join(root, 'node_modules', 'onnxruntime-web', 'dist')
await cp(path.join(onnxDist, 'ort.wasm.min.mjs'), path.join(ppDest, 'ort.wasm.min.mjs'))
await cp(path.join(onnxDist, 'ort-wasm-simd-threaded.wasm'), path.join(ppDest, 'ort-wasm-simd-threaded.wasm'))
await cp(path.join(onnxDist, 'ort-wasm-simd-threaded.mjs'), path.join(ppDest, 'ort-wasm-simd-threaded.mjs'))

const modelPath = path.join(ppDest, 'ch_PP-OCRv3_rec_infer.onnx')
const keysPath = path.join(ppDest, 'rec-keys.json')

const PP_OCR_MODEL_URL =
  'https://github.com/Kazuhito00/PaddleOCR-ONNX-Sample/raw/507132aeab35c62336bf0153c21c40c6e9e4c68e/ppocr_onnx/model/rec_model/ch_PP-OCRv3_rec_infer.onnx'
const PPOCR_KEYS_URL =
  'https://raw.githubusercontent.com/PaddlePaddle/PaddleOCR/release/2.7/ppocr/utils/ppocr_keys_v1.txt'
const TESS_LANG_URL =
  'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'
const expectedHashes = JSON.parse(
  await readFile(path.join(root, 'src', 'lib', 'ocrAssetHashes.json'), 'utf8'),
)

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex')
}

async function assertHash(filePath, relative) {
  const expected = expectedHashes[relative]
  if (!expected) throw new Error(`Missing OCR hash for ${relative}`)
  const actual = sha256(await readFile(filePath))
  if (actual !== expected) throw new Error(`OCR asset hash mismatch for ${relative}`)
}

async function ensureFile(dest, url) {
  try {
    await readFile(dest)
    return
  } catch {
    /* download */
  }
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Download failed ${url}: ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  await writeFile(dest, buf)
}

await ensureFile(modelPath, PP_OCR_MODEL_URL)
await ensureFile(path.join(tessDest, 'eng.traineddata.gz'), TESS_LANG_URL)

try {
  await readFile(keysPath)
} catch {
  const res = await fetch(PPOCR_KEYS_URL)
  if (!res.ok) throw new Error(`Download failed ${PPOCR_KEYS_URL}: ${res.status}`)
  const text = await res.text()
  await writeFile(keysPath, JSON.stringify({ character: text.replace(/\r\n/g, '\n').trimEnd() }))
}

for (const dir of ['vendor/ppocr', 'vendor/tesseract']) {
  const abs = path.join(root, 'public', dir)
  for (const name of await readdir(abs)) {
    await assertHash(path.join(abs, name), `${dir}/${name}`)
  }
}
for (const relative of Object.keys(expectedHashes)) {
  await readFile(path.join(root, 'public', relative))
}
