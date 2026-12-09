# Clothing photos: background removal and back photos

_Design, 2026-12-10. Status: awaiting the owner's approval._

## Why

The wardrobe grid, outfit collages and Discover look like a lookbook only when every
garment sits on the same clean backing; real photos have beds, floors and walls behind
them. Some pieces (printed tees, jackets with back details) also need their back shown.

## Goals

- After cropping, the background is removed **on the phone** and the garment is placed on
  the app's oat backing (`#E9E3D8`). The photo never leaves the phone; no paid API.
- The original photo is always kept: a switch on the photo step (*Background removed /
  Original*), and the uncut original is stored so it can be switched back when editing later.
- Optional **back photo** per piece, with the same pick → crop → cut-out flow, shown on the
  item detail screen (swipe or Front/Back toggle).

## Non-goals

- No background removal for wishlist photos (shop screenshots are already clean).
- No re-processing of existing pieces automatically (edit offers it per piece).
- Grids, collages and Discover keep using the front photo only.

## Anti-goals (failure even if it "works")

- The app's first load gets heavier, or the model is precached by the service worker.
- A failed or slow cut-out blocks adding a piece, or shows an alarming error.
- The oat backing skews the colour suggestion towards beige.

## Approaches considered (owner picked the first)

| Option | Trade-off |
|---|---|
| **transformers.js (Apache-2.0) + BRIA RMBG-1.4, quantized (~44 MB)** — picked | Trained on product photos, best on garments. Model licence is non-commercial: fine for this personal app. |
| ONNX Runtime Web + ISNet (Apache-2.0, ~44 MB) | Cleanest licences, slightly softer fabric edges, more own code. |
| ONNX Runtime Web + U²-Netp (~5 MB) | Fast and light, rough edges. |
| `@imgly/background-removal` | Easy, but AGPL-3.0 and IMG.LY's CDN by default. |

UX picked: automatic after cropping, with a before/after switch. Storage picked: composited
onto oat as WebP/JPEG like today (small files, works everywhere).

## Design

**Model and loading**
- `@huggingface/transformers` runs RMBG-1.4 (`q8`) in a **Web Worker** (UI stays smooth).
  WebGPU where Safari has it, otherwise WASM.
- The ONNX Runtime `.wasm` files are bundled into `/assets` (no third-party script CDN);
  model weights download from Hugging Face on first use. Neither is precached; both are
  cached on first use (transformers.js browser cache for the model, a service-worker
  CacheFirst rule for the `.wasm`). Only weights are downloaded; nothing is uploaded.
- First use shows "Preparing background removal… (one-time ~45 MB download)".

**Processing** (`services/image/removeBackground.ts` + worker)
- After the crop, the 1600 px cropped image goes to the worker, which returns an alpha mask.
  The mask is scaled to the image, edges softened, the garment composited on oat, then encoded
  to the 1600 px detail + 480 px thumbnail exactly as today.
- Colour suggestion counts only pixels inside the mask (so oat doesn't count).
- Failure handling: offline with no cached model → skip immediately; error, out of memory, or
  over 30 s → keep the plain photo with a calm note: *"Kept your original photo. Background
  removal isn't available right now."* The switch then offers *Try again*.
- If the mask covers almost nothing (<3 %) or almost everything (>97 %), the original is kept
  and the user is told the garment couldn't be separated.

**Photo step UX** (Add and Edit)
- The cropper's *Use photo* processes as today and shows the photo immediately; the cut-out
  appears when ready (small "Removing background…" label on the preview).
- Under the preview: a two-way switch *Background removed | Original*. Default is the cut-out.
- A **Back (optional)** tile next to the front preview: *Add back photo*, then the same crop
  and switch; *Replace* / *Remove* once set.
- Drafts keep both photos and the switch state.

**Data** (migration `20261211100000_item_back_photo.sql`)
- `clothing_items` gains `back_image_path`, `back_thumbnail_path`, `original_image_path`,
  `back_original_image_path`: nullable text, `char_length <= 300` like the existing photo
  columns, included in the insert and update column grants.
- Files live under `{userId}/items/{id}/`: `{v}.webp`, `{v}-thumb.webp`, `{v}-original.webp`,
  and for the back `{v}-back.webp`, `{v}-back-thumb.webp`, `{v}-back-original.webp`.
- Originals are stored only when the cut-out is used. Edit can switch back to the original
  (re-encoded from the stored one) or run the cut-out on an older piece's photo.
- Delete and photo replacement remove every file the row points to.

**Detail screen**
- With a back photo: a horizontal swipe (scroll-snap) between Front and Back, with a small
  *Front · Back* toggle under it. Without one: unchanged.

**Offline and backup**
- Offline thumbnail caching includes `back_thumbnail_path`.
- Backup format version 2: the new path fields are optional (version 1 files still import);
  photos zip includes them; restore re-uploads them like the front photo. CSV unchanged.

**Tests**
- Unit: mask → composite and colour counting inside the mask, fallback rules, photo-path
  naming, backup v1/v2 parsing and import plan with back photos.
- DB: new columns writable by the owner, length checks, other users blocked.
- E2E: add a piece with a back photo (the model is stubbed in E2E so tests don't download
  45 MB; the toggle and fallback are exercised), detail Front/Back, edit removes the back.

## Left to the builder

Exact edge feathering, worker message shapes, copy polish, how the switch looks.
