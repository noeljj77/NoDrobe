/// <reference lib="webworker" />
/**
 * Background removal off the main thread, light enough for a phone (about 350 MB at its peak;
 * iPhones close pages that use much more). Two small models on ONNX Runtime's WebAssembly backend:
 * - U²-Net-p (~5 MB, Apache-2.0): a rough idea of where the garment is;
 * - MobileSAM (~25 MB, MIT): "segment what's at this point", pointed at the garment. It keeps
 *   patterned bedsheets out, and gives four candidate outlines; the best one wins.
 * Models and runtime are served from our own site and kept by the browser after first use.
 * The photo never leaves the phone.
 *
 * One request per worker: it is closed afterwards, which is the only sure way to hand memory back.
 */
import * as ort from 'onnxruntime-web/wasm'
import ortMjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url'
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { chooseOutline, guidePoints, refineMask, resizeMask, shrinkRgb, type MaskCandidate } from './maskTools'

export type WorkerRequest = { rgba: ArrayBuffer; width: number; height: number }
export type WorkerResponse =
  | { type: 'progress'; loaded: number; total: number }
  /** Everything is downloaded; the work on the photo starts. */
  | { type: 'ready' }
  | { type: 'result'; mask: ArrayBuffer }
  | { type: 'error'; message: string }

// Sizes in bytes, for the progress bar (servers don't say when they compress).
const FILES = {
  runtime: { url: ortWasmUrl, size: 14_264_838 },
  finder: { url: '/models/u2netp-v1.onnx', size: 4_574_861 },
  encoder: { url: '/models/mobilesam-encoder-v1.onnx', size: 16_756_243 },
  decoder: { url: '/models/mobilesam-decoder-v1.onnx', size: 8_406_559 },
}
type FileName = keyof typeof FILES
const TOTAL = Object.values(FILES).reduce((sum, f) => sum + f.size, 0)

const post = (message: WorkerResponse, transfer: Transferable[] = []) => (self as DedicatedWorkerGlobalScope).postMessage(message, transfer)

let loaded = 0
async function download(name: FileName): Promise<Uint8Array> {
  const { url, size } = FILES[name]
  const response = await fetch(new URL(url, self.location.origin))
  if (!response.ok || !response.body) throw new Error(`Couldn't download ${name} (${response.status})`)
  const reader = response.body.getReader()
  let bytes = new Uint8Array(size)
  let at = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (at + value.length > bytes.length) {
      const larger = new Uint8Array((at + value.length) * 2)
      larger.set(bytes.subarray(0, at))
      bytes = larger
    }
    bytes.set(value, at)
    at += value.length
    loaded += value.length
    post({ type: 'progress', loaded: Math.min(loaded, TOTAL), total: TOTAL })
  }
  return at === bytes.length ? bytes : bytes.slice(0, at)
}

/** Load a model, run it once, and free it again, so only one is ever in memory. */
async function runOnce(model: Uint8Array, feeds: Record<string, ort.Tensor>): Promise<ort.InferenceSession.OnnxValueMapType> {
  const session = await ort.InferenceSession.create(model, {
    executionProviders: ['wasm'],
    enableCpuMemArena: false,
    enableMemPattern: false,
  })
  try {
    return await session.run(feeds)
  } finally {
    await session.release()
  }
}

const floats = (data: Float32Array, dims: number[]) => new ort.Tensor('float32', data, dims)

const FINDER_SIZE = 320
/** U²-Net-p: roughly where the garment is, cleaned up. */
async function findRoughly(model: Uint8Array, rgba: Uint8Array, width: number, height: number): Promise<Uint8Array> {
  const n = FINDER_SIZE * FINDER_SIZE
  const rgb = shrinkRgb(rgba, width, height, FINDER_SIZE, FINDER_SIZE)
  const brightest = rgb.reduce((a, b) => Math.max(a, b), 1)
  const mean = [0.485, 0.456, 0.406]
  const std = [0.229, 0.224, 0.225]
  const input = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) input[c * n + i] = (rgb[i * 3 + c]! / brightest - mean[c]!) / std[c]!
  const out = await runOnce(model, { 'input.1': floats(input, [1, 3, FINDER_SIZE, FINDER_SIZE]) })
  const values = Object.values(out)[0]!.data as Float32Array
  let low = Infinity
  let high = -Infinity
  for (const v of values) {
    low = Math.min(low, v)
    high = Math.max(high, v)
  }
  const small = new Uint8Array(n)
  for (let i = 0; i < n; i++) small[i] = Math.round(((values[i]! - low) / (high - low || 1)) * 255)
  return refineMask(resizeMask(small, FINDER_SIZE, FINDER_SIZE, width, height), width, height)
}

/** MobileSAM pointed at the garment: four outlines. The photo is already 1024 px on its long edge. */
async function outlinesAt(encoder: Uint8Array, decoder: Uint8Array, rgba: Uint8Array, width: number, height: number, guide: Uint8Array): Promise<MaskCandidate[]> {
  const plane = width * height
  const image = new Float32Array(plane * 3)
  for (let i = 0; i < plane; i++) for (let c = 0; c < 3; c++) image[i * 3 + c] = rgba[i * 4 + c]!
  const { image_embeddings } = await runOnce(encoder, { input_image: floats(image, [height, width, 3]) })

  const points = guidePoints(width, height, guide)
  const coords = new Float32Array((points.length + 1) * 2) // the model wants one padding point, labelled −1
  points.forEach(([x, y], i) => coords.set([x, y], i * 2))
  const labels = new Float32Array(points.length + 1).fill(1)
  labels[points.length] = -1
  const out = await runOnce(decoder, {
    image_embeddings: image_embeddings as ort.Tensor,
    point_coords: floats(coords, [1, points.length + 1, 2]),
    point_labels: floats(labels, [1, points.length + 1]),
    mask_input: floats(new Float32Array(256 * 256), [1, 1, 256, 256]),
    has_mask_input: floats(new Float32Array(1), [1]),
    orig_im_size: floats(Float32Array.from([height, width]), [2]),
  })
  const logits = out.masks!.data as Float32Array
  return Array.from(out.iou_predictions!.data as Float32Array, (score, k) => {
    const mask = new Uint8Array(plane)
    for (let i = 0; i < plane; i++) mask[i] = logits[k * plane + i]! > 0 ? 255 : 0
    return { mask, score }
  })
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { width, height } = event.data
  const rgba = new Uint8Array(event.data.rgba)
  try {
    const [runtime, finder, encoder, decoder] = await Promise.all([download('runtime'), download('finder'), download('encoder'), download('decoder')])
    ort.env.wasm.wasmBinary = runtime
    ort.env.wasm.wasmPaths = { mjs: new URL(ortMjsUrl, self.location.href).href }
    ort.env.wasm.numThreads = 1 // no cross-origin isolation in this app
    post({ type: 'ready' })

    const guide = await findRoughly(finder, rgba, width, height)
    const outlines = await outlinesAt(encoder, decoder, rgba, width, height, guide)
    const mask = chooseOutline(guide, outlines, width, height)
    post({ type: 'result', mask: mask.buffer as ArrayBuffer }, [mask.buffer as ArrayBuffer])
  } catch (e) {
    post({ type: 'error', message: e instanceof Error ? e.message : String(e) })
  }
}

// The heavy models used before this version kept 58 MB on the phone.
void self.caches?.delete('transformers-cache').catch(() => {})
