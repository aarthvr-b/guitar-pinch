// Puts the MediaPipe WASM and hand model in public/, so the app never needs a CDN.
// Safe to run repeatedly: it only does work when a file is missing or wrong.
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task'
const MODEL_SHA256 = 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1'
// The module build, because the model runs in a module worker.
const WASM_FILES = ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']
// Copied by earlier versions of this script. They would add 14 MB to every build.
const OLD_FILES = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']

const root = fileURLToPath(new URL('..', import.meta.url))
const outDir = join(root, 'public/mediapipe')
const modelPath = join(outDir, 'hand_landmarker.task')
const sha256 = (data) => createHash('sha256').update(data).digest('hex')

await mkdir(outDir, { recursive: true })

for (const file of WASM_FILES) {
  await cp(join(root, 'node_modules/@mediapipe/tasks-vision/wasm', file), join(outDir, file))
}

for (const file of OLD_FILES) await rm(join(outDir, file), { force: true })

const existing = await readFile(modelPath).catch(() => null)
if (!existing || sha256(existing) !== MODEL_SHA256) {
  console.log('Downloading the hand model (7.8 MB)...')
  const response = await fetch(MODEL_URL)
  if (!response.ok) throw new Error(`Model download failed: HTTP ${response.status}`)
  const data = Buffer.from(await response.arrayBuffer())
  if (sha256(data) !== MODEL_SHA256) {
    throw new Error('The hand model does not match the pinned checksum. Google may have replaced it.')
  }
  await writeFile(`${modelPath}.tmp`, data)
  await rename(`${modelPath}.tmp`, modelPath)
}
console.log('MediaPipe assets ready.')
