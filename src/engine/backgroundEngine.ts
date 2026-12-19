import {
  AlphaMaskMetrics,
  applyGuidedAlphaFilter,
  evaluateAlphaMask,
  fillInteriorHolesInsideBoxes,
  refineAlphaMaskBytesInPlace,
  removeSmallForegroundSpecks,
} from './matteRefinement';
import {
  COMMERCIAL_MODEL_REGISTRY,
  DeviceCapabilities,
  ExecutionBackend,
  ImageCategoryHint,
  ModelId,
  RoutingMode,
  detectDeviceCapabilities,
  selectModelPlan,
} from './modelRouter';
import {
  SubjectFocusMode,
  VisionAnalysisResult,
  analyzeImageSubjects,
  extractPortraitConfidenceMaps,
  preloadVisionDetectors,
} from './visionDetectionEngine';

export type BgQualityMode = 'fast' | 'hd';

export type {
  AlphaMaskMetrics,
  DeviceCapabilities,
  ExecutionBackend,
  ImageCategoryHint,
  ModelId,
  RoutingMode,
  SubjectFocusMode,
  VisionAnalysisResult,
};

export interface BgRemovalProgress {
  stage: string;
  progress: number; // 0..100
  modelLabel?: string;
  backendLabel?: string;
}

export interface BgRemovalMetadata {
  modelUsed: ModelId;
  modelDisplayName: string;
  license: string;
  backendUsed: ExecutionBackend;
  elapsedMs: number;
  metrics: AlphaMaskMetrics;
  disclosureNote: string | null;
}

export interface BgRemovalRunOptions {
  focusMode?: SubjectFocusMode;
  routingMode?: RoutingMode;
  manualModelId?: ModelId;
  signal?: AbortSignal;
  onVisionAnalysis?: (analysis: VisionAnalysisResult) => void;
  onMetadata?: (meta: BgRemovalMetadata) => void;
}

interface WorkerInferenceResult {
  modelUsed: ModelId;
  backendUsed: 'webgpu' | 'wasm';
  primaryAlphaBuffer: ArrayBuffer;
  primaryW: number;
  primaryH: number;
  secondaryAlphaBuffer?: ArrayBuffer;
  secondaryW?: number;
  secondaryH?: number;
  roiAlphaBuffer?: ArrayBuffer;
  roiW?: number;
  roiH?: number;
}

interface WorkerResponseMessage {
  type: 'progress' | 'preloaded' | 'result' | 'error';
  requestId: number;
  key?: string;
  current?: number;
  total?: number;
  modelUsed?: ModelId;
  backendUsed?: 'webgpu' | 'wasm';
  primaryAlphaBuffer?: ArrayBuffer;
  primaryW?: number;
  primaryH?: number;
  secondaryAlphaBuffer?: ArrayBuffer;
  secondaryW?: number;
  secondaryH?: number;
  roiAlphaBuffer?: ArrayBuffer;
  roiW?: number;
  roiH?: number;
  error?: string;
}

interface PendingJob {
  onRawProgress?: (key: string, current: number, total: number) => void;
  resolve: (value: WorkerInferenceResult | void) => void;
  reject: (err: Error) => void;
}

interface PadRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

let bgWorker: Worker | null = null;
let workerCreationFailed = false;
let nextRequestId = 1;
const pendingJobs = new Map<number, PendingJob>();
const preloadPromises = new Map<string, Promise<void>>();
let activeInferenceChain: Promise<void> = Promise.resolve();

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

export class BgRemovalAbortedError extends Error {
  constructor() {
    super('Background removal was cancelled.');
    this.name = 'BgRemovalAbortedError';
  }
}

function resetWorkerWithError(reason: string): void {
  if (bgWorker) {
    try {
      bgWorker.terminate();
    } catch {
      // ignore
    }
    bgWorker = null;
  }
  const err = new Error(reason);
  pendingJobs.forEach((job) => job.reject(err));
  pendingJobs.clear();
  preloadPromises.clear();
}

export function cancelActiveBackgroundRemoval(): void {
  resetWorkerWithError('Background removal was cancelled.');
}

function getOrCreateWorker(): Worker | null {
  if (workerCreationFailed || typeof Worker === 'undefined') return null;
  if (bgWorker) return bgWorker;
  try {
    const worker = new Worker(new URL('./bgRemoval.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event: MessageEvent<WorkerResponseMessage>) => {
      const msg = event.data;
      const job = pendingJobs.get(msg.requestId);
      if (!job) return;

      if (msg.type === 'progress') {
        if (msg.key && typeof msg.current === 'number' && typeof msg.total === 'number') {
          job.onRawProgress?.(msg.key, msg.current, msg.total);
        }
        return;
      }

      pendingJobs.delete(msg.requestId);
      if (msg.type === 'error') {
        job.reject(new Error(msg.error || 'Background removal failed.'));
      } else if (msg.type === 'preloaded') {
        job.resolve();
      } else if (
        msg.type === 'result' &&
        msg.primaryAlphaBuffer &&
        msg.primaryW &&
        msg.primaryH &&
        msg.modelUsed &&
        msg.backendUsed
      ) {
        job.resolve({
          modelUsed: msg.modelUsed,
          backendUsed: msg.backendUsed,
          primaryAlphaBuffer: msg.primaryAlphaBuffer,
          primaryW: msg.primaryW,
          primaryH: msg.primaryH,
          secondaryAlphaBuffer: msg.secondaryAlphaBuffer,
          secondaryW: msg.secondaryW,
          secondaryH: msg.secondaryH,
          roiAlphaBuffer: msg.roiAlphaBuffer,
          roiW: msg.roiW,
          roiH: msg.roiH,
        });
      } else {
        job.reject(new Error('Background worker returned an incomplete result.'));
      }
    };
    worker.onerror = () => {
      resetWorkerWithError('Background worker stopped unexpectedly.');
    };
    bgWorker = worker;
    return worker;
  } catch {
    workerCreationFailed = true;
    return null;
  }
}

export function preloadBackgroundRemovalEngine(
  quality: BgQualityMode = 'fast',
  _includePortrait = false
): void {
  preloadVisionDetectors();
  void detectDeviceCapabilities().then((caps) => {
    if (caps.lowMemory) return;
    const plan = selectModelPlan({
      routingMode: quality === 'hd' ? 'quality' : 'auto',
      imageWidth: 1024,
      imageHeight: 1024,
      hasHumanSubject: false,
      categoryHint: 'auto',
      capabilities: caps,
    });
    const key = `${plan.primaryModel.id}:${plan.preferredBackend}`;
    if (preloadPromises.has(key)) return;

    const worker = getOrCreateWorker();
    if (!worker) return;

    const promise = new Promise<void>((resolve, reject) => {
      const requestId = nextRequestId++;
      pendingJobs.set(requestId, {
        resolve: () => resolve(),
        reject,
      });
      worker.postMessage({
        type: 'preload',
        requestId,
        modelId: plan.primaryModel.id,
        preferredBackend: plan.preferredBackend,
      });
    }).catch(() => {
      preloadPromises.delete(key);
    });
    preloadPromises.set(key, promise);
  });
}

function yieldToPaint(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 16);
    }
  });
}

function preparePaddedModelInput(
  sourceImage: HTMLImageElement,
  origW: number,
  origH: number,
  inferDim: number
): {rgba: Uint8ClampedArray; padRect: PadRect} {
  const aspect = origW / Math.max(1, origH);
  const needsAspectPreserve = aspect < 0.72 || aspect > 1.38;

  const canvas = document.createElement('canvas');
  canvas.width = inferDim;
  canvas.height = inferDim;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) throw new Error('Canvas context unavailable.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  let padRect: PadRect = {x: 0, y: 0, w: inferDim, h: inferDim};

  if (needsAspectPreserve) {
    // Ultra-fast 2-step downscale->upscale soft backdrop (~1ms vs 300-600ms for CPU ctx.filter blur)
    const tinyW = 24;
    const tinyH = 24;
    const tinyCanvas = document.createElement('canvas');
    tinyCanvas.width = tinyW;
    tinyCanvas.height = tinyH;
    const tCtx = tinyCanvas.getContext('2d');
    if (tCtx) {
      const coverScale = Math.max(tinyW / origW, tinyH / origH);
      const covW = origW * coverScale;
      const covH = origH * coverScale;
      tCtx.fillStyle = '#ffffff';
      tCtx.fillRect(0, 0, tinyW, tinyH);
      tCtx.drawImage(sourceImage, (tinyW - covW) / 2, (tinyH - covH) / 2, covW, covH);
      ctx.drawImage(tinyCanvas, 0, 0, inferDim, inferDim);
      tinyCanvas.width = 0;
      tinyCanvas.height = 0;
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, inferDim, inferDim);
    }

    const fitScale = Math.min(inferDim / origW, inferDim / origH);
    const drawW = Math.max(1, Math.round(origW * fitScale));
    const drawH = Math.max(1, Math.round(origH * fitScale));
    const drawX = Math.floor((inferDim - drawW) / 2);
    const drawY = Math.floor((inferDim - drawH) / 2);
    ctx.drawImage(sourceImage, drawX, drawY, drawW, drawH);
    padRect = {x: drawX, y: drawY, w: drawW, h: drawH};
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, inferDim, inferDim);
    ctx.drawImage(sourceImage, 0, 0, inferDim, inferDim);
  }

  const rgba = new Uint8ClampedArray(ctx.getImageData(0, 0, inferDim, inferDim).data);
  canvas.width = 0;
  canvas.height = 0;
  return {rgba, padRect};
}

function prepareModnetInput(
  sourceImage: HTMLImageElement,
  origW: number,
  origH: number,
  quality: BgQualityMode
) {
  const shortTarget = quality === 'hd' ? 576 : 512;
  const maxLong = 896;
  const baseScale = shortTarget / Math.max(1, Math.min(origW, origH));
  let targetW = Math.round(origW * baseScale);
  let targetH = Math.round(origH * baseScale);
  if (Math.max(targetW, targetH) > maxLong) {
    const capScale = maxLong / Math.max(targetW, targetH);
    targetW = Math.round(targetW * capScale);
    targetH = Math.round(targetH * capScale);
  }
  const width = Math.max(256, Math.round(targetW / 32) * 32);
  const height = Math.max(256, Math.round(targetH / 32) * 32);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) throw new Error('Canvas context unavailable.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceImage, 0, 0, width, height);
  const rgba = new Uint8ClampedArray(ctx.getImageData(0, 0, width, height).data);
  canvas.width = 0;
  canvas.height = 0;
  return {rgba, width, height};
}

function computePaddedRoiBox(
  analysis: VisionAnalysisResult
): {x: number; y: number; width: number; height: number} | null {
  const box = analysis.primarySubjectBox;
  if (!box) return null;
  const area = box.width * box.height;
  if (area >= 0.48 || box.width <= 0.04 || box.height <= 0.04) return null;

  const padX = Math.max(0.08, box.width * 0.24);
  const padTop = Math.max(0.08, box.height * (analysis.hasHumanSubject ? 0.28 : 0.22));
  const padBot = Math.max(0.08, box.height * 0.2);

  const x0 = clamp01(box.x - padX);
  const y0 = clamp01(box.y - padTop);
  const x1 = clamp01(box.x + box.width + padX);
  const y1 = clamp01(box.y + box.height + padBot);
  return {
    x: x0,
    y: y0,
    width: Math.max(0.08, x1 - x0),
    height: Math.max(0.08, y1 - y0),
  };
}

function prepareRoiInput(
  sourceImage: HTMLImageElement,
  origW: number,
  origH: number,
  roiBox: {x: number; y: number; width: number; height: number},
  inferDim: number
) {
  const sx = Math.max(0, Math.floor(roiBox.x * origW));
  const sy = Math.max(0, Math.floor(roiBox.y * origH));
  const sw = Math.max(16, Math.min(origW - sx, Math.ceil(roiBox.width * origW)));
  const sh = Math.max(16, Math.min(origH - sy, Math.ceil(roiBox.height * origH)));

  const canvas = document.createElement('canvas');
  canvas.width = inferDim;
  canvas.height = inferDim;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) throw new Error('Canvas context unavailable.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, inferDim, inferDim);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceImage, sx, sy, sw, sh, 0, 0, inferDim, inferDim);

  const rgba = new Uint8ClampedArray(ctx.getImageData(0, 0, inferDim, inferDim).data);
  canvas.width = 0;
  canvas.height = 0;
  return {rgba, width: inferDim, height: inferDim};
}

function captureGuideRgba(
  sourceImage: HTMLImageElement,
  maskW: number,
  maskH: number
): Uint8ClampedArray | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = maskW;
    canvas.height = maskH;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    if (!ctx) return null;
    ctx.drawImage(sourceImage, 0, 0, maskW, maskH);
    const data = new Uint8ClampedArray(ctx.getImageData(0, 0, maskW, maskH).data);
    canvas.width = 0;
    canvas.height = 0;
    return data;
  } catch {
    return null;
  }
}

function resampleAlphaRegionToMaskFloat(
  srcAlphaBytes: Uint8Array,
  srcW: number,
  srcH: number,
  cropRect: PadRect,
  dstW: number,
  dstH: number
): Float32Array {
  const dst = new Float32Array(dstW * dstH);
  const scaleX = cropRect.w > 1 ? (cropRect.w - 1) / Math.max(1, dstW - 1) : 0;
  const scaleY = cropRect.h > 1 ? (cropRect.h - 1) / Math.max(1, dstH - 1) : 0;
  for (let y = 0; y < dstH; y++) {
    const sy = Math.min(srcH - 1, Math.max(0, cropRect.y + y * scaleY));
    const y0 = Math.floor(sy);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const wy = sy - y0;
    const wy0 = 1 - wy;
    const row0 = y0 * srcW;
    const row1 = y1 * srcW;
    const outRow = y * dstW;
    for (let x = 0; x < dstW; x++) {
      const sx = Math.min(srcW - 1, Math.max(0, cropRect.x + x * scaleX));
      const x0 = Math.floor(sx);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const wx = sx - x0;
      const v00 = srcAlphaBytes[row0 + x0];
      const v10 = srcAlphaBytes[row0 + x1];
      const v01 = srcAlphaBytes[row1 + x0];
      const v11 = srcAlphaBytes[row1 + x1];
      const top = v00 * (1 - wx) + v10 * wx;
      const bot = v01 * (1 - wx) + v11 * wx;
      dst[outRow + x] = (top * wy0 + bot * wy) / 255;
    }
  }
  return dst;
}

function deriveCategoryHint(
  focusMode: SubjectFocusMode,
  analysis: VisionAnalysisResult
): ImageCategoryHint {
  if (focusMode === 'portrait') return 'portrait';
  if (focusMode === 'object') return 'object';
  if (analysis.hasHumanSubject) return 'portrait';
  if (analysis.objects.length >= 2) return 'complex';
  if (analysis.objects.length === 1) return 'product';
  return 'auto';
}

async function dispatchWorkerInference(
  worker: Worker,
  params: {
    primaryModelId: ModelId;
    fallbackModelId: ModelId;
    secondaryModelId: ModelId | null;
    preferredBackend: ExecutionBackend;
    lowMemory: boolean;
    primaryRgba: Uint8ClampedArray;
    primaryDim: number;
    fallbackInput: {rgba: Uint8ClampedArray; dim: number} | null;
    roiInput: {rgba: Uint8ClampedArray; width: number; height: number} | null;
    secondaryInput: {rgba: Uint8ClampedArray; width: number; height: number} | null;
    onRawProgress: (key: string, current: number, total: number) => void;
    signal?: AbortSignal;
  }
): Promise<WorkerInferenceResult> {
  if (params.signal?.aborted) {
    throw new BgRemovalAbortedError();
  }

  const requestId = nextRequestId++;
  // Zero-copy transfer: hand ArrayBuffers directly to worker without cloning multi-MB pixel arrays
  const primaryBuf = params.primaryRgba.buffer as ArrayBuffer;
  const fallbackBuf = params.fallbackInput
    ? (params.fallbackInput.rgba.buffer as ArrayBuffer)
    : undefined;
  const roiBuf = params.roiInput ? (params.roiInput.rgba.buffer as ArrayBuffer) : undefined;
  const secondaryBuf = params.secondaryInput
    ? (params.secondaryInput.rgba.buffer as ArrayBuffer)
    : undefined;

  const transferables: ArrayBuffer[] = [primaryBuf];
  if (fallbackBuf && fallbackBuf !== primaryBuf) transferables.push(fallbackBuf);
  if (roiBuf) transferables.push(roiBuf);
  if (secondaryBuf) transferables.push(secondaryBuf);

  return new Promise<WorkerInferenceResult>((resolve, reject) => {
    const onAbort = () => {
      pendingJobs.delete(requestId);
      resetWorkerWithError('Background removal was cancelled.');
      reject(new BgRemovalAbortedError());
    };

    params.signal?.addEventListener('abort', onAbort, {once: true});

    pendingJobs.set(requestId, {
      onRawProgress: params.onRawProgress,
      resolve: (val) => {
        params.signal?.removeEventListener('abort', onAbort);
        if (val && typeof val === 'object') resolve(val);
        else reject(new Error('Invalid worker response.'));
      },
      reject: (err) => {
        params.signal?.removeEventListener('abort', onAbort);
        reject(err);
      },
    });

    worker.postMessage(
      {
        type: 'run',
        requestId,
        primaryModelId: params.primaryModelId,
        fallbackModelId: params.fallbackModelId,
        secondaryModelId: params.secondaryModelId,
        preferredBackend: params.preferredBackend,
        lowMemory: params.lowMemory,
        primaryRgbaBuffer: primaryBuf,
        primaryW: params.primaryDim,
        primaryH: params.primaryDim,
        fallbackRgbaBuffer: fallbackBuf,
        fallbackW: params.fallbackInput?.dim,
        fallbackH: params.fallbackInput?.dim,
        roiRgbaBuffer: roiBuf,
        roiW: params.roiInput?.width,
        roiH: params.roiInput?.height,
        secondaryRgbaBuffer: secondaryBuf,
        secondaryW: params.secondaryInput?.width,
        secondaryH: params.secondaryInput?.height,
      },
      transferables
    );
  });
}

export async function runLocalAiBackgroundRemoval(
  sourceImage: HTMLImageElement,
  onProgress?: (p: BgRemovalProgress) => void,
  quality: BgQualityMode = 'fast',
  options?: BgRemovalRunOptions
): Promise<HTMLCanvasElement> {
  let releaseLock!: () => void;
  const previous = activeInferenceChain;
  activeInferenceChain = new Promise<void>((resolve) => {
    releaseLock = resolve;
  });
  await previous;

  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let maxReportedPct = 0;
  let lastStageLabel = '';
  let currentModelLabel = '';
  let currentBackendLabel = '';

  const emitProgress = (stage: string, pct: number) => {
    const safePct = Math.min(100, Math.max(maxReportedPct, Math.round(pct)));
    if (safePct === maxReportedPct && stage === lastStageLabel) return;
    maxReportedPct = safePct;
    lastStageLabel = stage;
    onProgress?.({
      stage,
      progress: safePct,
      modelLabel: currentModelLabel || undefined,
      backendLabel: currentBackendLabel || undefined,
    });
  };

  try {
    if (options?.signal?.aborted) {
      throw new BgRemovalAbortedError();
    }

    const focusMode: SubjectFocusMode = options?.focusMode ?? 'auto';
    const routingMode: RoutingMode =
      options?.routingMode ?? (quality === 'hd' ? 'quality' : 'fast');

    emitProgress('Starting fast AI cutout...', 6);
    const capsPromise = detectDeviceCapabilities();
    const origW = Math.max(1, sourceImage.naturalWidth || sourceImage.width || 1024);
    const origH = Math.max(1, sourceImage.naturalHeight || sourceImage.height || 1024);

    // Kick off MediaPipe face/object scan immediately in PARALLEL with ONNX worker startup
    const analysisPromise: Promise<VisionAnalysisResult> = analyzeImageSubjects(sourceImage)
      .then((res) => {
        options?.onVisionAnalysis?.(res);
        return res;
      })
      .catch(() => ({
        faces: [],
        objects: [],
        hasHumanSubject: focusMode === 'portrait',
        primarySubjectBox: null,
        summaryLabel: 'Auto Subject Segmentation',
      }));

    const caps = await capsPromise;
    if (options?.signal?.aborted) {
      throw new BgRemovalAbortedError();
    }

    // Only block on MediaPipe BEFORE worker dispatch in explicit Quality mode (for ROI & BiRefNet routing).
    // In Auto / Fast / Manual modes, dispatch ONNX immediately at t≈0 while MediaPipe finishes in parallel!
    const preAnalysis: VisionAnalysisResult | null =
      routingMode === 'quality' ? await analysisPromise : null;

    const categoryHint = preAnalysis
      ? deriveCategoryHint(focusMode, preAnalysis)
      : focusMode === 'portrait'
        ? 'portrait'
        : focusMode === 'object'
          ? 'object'
          : 'auto';
    const plan = selectModelPlan({
      routingMode,
      manualModelId: options?.manualModelId,
      imageWidth: origW,
      imageHeight: origH,
      hasHumanSubject: preAnalysis ? preAnalysis.hasHumanSubject : focusMode === 'portrait',
      categoryHint,
      capabilities: caps,
    });

    currentModelLabel = plan.primaryModel.displayName;
    currentBackendLabel = plan.preferredBackend === 'webgpu' ? 'WebGPU' : 'WASM';

    const roiBox = plan.runRoiPass && preAnalysis ? computePaddedRoiBox(preAnalysis) : null;
    const maskScale = Math.min(1, plan.maxMaskDim / Math.max(origW, origH));
    const maskW = Math.max(1, Math.round(origW * maskScale));
    const maskH = Math.max(1, Math.round(origH * maskScale));

    emitProgress(
      `Running ${plan.primaryModel.displayName} (${currentBackendLabel})...`,
      12
    );

    const primaryPrep = preparePaddedModelInput(
      sourceImage,
      origW,
      origH,
      plan.primaryModel.inputDim
    );
    const primaryPadRect = primaryPrep.padRect;

    const secondaryInput = plan.secondaryPortraitRefiner
      ? prepareModnetInput(sourceImage, origW, origH, quality)
      : null;
    const roiInput =
      roiBox && plan.primaryModel.id !== 'birefnet-lite-512'
        ? prepareRoiInput(sourceImage, origW, origH, roiBox, plan.primaryModel.inputDim)
        : null;

    const fetchAssets = new Map<string, {current: number; total: number}>();
    const handleRawProgress = (key: string, current: number, total: number) => {
      if (key.includes('fetch:')) {
        if (total > 0) {
          fetchAssets.set(key, {current: Math.min(current, total), total});
          let sumCurrent = 0;
          let sumTotal = 0;
          fetchAssets.forEach((entry) => {
            sumCurrent += entry.current;
            sumTotal += entry.total;
          });
          const ratio = sumTotal > 0 ? Math.min(1, sumCurrent / sumTotal) : 0;
          const pct = Math.min(64, Math.max(14, Math.round(14 + ratio * 50)));
          const modelSlug = key.split(':')[1] || '';
          const modelInfo = COMMERCIAL_MODEL_REGISTRY[modelSlug as ModelId];
          const label = modelInfo ? modelInfo.displayName : 'AI model';
          emitProgress(`Downloading ${label} (${Math.round(ratio * 100)}%)...`, pct);
        }
        return;
      }

      if (key.includes('compute:primary')) {
        emitProgress(`Segmenting with ${plan.primaryModel.displayName}...`, 68);
      } else if (key.includes('compute:fallback')) {
        emitProgress('Retrying on memory-safe WASM engine...', 70);
      } else if (key.includes('compute:roi')) {
        emitProgress('Refining zoomed subject region...', 78);
      } else if (key.includes('compute:portrait')) {
        emitProgress('Refining hair & portrait alpha matte...', 86);
      } else if (key.includes('compute:done')) {
        emitProgress('Finishing neural inference...', 90);
      }
    };

    const worker = getOrCreateWorker();
    if (!worker) {
      throw new Error(
        'Your browser does not support Web Workers required for safe on-device AI processing.'
      );
    }

    // Start ONNX worker inference AND portrait confidence map concurrently!
    const workerPromise = dispatchWorkerInference(worker, {
      primaryModelId: plan.primaryModel.id,
      fallbackModelId: plan.fallbackModel.id,
      secondaryModelId: plan.secondaryPortraitRefiner?.id ?? null,
      preferredBackend: plan.preferredBackend,
      lowMemory: caps.lowMemory,
      primaryRgba: primaryPrep.rgba,
      primaryDim: plan.primaryModel.inputDim,
      fallbackInput: null, // Prepared lazily ONLY if primary fails
      roiInput,
      secondaryInput,
      onRawProgress: handleRawProgress,
      signal: options?.signal,
    });

    // While worker runs in the background thread, finish face/object analysis + portrait map in parallel!
    const portraitMapsPromise =
      routingMode === 'fast'
        ? Promise.resolve(null)
        : analysisPromise.then((res) => {
            const wantsPortrait =
              focusMode === 'portrait' || (focusMode === 'auto' && res.hasHumanSubject);
            return wantsPortrait ? extractPortraitConfidenceMaps(sourceImage, maskW, maskH) : null;
          });

    let inferRes: WorkerInferenceResult;
    let fallbackPadRect: PadRect | null = null;
    try {
      inferRes = await workerPromise;
    } catch (workerErr) {
      if (workerErr instanceof BgRemovalAbortedError || options?.signal?.aborted) {
        throw new BgRemovalAbortedError();
      }
      const freshWorker = getOrCreateWorker();
      if (!freshWorker) {
        throw workerErr;
      }
      emitProgress('Recovering memory & retrying fast cutout...', Math.max(maxReportedPct, 68));
      const recoveryPrep = preparePaddedModelInput(
        sourceImage,
        origW,
        origH,
        plan.fallbackModel.inputDim
      );
      fallbackPadRect = recoveryPrep.padRect;
      inferRes = await dispatchWorkerInference(freshWorker, {
        primaryModelId: plan.fallbackModel.id,
        fallbackModelId: plan.fallbackModel.id,
        secondaryModelId: null,
        preferredBackend: 'wasm',
        lowMemory: true,
        primaryRgba: recoveryPrep.rgba,
        primaryDim: plan.fallbackModel.inputDim,
        fallbackInput: null,
        roiInput: null,
        secondaryInput: null,
        onRawProgress: handleRawProgress,
        signal: options?.signal,
      });
    }

    const [analysis, awaitedPortraitMaps] = await Promise.all([
      analysisPromise,
      portraitMapsPromise,
    ]);
    let portraitMaps = awaitedPortraitMaps;

    const usedPadRect =
      inferRes.modelUsed === plan.primaryModel.id
        ? primaryPadRect
        : fallbackPadRect ?? primaryPadRect;
    const usedInputDim =
      inferRes.modelUsed === plan.primaryModel.id
        ? plan.primaryModel.inputDim
        : plan.fallbackModel.inputDim;

    if (options?.signal?.aborted) {
      throw new BgRemovalAbortedError();
    }

    const isPortraitMode =
      focusMode === 'portrait' || (focusMode === 'auto' && analysis.hasHumanSubject);
    const usedSpec = COMMERCIAL_MODEL_REGISTRY[inferRes.modelUsed];
    currentModelLabel = usedSpec.displayName;
    currentBackendLabel = inferRes.backendUsed === 'webgpu' ? 'WebGPU' : 'WASM';

    emitProgress('Refining edges...', 93);
    await yieldToPaint();

    const scaledPadRect: PadRect = {
      x: (usedPadRect.x / usedInputDim) * inferRes.primaryW,
      y: (usedPadRect.y / usedInputDim) * inferRes.primaryH,
      w: (usedPadRect.w / usedInputDim) * inferRes.primaryW,
      h: (usedPadRect.h / usedInputDim) * inferRes.primaryH,
    };
    let fusedAlpha = resampleAlphaRegionToMaskFloat(
      new Uint8Array(inferRes.primaryAlphaBuffer),
      inferRes.primaryW,
      inferRes.primaryH,
      scaledPadRect,
      maskW,
      maskH
    );

    // Blend ROI subject zoom pass when available
    if (inferRes.roiAlphaBuffer && inferRes.roiW && inferRes.roiH && roiBox) {
      const rx0 = Math.max(0, Math.floor(roiBox.x * maskW));
      const ry0 = Math.max(0, Math.floor(roiBox.y * maskH));
      const rw = Math.max(1, Math.min(maskW - rx0, Math.ceil(roiBox.width * maskW)));
      const rh = Math.max(1, Math.min(maskH - ry0, Math.ceil(roiBox.height * maskH)));
      const roiFloat = resampleAlphaRegionToMaskFloat(
        new Uint8Array(inferRes.roiAlphaBuffer),
        inferRes.roiW,
        inferRes.roiH,
        {x: 0, y: 0, w: inferRes.roiW, h: inferRes.roiH},
        rw,
        rh
      );
      const featherX = Math.max(8, rw * 0.12);
      const featherY = Math.max(8, rh * 0.12);
      for (let ly = 0; ly < rh; ly++) {
        const wy = Math.min(1, ly / featherY, (rh - 1 - ly) / featherY);
        const maskRow = (ry0 + ly) * maskW;
        const roiRow = ly * rw;
        for (let lx = 0; lx < rw; lx++) {
          const wx = Math.min(1, lx / featherX, (rw - 1 - lx) / featherX);
          const blend = Math.min(wy, wx);
          if (blend <= 0) continue;
          const mIdx = maskRow + rx0 + lx;
          const gVal = fusedAlpha[mIdx];
          const rVal = roiFloat[roiRow + lx];
          const targetVal = rVal > gVal ? rVal * 0.78 + gVal * 0.22 : rVal * 0.65 + gVal * 0.35;
          fusedAlpha[mIdx] = clamp01(gVal * (1 - blend) + targetVal * blend);
        }
      }
    }

    // Fuse optional MODNet secondary matting + MediaPipe Selfie Multiclass
    let modnetFloat: Float32Array | null = null;
    if (inferRes.secondaryAlphaBuffer && inferRes.secondaryW && inferRes.secondaryH) {
      modnetFloat = resampleAlphaRegionToMaskFloat(
        new Uint8Array(inferRes.secondaryAlphaBuffer),
        inferRes.secondaryW,
        inferRes.secondaryH,
        {x: 0, y: 0, w: inferRes.secondaryW, h: inferRes.secondaryH},
        maskW,
        maskH
      );
    }

    if (isPortraitMode && (modnetFloat || portraitMaps)) {
      const total = maskW * maskH;
      for (let i = 0; i < total; i++) {
        const o = fusedAlpha[i];
        const m = modnetFloat ? modnetFloat[i] : o;
        const s = portraitMaps ? portraitMaps.humanProb[i] : 0;
        const fh = portraitMaps ? portraitMaps.faceHairProb[i] : 0;

        let next = o;
        if (m >= 0.42 && (o >= 0.08 || s >= 0.36)) {
          next = Math.max(o, o * 0.38 + m * 0.62);
        }
        if (fh >= 0.34 && (m >= 0.22 || o >= 0.16)) {
          next = Math.max(next, Math.min(1, Math.max(m, s * 0.85) * 0.92));
        }
        if (o < 0.11 && s < 0.28 && m < 0.42) {
          next = Math.min(next, o * 0.5);
        }
        fusedAlpha[i] = clamp01(next);
      }
    }

    // Human face sanctuary protection
    if (analysis.faces.length > 0) {
      for (const face of analysis.faces) {
        const cx = (face.x + face.width * 0.5) * maskW;
        const cy = (face.y + face.height * 0.43) * maskH;
        const rx = Math.max(8, face.width * 0.58 * maskW);
        const ry = Math.max(10, face.height * 0.72 * maskH);
        const x0 = Math.max(0, Math.floor(cx - rx * 1.1));
        const x1 = Math.min(maskW - 1, Math.ceil(cx + rx * 1.1));
        const y0 = Math.max(0, Math.floor(cy - ry * 1.1));
        const y1 = Math.min(maskH - 1, Math.ceil(cy + ry * 1.1));

        for (let y = y0; y <= y1; y++) {
          const dy = (y - cy) / ry;
          const dy2 = dy * dy;
          const row = y * maskW;
          for (let x = x0; x <= x1; x++) {
            const dx = (x - cx) / rx;
            const d = Math.sqrt(dx * dx + dy2);
            if (d > 1.05) continue;
            const idx = row + x;
            const mVal = modnetFloat ? modnetFloat[idx] : 0;
            const fhVal = portraitMaps ? portraitMaps.faceHairProb[idx] : 0;
            const sVal = portraitMaps ? portraitMaps.humanProb[idx] : 0;

            if (d <= 0.74) {
              const coreTrust = d <= 0.52 || mVal >= 0.28 || fhVal >= 0.24 || sVal >= 0.3;
              if (coreTrust) {
                const floor = d <= 0.54 ? 0.98 : 0.94;
                fusedAlpha[idx] = Math.max(fusedAlpha[idx], floor);
              }
            } else {
              const t = 1 - (d - 0.74) / 0.31;
              const edgeBoost = Math.max(mVal, fhVal, sVal * 0.9) * Math.min(1, t * 1.15);
              fusedAlpha[idx] = clamp01(Math.max(fusedAlpha[idx], edgeBoost));
            }
          }
        }
      }
    }

    modnetFloat = null;
    portraitMaps = null;

    // Dual-axis enclosed hole filling + connected-component speck removal
    const holeFillBoxes = [
      ...analysis.objects.filter((o) => o.score >= 0.35),
      ...(analysis.primarySubjectBox && !isPortraitMode ? [analysis.primarySubjectBox] : []),
    ];
    fillInteriorHolesInsideBoxes(fusedAlpha, maskW, maskH, holeFillBoxes);
    removeSmallForegroundSpecks(fusedAlpha, maskW, maskH, 0.0012);

    // Edge-aware He-Sun-Tang guided filter for hair/fur/glass boundary refinement
    const guideRgba = captureGuideRgba(sourceImage, maskW, maskH);
    if (guideRgba) {
      fusedAlpha = applyGuidedAlphaFilter(fusedAlpha, guideRgba, maskW, maskH, {
        radius: routingMode === 'fast' ? 1 : isPortraitMode ? 3 : 2,
        eps: isPortraitMode ? 0.002 : 0.003,
      });
    }

    // Honest mask validation: NEVER return an unchanged/empty image claiming background removal succeeded
    const metrics = evaluateAlphaMask(fusedAlpha, maskW, maskH);
    if (metrics.isEmptyMask) {
      throw new Error(
        'No clear foreground subject was detected by the AI model. Try selecting a different model or Face/Object focus.'
      );
    }
    if (metrics.isFullMask) {
      throw new Error(
        'The AI model could not separate the foreground from the background. Try HD/Quality mode, BiRefNet Lite, or a clearer contrast photo.'
      );
    }

    // Convert float alpha to refined RGBA mask canvas preserving soft translucent regions
    const rawMaskBytes = new Uint8ClampedArray(new ArrayBuffer(maskW * maskH * 4));
    for (let i = 0; i < maskW * maskH; i++) {
      const p = i * 4;
      rawMaskBytes[p] = 255;
      rawMaskBytes[p + 1] = 255;
      rawMaskBytes[p + 2] = 255;
      rawMaskBytes[p + 3] = Math.min(255, Math.max(0, Math.round(fusedAlpha[i] * 255)));
    }
    refineAlphaMaskBytesInPlace(rawMaskBytes, maskW, maskH, {
      preserveTranslucent: true,
    });

    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = maskW;
    maskCanvas.height = maskH;
    const mCtx = maskCanvas.getContext('2d');
    if (!mCtx) throw new Error('Mask canvas context unavailable.');
    mCtx.putImageData(new ImageData(rawMaskBytes, maskW, maskH), 0, 0);

    const elapsedMs = Math.round(
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt
    );

    options?.onMetadata?.({
      modelUsed: usedSpec.id,
      modelDisplayName: usedSpec.displayName,
      license: usedSpec.license,
      backendUsed: inferRes.backendUsed,
      elapsedMs,
      metrics,
      disclosureNote: plan.disclosureNote,
    });

    emitProgress('Cutout ready!', 100);
    return maskCanvas;
  } finally {
    releaseLock();
  }
}

export interface BrushOptions {
  hardness?: number; // 0..100 (0 = soft feather, 100 = crisp hard edge)
  opacity?: number; // 10..100
}

export function paintMaskBrush(
  maskCanvas: HTMLCanvasElement,
  normX: number,
  normY: number,
  brushRadiusPx: number,
  mode: 'erase' | 'restore',
  options?: BrushOptions
) {
  const ctx = maskCanvas.getContext('2d');
  if (!ctx) return;
  const x = normX * maskCanvas.width;
  const y = normY * maskCanvas.height;
  const r = Math.max(2, brushRadiusPx);
  const hardness = Math.min(1, Math.max(0, (options?.hardness ?? 55) / 100));
  const opacity = Math.min(1, Math.max(0.05, (options?.opacity ?? 100) / 100));
  const innerStop = Math.min(0.98, Math.max(0.05, hardness));

  ctx.save();
  ctx.globalCompositeOperation = mode === 'erase' ? 'destination-out' : 'source-over';
  const grad = ctx.createRadialGradient(x, y, r * innerStop, x, y, r);
  grad.addColorStop(0, `rgba(255, 255, 255, ${opacity})`);
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
