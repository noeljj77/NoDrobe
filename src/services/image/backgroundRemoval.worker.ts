/// <reference lib="webworker" />
/**
 * Background removal off the main thread, with two models through transformers.js on ONNX
 * Runtime's WebAssembly backend:
 * - BRIA RMBG-1.4 (quantized, ~44 MB): fine, soft edges on plain backgrounds;
 * - SlimSAM (quantized, ~14 MB): "segment what's at this point", pointed at the middle of the
 *   crop, which keeps busy bedsheet patterns out where RMBG-1.4 keeps them in.
 * Each gives candidate outlines; the cleanest wins (maskTools.pickCleanest).
 * The models are downloaded from Hugging Face on first use and kept in the browser's cache; the
 * ONNX Runtime files are served from our own /assets. The photo never leaves the phone.
 */
import { AutoModel, AutoProcessor, RawImage, SamModel, env, type PreTrainedModel, type Processor, type Tensor } from '@huggingface/transformers'
import { chooseOutline, guidePoints, refineMask, type MaskCandidate } from './maskTools'
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import ortMjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url'

export const MODEL_ID = 'briaai/RMBG-1.4'
export const SAM_MODEL_ID = 'Xenova/slimsam-77-uniform'

/**
 * `both`: both models in this worker, the chosen outline back.
 * `fine`: RMBG-1.4 alone, its cleaned-up outline back.
 * `sam`: SlimSAM alone, pointed using `guide` (RMBG's outline), its candidate outlines back.
 * Phones short of memory run `fine` and `sam` in two short-lived workers instead of `both`.
 */
export type WorkerStage = 'both' | 'fine' | 'sam'
export type WorkerRequest = { id: number; rgba: ArrayBuffer; width: number; height: number; stage: WorkerStage; guide?: ArrayBuffer }
export type WorkerResponse =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready' }
  | { type: 'result'; id: number; mask: ArrayBuffer }
  | { type: 'candidates'; id: number; masks: ArrayBuffer[]; scores: number[] }
  | { type: 'error'; id: number; message: string }

env.allowLocalModels = false
// The service worker keeps ONNX Runtime's files after first use; one copy is enough.
env.useWasmCache = false
const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown; numThreads?: number } }
if (onnx.wasm) {
  onnx.wasm.wasmPaths = {
    wasm: new URL(ortWasmUrl, self.location.href).href,
    mjs: new URL(ortMjsUrl, self.location.href).href,
  }
  // No cross-origin isolation in this app, so ONNX Runtime runs single-threaded.
  onnx.wasm.numThreads = 1
}

const post = (message: WorkerResponse, transfer: Transferable[] = []) => (self as DedicatedWorkerGlobalScope).postMessage(message, transfer)

type Loaded = { model: PreTrainedModel; processor: Processor }

let rmbgLoading: Promise<Loaded> | null = null
let samLoading: Promise<Loaded> | null = null

// Overall download progress across all files (configs, preprocessors, weights).
const files = new Map<string, { loaded: number; total: number }>()
const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
  if (p.status !== 'progress' || !p.file) return
  files.set(p.file, { loaded: p.loaded ?? 0, total: p.total ?? 0 })
  let loaded = 0
  let total = 0
  for (const f of files.values()) {
    loaded += f.loaded
    total += f.total
  }
  post({ type: 'progress', loaded, total })
}

function loadRmbg() {
  rmbgLoading ??= (async () => {
    const model = await AutoModel.from_pretrained(MODEL_ID, {
      dtype: 'q8',
      device: 'wasm',
      // RMBG-1.4's config names a class transformers.js doesn't have; the base class runs it.
      config: { model_type: 'custom' } as never,
      progress_callback,
    })
    const processor = await AutoProcessor.from_pretrained(MODEL_ID, {
      // RMBG-1.4's own preprocessing: 1024 × 1024, scaled to 0–1, centred on 0.5.
      config: {
        do_normalize: true,
        do_pad: false,
        do_rescale: true,
        do_resize: true,
        image_mean: [0.5, 0.5, 0.5],
        feature_extractor_type: 'ImageFeatureExtractor',
        image_std: [1, 1, 1],
        resample: 2,
        rescale_factor: 1 / 255,
        size: { width: 1024, height: 1024 },
      } as never,
    })
    return { model, processor }
  })()
  rmbgLoading.catch(() => (rmbgLoading = null)) // try the download again next time
  return rmbgLoading
}

function loadSam() {
  samLoading ??= (async () => {
    const model = await SamModel.from_pretrained(SAM_MODEL_ID, { dtype: 'q8', device: 'wasm', progress_callback })
    const processor = await AutoProcessor.from_pretrained(SAM_MODEL_ID, {})
    return { model, processor }
  })()
  samLoading.catch(() => (samLoading = null))
  return samLoading
}

/** Free a model's working memory right away (phones have little to spare). */
function dispose(...tensors: unknown[]) {
  for (const t of tensors) {
    if (t && typeof t === 'object' && 'dispose' in t && typeof t.dispose === 'function') t.dispose()
  }
}

async function rmbgMask({ model, processor }: Loaded, image: RawImage): Promise<MaskCandidate> {
  const { pixel_values } = await processor(image)
  const { output } = await model({ input: pixel_values })
  const scaled = output[0].mul(255).to('uint8')
  const mask = await RawImage.fromTensor(scaled).resize(image.width, image.height)
  dispose(pixel_values, output, scaled)
  return { mask: new Uint8Array(mask.data), score: 1, fine: true }
}

/** SlimSAM pointed at the garment (the middle of the crop, nudged onto RMBG's outline): up to three outlines. */
async function samMasks({ model, processor }: Loaded, image: RawImage, guide: Uint8Array | null): Promise<MaskCandidate[]> {
  const { width: w, height: h } = image
  const points = guidePoints(w, h, guide)
  const inputs = await (processor as unknown as (img: RawImage, o: object) => Promise<Record<string, Tensor>>)(image, {
    input_points: [points],
    input_labels: [points.map(() => 1)],
  })
  const out = (await model(inputs)) as { pred_masks: Tensor; iou_scores: Tensor; [k: string]: unknown }
  const proc = processor as unknown as { post_process_masks: (...a: unknown[]) => Promise<Tensor[]> }
  const [masks] = await proc.post_process_masks(out.pred_masks, inputs.original_sizes, inputs.reshaped_input_sizes)
  const scores = Array.from(out.iou_scores.data as Float32Array)
  const plane = w * h
  const data = masks!.data as Uint8Array | boolean[]
  const result: MaskCandidate[] = []
  for (let k = 0; k < masks!.dims[1]!; k++) {
    const mask = new Uint8Array(plane)
    for (let i = 0; i < plane; i++) mask[i] = data[k * plane + i] ? 255 : 0
    result.push({ mask, score: scores[k]! })
  }
  dispose(masks, ...Object.values(inputs), ...Object.values(out))
  return result
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, rgba, width, height, stage, guide } = event.data
  try {
    // Load first (the download), one model at a time, then say ready so the time limit starts.
    const rmbg = stage === 'sam' ? null : await loadRmbg()
    let sam: Loaded | null = null
    if (stage === 'sam') sam = await loadSam()
    else if (stage === 'both') sam = await loadSam().catch(() => null) // without SlimSAM, RMBG-1.4 alone still works
    post({ type: 'ready' })

    const image = new RawImage(new Uint8ClampedArray(rgba), width, height, 4).rgb()
    if (stage === 'sam') {
      const candidates = await samMasks(sam!, image, guide ? new Uint8Array(guide) : null)
      const masks = candidates.map((c) => c.mask.buffer as ArrayBuffer)
      post({ type: 'candidates', id, masks, scores: candidates.map((c) => c.score) }, masks)
      return
    }
    // RMBG's outline, cleaned up (stripes rejoined, specks dropped), both guides SlimSAM and competes with it.
    const rough = await rmbgMask(rmbg!, image)
    const fine = { ...rough, mask: refineMask(rough.mask, width, height) }
    const others: MaskCandidate[] = []
    if (sam) {
      try {
        others.push(...(await samMasks(sam, image, fine.mask)))
      } catch {
        // SlimSAM failed on this device: RMBG-1.4's outline still counts.
      }
    }
    const data = chooseOutline(fine, others, width, height)
    post({ type: 'result', id, mask: data.buffer as ArrayBuffer }, [data.buffer as ArrayBuffer])
  } catch (e) {
    post({ type: 'error', id, message: e instanceof Error ? e.message : String(e) })
  }
}
