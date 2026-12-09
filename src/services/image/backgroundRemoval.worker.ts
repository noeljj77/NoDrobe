/// <reference lib="webworker" />
/**
 * Background removal off the main thread: BRIA RMBG-1.4 (quantized, ~44 MB) through
 * transformers.js on ONNX Runtime's WebAssembly backend. The model is downloaded from
 * Hugging Face on first use and kept in the browser's cache; the ONNX Runtime files are
 * served from our own /assets. Only the model is downloaded: the photo never leaves the phone.
 */
import { AutoModel, AutoProcessor, RawImage, env, type PreTrainedModel, type Processor } from '@huggingface/transformers'
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import ortMjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url'

export const MODEL_ID = 'briaai/RMBG-1.4'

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

let loading: Promise<{ model: PreTrainedModel; processor: Processor }> | null = null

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
    const [model, processor] = await Promise.all([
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
    ])
    post({ type: 'ready' })
    return { model, processor }
  })()
  loading.catch(() => (loading = null)) // try the download again next time
  return loading
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, rgba, width, height } = event.data
  try {
    const { model, processor } = await load()
    const image = new RawImage(new Uint8ClampedArray(rgba), width, height, 4).rgb()
    const { pixel_values } = await processor(image)
    const { output } = await model({ input: pixel_values })
    const mask = await RawImage.fromTensor(output[0].mul(255).to('uint8')).resize(width, height)
    const data = new Uint8Array(mask.data)
    post({ type: 'result', id, mask: data.buffer }, [data.buffer])
  } catch (e) {
    post({ type: 'error', id, message: e instanceof Error ? e.message : String(e) })
  }
}
