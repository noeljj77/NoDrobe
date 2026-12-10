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
import { guidePoints, pickCleanest, refineMask, type MaskCandidate } from './maskTools'
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import ortMjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url'

export const MODEL_ID = 'briaai/RMBG-1.4'
export const SAM_MODEL_ID = 'Xenova/slimsam-77-uniform'

export type WorkerRequest = { id: number; rgba: ArrayBuffer; width: number; height: number }
export type WorkerResponse =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready' }
  | { type: 'result'; id: number; mask: ArrayBuffer }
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

interface Models {
  model: PreTrainedModel
  processor: Processor
  sam: PreTrainedModel
  samProcessor: Processor
}

let loading: Promise<Models> | null = null

function load() {
  loading ??= (async () => {
    // Overall download progress across the model's files (config, preprocessor, weights).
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
    const [model, processor, sam, samProcessor] = await Promise.all([
      AutoModel.from_pretrained(MODEL_ID, {
        dtype: 'q8',
        device: 'wasm',
        // RMBG-1.4's config names a class transformers.js doesn't have; the base class runs it.
        config: { model_type: 'custom' } as never,
        progress_callback,
      }),
      AutoProcessor.from_pretrained(MODEL_ID, {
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
      }),
      SamModel.from_pretrained(SAM_MODEL_ID, { dtype: 'q8', device: 'wasm', progress_callback }),
      AutoProcessor.from_pretrained(SAM_MODEL_ID, {}),
    ])
    post({ type: 'ready' })
    return { model, processor, sam, samProcessor }
  })()
  loading.catch(() => (loading = null)) // try the download again next time
  return loading
}

async function rmbgMask({ model, processor }: Models, image: RawImage): Promise<MaskCandidate> {
  const { pixel_values } = await processor(image)
  const { output } = await model({ input: pixel_values })
  const mask = await RawImage.fromTensor(output[0].mul(255).to('uint8')).resize(image.width, image.height)
  return { mask: new Uint8Array(mask.data), score: 1, fine: true }
}

/** SlimSAM pointed at the garment (the middle of the crop, nudged onto RMBG's outline): up to three outlines. */
async function samMasks({ sam, samProcessor }: Models, image: RawImage, guide: Uint8Array): Promise<MaskCandidate[]> {
  const { width: w, height: h } = image
  const points = guidePoints(w, h, guide)
  const inputs = await (samProcessor as unknown as (img: RawImage, o: object) => Promise<Record<string, Tensor>>)(image, {
    input_points: [points],
    input_labels: [points.map(() => 1)],
  })
  const out = (await sam(inputs)) as { pred_masks: Tensor; iou_scores: Tensor }
  const proc = samProcessor as unknown as { post_process_masks: (...a: unknown[]) => Promise<Tensor[]> }
  const [masks] = await proc.post_process_masks(out.pred_masks, inputs.original_sizes, inputs.reshaped_input_sizes)
  const scores = out.iou_scores.data as Float32Array
  const plane = w * h
  const data = masks!.data as Uint8Array | boolean[]
  const result: MaskCandidate[] = []
  for (let k = 0; k < masks!.dims[1]!; k++) {
    const mask = new Uint8Array(plane)
    for (let i = 0; i < plane; i++) mask[i] = data[k * plane + i] ? 255 : 0
    result.push({ mask, score: scores[k]! })
  }
  return result
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, rgba, width, height } = event.data
  try {
    const models = await load()
    const image = new RawImage(new Uint8ClampedArray(rgba), width, height, 4).rgb()
    // RMBG's outline, cleaned up (stripes rejoined, specks dropped), both guides SlimSAM and competes with it.
    const rough = await rmbgMask(models, image)
    const fine = { ...rough, mask: refineMask(rough.mask, width, height) }
    const candidates = [fine, ...(await samMasks(models, image, fine.mask))]
    const data = pickCleanest(candidates, width, height) ?? candidates[0]!.mask
    post({ type: 'result', id, mask: data.buffer as ArrayBuffer }, [data.buffer as ArrayBuffer])
  } catch (e) {
    post({ type: 'error', id, message: e instanceof Error ? e.message : String(e) })
  }
}
