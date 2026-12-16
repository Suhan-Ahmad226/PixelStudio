export type BgQualityMode = 'fast' | 'hd';
type BgExecutionDevice = 'gpu' | 'cpu';

export interface BgRemovalProgress {
  stage: string;
  progress: number; // 0..100
}

const INFER_DIM = 1024;
const MAX_MASK_DIM = 1600;

const devicePromises = new Map<BgQualityMode, Promise<BgExecutionDevice>>();
let ortConfiguredPromise: Promise<void> | null = null;
let activeInferenceChain: Promise<void> = Promise.resolve();

function getModelName(quality: BgQualityMode, device: BgExecutionDevice): 'isnet_quint8' | 'isnet_fp16' {
  // The quantized model remains the low-memory CPU choice. Use FP16 for WebGPU,
  // because quantized operator coverage differs between browser GPU adapters.
  if (device === 'gpu') return 'isnet_fp16';
  return quality === 'hd' ? 'isnet_fp16' : 'isnet_quint8';
}

function getSafeWasmThreadCount(): number {
  if (typeof self !== 'undefined' && self.crossOriginIsolated) {
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2;
    return Math.min(4, Math.max(1, cores));
  }
  return 1;
}

async function isWebGPUAvailable(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  const gpu = (navigator as Navigator & {
    gpu?: {requestAdapter?: () => Promise<unknown | null>};
  }).gpu;
  if (!gpu || typeof gpu.requestAdapter !== 'function') return false;
  try {
    return Boolean(await gpu.requestAdapter());
  } catch {
    return false;
  }
}

/**
 * Keep preload() and segmentForeground() configuration identical so IMG.LY's
 * internal session cache can reuse the warmed model.
 */
function buildImglyConfig(
  quality: BgQualityMode,
  device: BgExecutionDevice,
  progress?: (key: string, current: number, total: number) => void
) {
  return {
    model: getModelName(quality, device),
    device,
    rescale: false,
    output: {
      format: 'image/x-rgba8' as const,
      quality: 1,
    },
    ...(progress ? {progress} : {}),
  };
}

interface OrtModuleLike {
  env?: {
    logLevel?: 'verbose' | 'info' | 'warning' | 'error' | 'fatal';
    wasm?: {
      numThreads?: number;
      proxy?: boolean;
    };
  };
  InferenceSession?: {
    create?: ((...args: unknown[]) => Promise<unknown>) & {
      __pixelStudioSeverityPatched?: boolean;
    };
  };
}

function withSafeSessionOptions(options: unknown): Record<string, unknown> {
  const base =
    typeof options === 'object' && options !== null
      ? (options as Record<string, unknown>)
      : {};
  return {
    ...base,
    logSeverityLevel: base.logSeverityLevel === undefined ? 3 : base.logSeverityLevel,
    executionMode: 'sequential',
    enableCpuMemArena: false,
  };
}

function configureOnnxRuntime(): Promise<void> {
  if (ortConfiguredPromise) return ortConfiguredPromise;

  ortConfiguredPromise = (async () => {
    try {
      const mod = (await import('onnxruntime-web')) as {default?: OrtModuleLike};
      const ort = mod?.default;
      if (!ort) return;

      if (ort.env) {
        ort.env.logLevel = 'error';
        if (ort.env.wasm) {
          ort.env.wasm.numThreads = getSafeWasmThreadCount();
          ort.env.wasm.proxy = false;
        }
      }

      const sessionCls = ort.InferenceSession;
      const origCreate = sessionCls?.create;
      if (sessionCls && typeof origCreate === 'function' && !origCreate.__pixelStudioSeverityPatched) {
        const wrappedCreate = function (this: unknown, ...args: unknown[]) {
          if (ort.env) {
            ort.env.logLevel = 'error';
            if (ort.env.wasm) {
              ort.env.wasm.numThreads = getSafeWasmThreadCount();
              ort.env.wasm.proxy = false;
            }
          }
          const nextArgs = [...args];
          if (typeof nextArgs[1] === 'number') {
            if (typeof nextArgs[2] === 'number') {
              nextArgs[3] = withSafeSessionOptions(nextArgs[3]);
            }
          } else {
            nextArgs[1] = withSafeSessionOptions(nextArgs[1]);
          }
          return origCreate.apply(this, nextArgs);
        } as typeof origCreate;
        wrappedCreate.__pixelStudioSeverityPatched = true;
        sessionCls.create = wrappedCreate;
      }
    } catch {
      // Non-fatal: IMG.LY can still initialize ONNX Runtime with its defaults.
    }
  })();

  return ortConfiguredPromise;
}

async function initializeBackgroundEngine(quality: BgQualityMode): Promise<BgExecutionDevice> {
  await configureOnnxRuntime();
  const mod = await import('@imgly/background-removal');
  const preferredDevice: BgExecutionDevice = (await isWebGPUAvailable()) ? 'gpu' : 'cpu';

  if (preferredDevice === 'gpu') {
    try {
      if (typeof mod.preload === 'function') {
        await mod.preload(buildImglyConfig(quality, 'gpu'));
      }
      return 'gpu';
    } catch {
      // WebGPU can be exposed by a browser but unavailable for this model/adapter.
      // Fall through to the CPU/WASM implementation instead of failing the tool.
    }
  }

  if (typeof mod.preload === 'function') {
    await mod.preload(buildImglyConfig(quality, 'cpu'));
  }
  return 'cpu';
}

function resolveBackgroundEngineDevice(quality: BgQualityMode): Promise<BgExecutionDevice> {
  const existing = devicePromises.get(quality);
  if (existing) return existing;

  const pending = initializeBackgroundEngine(quality);
  devicePromises.set(quality, pending);
  void pending.catch(() => {
    if (devicePromises.get(quality) === pending) devicePromises.delete(quality);
  });
  return pending;
}

export function preloadBackgroundRemovalEngine(quality: BgQualityMode = 'fast'): void {
  // Preload lazily only after the Background tab is opened. The selected device
  // is cached for this page session and reused by the actual inference call.
  void resolveBackgroundEngineDevice(quality).catch(() => {
    // Preloading is opportunistic; the foreground action will surface real errors.
  });
}

/**
 * Cleans up raw ISNet neural alpha:
 * - Suppresses faint background haze (alpha < 14 -> 0)
 * - Snaps solid foreground interiors (alpha > 242 -> 255)
 * - Applies a smooth contrast curve to edge matte while preserving hair detail
 * - Removes isolated 1px background dots and fills 1px interior pinholes
 */
function refineAlphaMaskInPlace(rgba: Uint8ClampedArray, w: number, h: number): void {
  const total = w * h;
  const rawAlpha = new Uint8Array(total);

  for (let i = 0; i < total; i++) {
    const a = rgba[i * 4 + 3];
    if (a <= 14) {
      rawAlpha[i] = 0;
    } else if (a >= 242) {
      rawAlpha[i] = 255;
    } else {
      const t = (a - 14) / 228;
      const s = t * t * (3 - 2 * t);
      const shaped = t * 0.35 + s * 0.65;
      rawAlpha[i] = Math.round(shaped * 255);
    }
  }

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const idx = row + x;
      const c = rawAlpha[idx];
      if (y > 0 && y < h - 1 && x > 0 && x < w - 1) {
        if (c > 0 && c < 110) {
          const nSum =
            rawAlpha[idx - 1] + rawAlpha[idx + 1] + rawAlpha[idx - w] + rawAlpha[idx + w];
          if (nSum < 80) {
            rgba[idx * 4] = 255;
            rgba[idx * 4 + 1] = 255;
            rgba[idx * 4 + 2] = 255;
            rgba[idx * 4 + 3] = 0;
            continue;
          }
        } else if (c > 160 && c < 255) {
          const minN = Math.min(
            rawAlpha[idx - 1],
            rawAlpha[idx + 1],
            rawAlpha[idx - w],
            rawAlpha[idx + w]
          );
          if (minN >= 245) {
            rgba[idx * 4] = 255;
            rgba[idx * 4 + 1] = 255;
            rgba[idx * 4 + 2] = 255;
            rgba[idx * 4 + 3] = 255;
            continue;
          }
        }
      }
      rgba[idx * 4] = 255;
      rgba[idx * 4 + 1] = 255;
      rgba[idx * 4 + 2] = 255;
      rgba[idx * 4 + 3] = c;
    }
  }
}

export async function runLocalAiBackgroundRemoval(
  sourceImage: HTMLImageElement,
  onProgress?: (p: BgRemovalProgress) => void,
  quality: BgQualityMode = 'fast'
): Promise<HTMLCanvasElement> {
  // Serialize inference calls so simultaneous runs never spike WASM/GPU memory.
  let releaseLock!: () => void;
  const previous = activeInferenceChain;
  activeInferenceChain = new Promise<void>((resolve) => {
    releaseLock = resolve;
  });
  await previous;

  try {
    onProgress?.({stage: 'Preparing AI engine...', progress: 8});

    await configureOnnxRuntime();
    const {segmentForeground, preload} = await import('@imgly/background-removal');
    let device = await resolveBackgroundEngineDevice(quality);

    const origW = Math.max(1, sourceImage.naturalWidth || sourceImage.width || INFER_DIM);
    const origH = Math.max(1, sourceImage.naturalHeight || sourceImage.height || INFER_DIM);

    const inferCanvas = document.createElement('canvas');
    inferCanvas.width = INFER_DIM;
    inferCanvas.height = INFER_DIM;
    const inferCtx = inferCanvas.getContext('2d', {willReadFrequently: true});
    if (!inferCtx) throw new Error('Canvas context unavailable.');

    // Fit the source inside the model canvas without stretching its aspect ratio.
    const inputScale = Math.min(INFER_DIM / origW, INFER_DIM / origH);
    const inputW = Math.max(1, Math.round(origW * inputScale));
    const inputH = Math.max(1, Math.round(origH * inputScale));
    const inputX = Math.floor((INFER_DIM - inputW) / 2);
    const inputY = Math.floor((INFER_DIM - inputH) / 2);
    inferCtx.clearRect(0, 0, INFER_DIM, INFER_DIM);
    inferCtx.imageSmoothingEnabled = true;
    inferCtx.imageSmoothingQuality = 'high';
    inferCtx.drawImage(sourceImage, inputX, inputY, inputW, inputH);

    const inferImageData = inferCtx.getImageData(0, 0, INFER_DIM, INFER_DIM);
    const rawInputBlob = new Blob([inferImageData.data], {
      type: `image/x-rgba8;width=${INFER_DIM};height=${INFER_DIM}`,
    });

    inferCanvas.width = 0;
    inferCanvas.height = 0;

    const progressHandler = (key: string, current: number, total: number) => {
      let pct = 50;
      if (total > 0) {
        if (key.includes('fetch')) {
          pct = Math.min(72, Math.max(10, Math.round((current / total) * 62) + 10));
        } else {
          pct = Math.min(95, Math.max(70, Math.round((current / total) * 25) + 70));
        }
      }
      const label = key.includes('fetch')
        ? `Loading ${quality === 'hd' ? 'HD' : 'fast'} AI model...`
        : 'Segmenting subject...';
      onProgress?.({stage: label, progress: pct});
    };

    const inputForModel = rawInputBlob;
    let resultBlob: Blob;
    try {
      resultBlob = await segmentForeground(
        inputForModel,
        buildImglyConfig(quality, device, progressHandler)
      );
    } catch (gpuError) {
      if (device !== 'gpu') throw gpuError;

      // A GPU adapter may exist while a particular driver/model combination fails.
      // Retry once with the known-compatible CPU/WASM path, then remember the fallback.
      onProgress?.({stage: 'Switching to CPU compatibility mode...', progress: 52});
      device = 'cpu';
      devicePromises.set(quality, Promise.resolve('cpu'));
      try {
        if (typeof preload === 'function') {
          await preload(buildImglyConfig(quality, 'cpu'));
        }
      } catch {
        // segmentForeground can still initialize the CPU session on demand.
      }
      resultBlob = await segmentForeground(
        inputForModel,
        buildImglyConfig(quality, 'cpu', progressHandler)
      );
    }

    onProgress?.({stage: 'Refining edges...', progress: 97});

    const widthMatch = /width=(\\d+)/.exec(resultBlob.type);
    const heightMatch = /height=(\\d+)/.exec(resultBlob.type);
    const maskW = widthMatch ? Number(widthMatch[1]) : INFER_DIM;
    const maskH = heightMatch ? Number(heightMatch[1]) : INFER_DIM;

    const rawMaskBytes = new Uint8ClampedArray(await resultBlob.arrayBuffer());
    if (rawMaskBytes.length !== maskW * maskH * 4) {
      throw new Error('The AI model returned an invalid mask. Please try again.');
    }
    refineAlphaMaskInPlace(rawMaskBytes, maskW, maskH);

    const rawMaskCanvas = document.createElement('canvas');
    rawMaskCanvas.width = maskW;
    rawMaskCanvas.height = maskH;
    const rawCtx = rawMaskCanvas.getContext('2d');
    if (!rawCtx) throw new Error('Raw mask context unavailable.');
    rawCtx.putImageData(new ImageData(rawMaskBytes, maskW, maskH), 0, 0);

    // Remove the letterboxed area from the model mask before mapping it to the source.
    const maskScaleX = maskW / INFER_DIM;
    const maskScaleY = maskH / INFER_DIM;
    const cropX = Math.max(0, Math.round(inputX * maskScaleX));
    const cropY = Math.max(0, Math.round(inputY * maskScaleY));
    const cropW = Math.min(maskW - cropX, Math.max(1, Math.round(inputW * maskScaleX)));
    const cropH = Math.min(maskH - cropY, Math.max(1, Math.round(inputH * maskScaleY)));

    const maskScale = Math.min(1, MAX_MASK_DIM / Math.max(origW, origH));
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = Math.max(1, Math.round(origW * maskScale));
    maskCanvas.height = Math.max(1, Math.round(origH * maskScale));
    const mCtx = maskCanvas.getContext('2d');
    if (!mCtx) throw new Error('Mask canvas context unavailable.');
    mCtx.imageSmoothingEnabled = true;
    mCtx.imageSmoothingQuality = 'high';
    mCtx.drawImage(
      rawMaskCanvas,
      cropX,
      cropY,
      cropW,
      cropH,
      0,
      0,
      maskCanvas.width,
      maskCanvas.height
    );

    rawMaskCanvas.width = 0;
    rawMaskCanvas.height = 0;

    onProgress?.({stage: 'Done', progress: 100});
    return maskCanvas;
  } finally {
    releaseLock();
  }
}

export function paintMaskBrush(
  maskCanvas: HTMLCanvasElement,
  normX: number,
  normY: number,
  brushRadiusPx: number,
  mode: 'erase' | 'restore'
) {
  const ctx = maskCanvas.getContext('2d');
  if (!ctx) return;
  const x = normX * maskCanvas.width;
  const y = normY * maskCanvas.height;
  const r = Math.max(2, brushRadiusPx);
  ctx.save();
  ctx.globalCompositeOperation = mode === 'erase' ? 'destination-out' : 'source-over';
  const grad = ctx.createRadialGradient(x, y, r * 0.55, x, y, r);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
