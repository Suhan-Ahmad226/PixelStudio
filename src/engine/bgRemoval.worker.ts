/// <reference lib="webworker" />

import {
  COMMERCIAL_MODEL_REGISTRY,
  ExecutionBackend,
  ModelId,
  ModelSpec,
} from './modelRouter';

interface WorkerRunRequest {
  type: 'run';
  requestId: number;
  primaryModelId: ModelId;
  fallbackModelId: ModelId;
  secondaryModelId?: ModelId | null;
  preferredBackend: ExecutionBackend;
  lowMemory?: boolean;
  primaryRgbaBuffer: ArrayBuffer;
  primaryW: number;
  primaryH: number;
  fallbackRgbaBuffer?: ArrayBuffer;
  fallbackW?: number;
  fallbackH?: number;
  roiRgbaBuffer?: ArrayBuffer;
  roiW?: number;
  roiH?: number;
  secondaryRgbaBuffer?: ArrayBuffer;
  secondaryW?: number;
  secondaryH?: number;
}

interface WorkerPreloadRequest {
  type: 'preload';
  requestId: number;
  modelId: ModelId;
  preferredBackend: ExecutionBackend;
}

type WorkerRequest = WorkerRunRequest | WorkerPreloadRequest;

const MODEL_CACHE_NAME = 'pixelstudio-onnx-models-v2';
const LEGACY_WORKBOX_MODEL_CACHE = 'hf-ormbg-models-cache';
let legacyCacheCleanup: Promise<void> | null = null;

async function getModelCache(): Promise<Cache> {
  if (typeof caches === 'undefined') {
    throw new Error('Browser model storage is unavailable.');
  }
  if (!legacyCacheCleanup) {
    legacyCacheCleanup = caches.delete(LEGACY_WORKBOX_MODEL_CACHE).then(() => undefined).catch(() => undefined);
  }
  await legacyCacheCleanup;
  return caches.open(MODEL_CACHE_NAME);
}

async function trimModelCache(cache: Cache, keepUrl: string): Promise<void> {
  try {
    const requests = await cache.keys();
    const entries = await Promise.all(requests.map(async (request) => {
      const response = await cache.match(request);
      return {
        request,
        cachedAt: Number(response?.headers.get('x-pixelstudio-cached-at') || 0),
      };
    }));
    entries.sort((a, b) => b.cachedAt - a.cachedAt);
    const keep = new Set<string>([
      keepUrl,
      ...entries.filter((entry) => entry.request.url !== keepUrl).slice(0, 1).map((entry) => entry.request.url),
    ]);
    await Promise.all(entries
      .filter((entry) => !keep.has(entry.request.url))
      .map((entry) => cache.delete(entry.request)));
  } catch {
    // Storage cleanup must never block image processing.
  }
}
const LOCAL_ORT_WASM_BASE = '/ort-wasm/';
const CDN_ORT_WASM_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/';

interface OrtTensorLike {
  dims: readonly number[];
  data: Float32Array | Uint16Array | ArrayLike<number>;
  type?: string;
  dispose?: () => void;
}

interface OrtSessionLike {
  readonly inputNames: readonly string[];
  readonly outputNames: readonly string[];
  run(feeds: Record<string, OrtTensorLike>): Promise<Record<string, OrtTensorLike>>;
  release(): Promise<void>;
}

interface OrtRuntimeLike {
  env?: {
    logLevel?: string;
    wasm?: {
      numThreads?: number;
      proxy?: boolean;
      wasmPaths?: string | {mjs?: string; wasm?: string};
    };
  };
  InferenceSession: {
    create(
      buffer: Uint8Array,
      options?: {
        executionProviders?: string[];
        graphOptimizationLevel?: string;
        executionMode?: string;
        enableCpuMemArena?: boolean;
        enableMemPattern?: boolean;
      }
    ): Promise<OrtSessionLike>;
  };
  Tensor: new (
    type: string,
    data: Float32Array,
    dims: readonly number[]
  ) => OrtTensorLike;
}

let chain: Promise<void> = Promise.resolve();
let resolvedWasmBase: string | null = null;
let ortWasmPromise: Promise<OrtRuntimeLike> | null = null;
let ortWebGpuPromise: Promise<OrtRuntimeLike> | null = null;

// Strictly ONE active heavy ONNX session at a time to prevent WASM/GPU OOM crashes.
let activeModelId: ModelId | null = null;
let activeBackend: 'webgpu' | 'wasm' | null = null;
let activeSession: OrtSessionLike | null = null;

function getSafeWasmThreads(): number {
  if (typeof self !== 'undefined' && self.crossOriginIsolated) {
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2;
    return Math.min(4, Math.max(1, cores));
  }
  return 1;
}

async function resolveOrtWasmBase(): Promise<string> {
  if (resolvedWasmBase) return resolvedWasmBase;
  try {
    const probe = await fetch(`${LOCAL_ORT_WASM_BASE}ort-wasm-simd-threaded.mjs`, {
      method: 'HEAD',
    });
    const ct = (probe.headers.get('content-type') || '').toLowerCase();
    if (probe.ok && !ct.includes('text/html')) {
      resolvedWasmBase = LOCAL_ORT_WASM_BASE;
      return resolvedWasmBase;
    }
  } catch {
    // Fall back to CDN
  }
  resolvedWasmBase = CDN_ORT_WASM_BASE;
  return resolvedWasmBase;
}

async function getOrtRuntime(backend: 'webgpu' | 'wasm'): Promise<OrtRuntimeLike> {
  const wasmBase = await resolveOrtWasmBase();

  if (backend === 'webgpu') {
    if (!ortWebGpuPromise) {
      ortWebGpuPromise = (async () => {
        const mod = await import('onnxruntime-web/webgpu');
        const ort = ((mod as unknown as {default?: OrtRuntimeLike}).default ??
          (mod as unknown as OrtRuntimeLike)) as OrtRuntimeLike;
        if (ort.env) {
          ort.env.logLevel = 'error';
          if (ort.env.wasm) {
            ort.env.wasm.numThreads = 1;
            ort.env.wasm.proxy = false;
            ort.env.wasm.wasmPaths = wasmBase;
          }
        }
        return ort;
      })().catch((err) => {
        ortWebGpuPromise = null;
        throw err;
      });
    }
    return ortWebGpuPromise;
  }

  if (!ortWasmPromise) {
    ortWasmPromise = (async () => {
      const mod = await import('onnxruntime-web/wasm');
      const ort = ((mod as unknown as {default?: OrtRuntimeLike}).default ??
        (mod as unknown as OrtRuntimeLike)) as OrtRuntimeLike;
      if (ort.env) {
        ort.env.logLevel = 'error';
        if (ort.env.wasm) {
          ort.env.wasm.numThreads = getSafeWasmThreads();
          ort.env.wasm.proxy = false;
          ort.env.wasm.wasmPaths = wasmBase;
        }
      }
      return ort;
    })().catch((err) => {
      ortWasmPromise = null;
      throw err;
    });
  }
  return ortWasmPromise;
}

async function releaseActiveSession(): Promise<void> {
  if (!activeSession) return;
  const sess = activeSession;
  activeSession = null;
  activeModelId = null;
  activeBackend = null;
  await sess.release().catch(() => {});
}

async function verifyModelIntegrity(spec: ModelSpec, bytes: Uint8Array): Promise<void> {
  if (!spec.artifactSha256) {
    throw new Error(`Blocked ${spec.displayName}: no published SHA-256 is recorded for this exact model artifact.`);
  }
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure model integrity verification is unavailable in this browser.');
  }
  const digestInput = new Uint8Array(bytes.byteLength);
  digestInput.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', digestInput.buffer);
  const actual = Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('');
  if (actual.toLowerCase() !== spec.artifactSha256.toLowerCase()) {
    throw new Error(`Integrity check failed for ${spec.displayName}; the model was rejected.`);
  }
}

async function fetchModelBytesWithCache(
  spec: ModelSpec,
  requestId: number,
  key: string
): Promise<Uint8Array> {
  if (typeof caches !== 'undefined') {
    try {
      const cache = await getModelCache();
      const cached = await cache.match(spec.onnxUrl);
      if (cached && cached.ok) {
        const buf = await cached.arrayBuffer();
        if (buf.byteLength > 1024 * 1024) {
          const cachedBytes = new Uint8Array(buf);
          try {
            await verifyModelIntegrity(spec, cachedBytes);
            self.postMessage({
              type: 'progress',
              requestId,
              key,
              current: buf.byteLength,
              total: buf.byteLength,
            });
            return cachedBytes;
          } catch {
            await cache.delete(spec.onnxUrl);
          }
        }
      }
    } catch {
      // Cache unavailable
    }
  }

  const response = await fetch(spec.onnxUrl, {mode: 'cors', credentials: 'omit'});
  if (!response.ok) {
    throw new Error(`Failed to download ${spec.displayName} (HTTP ${response.status}).`);
  }

  const totalHeader = Number(response.headers.get('content-length') || '0');
  const expectedTotal = totalHeader > 0 ? totalHeader : spec.approxBytes;

  let bytes: Uint8Array;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        self.postMessage({
          type: 'progress',
          requestId,
          key,
          current: received,
          total: Math.max(expectedTotal, received),
        });
      }
    }
    bytes = new Uint8Array(received);
    let offset = 0;
    for (let i = 0; i < chunks.length; i++) {
      bytes.set(chunks[i], offset);
      offset += chunks[i].byteLength;
    }
    chunks.length = 0;
  } else {
    const buf = await response.arrayBuffer();
    bytes = new Uint8Array(buf);
    self.postMessage({
      type: 'progress',
      requestId,
      key,
      current: bytes.byteLength,
      total: bytes.byteLength,
    });
  }

  await verifyModelIntegrity(spec, bytes);

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const blob = new Blob([bytes.buffer as ArrayBuffer], {type: 'application/octet-stream'});
      await cache.put(
        spec.onnxUrl,
        new Response(blob, {
          status: 200,
          headers: {
            'Content-Type': 'application/octet-stream',
            'x-pixelstudio-cached-at': String(Date.now()),
          },
        })
      );
      await trimModelCache(cache, spec.onnxUrl);
    } catch {
      // Ignore quota errors. The current run can still use the downloaded bytes.
    }
  }

  return bytes;
}

async function ensureSession(
  modelId: ModelId,
  preferredBackend: ExecutionBackend,
  lowMemory: boolean,
  requestId: number
): Promise<{session: OrtSessionLike; ort: OrtRuntimeLike; backendUsed: 'webgpu' | 'wasm'}> {
  const spec = COMMERCIAL_MODEL_REGISTRY[modelId];
  // Low-memory devices may still have a usable integrated/mobile GPU. Model
  // selection already constrains memory; let session creation decide support.
  const tryWebGpu = preferredBackend === 'webgpu';

  if (
    activeSession &&
    activeModelId === modelId &&
    activeBackend
  ) {
    const ort = await getOrtRuntime(activeBackend);
    return {session: activeSession, ort, backendUsed: activeBackend};
  }

  await releaseActiveSession();
  let modelBytes: Uint8Array | null = await fetchModelBytesWithCache(
    spec,
    requestId,
    `fetch:${modelId}`
  );

  try {
    if (tryWebGpu) {
      try {
        const gpuOrt = await getOrtRuntime('webgpu');
        const session = await gpuOrt.InferenceSession.create(modelBytes, {
          executionProviders: ['webgpu'],
          graphOptimizationLevel: 'all',
          enableCpuMemArena: false,
          enableMemPattern: true,
        });
        activeSession = session;
        activeModelId = modelId;
        activeBackend = 'webgpu';
        return {session, ort: gpuOrt, backendUsed: 'webgpu'};
      } catch {
        // Clean automatic fallback from WebGPU -> WASM
      }
    }

    const wasmOrt = await getOrtRuntime('wasm');
    const session = await wasmOrt.InferenceSession.create(modelBytes, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: lowMemory ? 'basic' : 'all',
      executionMode: 'sequential',
      enableCpuMemArena: false,
      enableMemPattern: !lowMemory,
    });
    activeSession = session;
    activeModelId = modelId;
    activeBackend = 'wasm';
    return {session, ort: wasmOrt, backendUsed: 'wasm'};
  } finally {
    modelBytes = null;
  }
}

function float16ToFloat32(h: number): number {
  const s = (h & 0x8000) >> 15;
  const e = (h & 0x7c00) >> 10;
  const f = h & 0x03ff;
  if (e === 0) {
    return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
  }
  if (e === 0x1f) {
    return f ? NaN : (s ? -1 : 1) * Infinity;
  }
  return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
}

function sigmoid(x: number): number {
  if (x >= 16) return 1;
  if (x <= -16) return 0;
  return 1 / (1 + Math.exp(-x));
}

async function runModelInference(
  session: OrtSessionLike,
  ort: OrtRuntimeLike,
  spec: ModelSpec,
  rgbaBuffer: ArrayBuffer,
  width: number,
  height: number
): Promise<{alphaBuffer: ArrayBuffer; w: number; h: number}> {
  const rgba = new Uint8ClampedArray(rgbaBuffer);
  const stride = width * height;
  const f32 = new Float32Array(3 * stride);
  const [meanR, meanG, meanB] = spec.normMean;
  const [stdR, stdG, stdB] = spec.normStd;
  const invStdR = 1 / stdR;
  const invStdG = 1 / stdG;
  const invStdB = 1 / stdB;
  const stride2 = stride * 2;

  for (let i = 0, j = 0; j < stride; i += 4, j++) {
    f32[j] = (rgba[i] - meanR) * invStdR;
    f32[j + stride] = (rgba[i + 1] - meanG) * invStdG;
    f32[j + stride2] = (rgba[i + 2] - meanB) * invStdB;
  }

  const inputName = session.inputNames[0] || spec.defaultInputName;
  const outputName = session.outputNames[0] || spec.defaultOutputName;
  const inputTensor = new ort.Tensor('float32', f32, [1, 3, height, width]);
  let outputs: Record<string, OrtTensorLike> | null = null;

  try {
    outputs = await session.run({[inputName]: inputTensor});
    const outTensor = outputs[outputName] ?? Object.values(outputs)[0];
    if (!outTensor) {
      throw new Error(`${spec.displayName} did not return a valid output tensor.`);
    }
    const outDims = outTensor.dims;
    const outH = outDims[outDims.length - 2] || height;
    const outW = outDims[outDims.length - 1] || width;
    const isFloat16 = outTensor.type === 'float16';
    const alphaRaw = outTensor.data;
    const pixels = outW * outH;
    const alphaBytes = new Uint8Array(pixels);

    // Detect if model outputs raw logits outside [0, 1] or spec explicitly requires sigmoid
    let applySigmoid = spec.outputNeedsSigmoid;
    if (!applySigmoid && pixels > 0) {
      const sampleStep = Math.max(1, Math.floor(pixels / 64));
      for (let i = 0; i < pixels; i += sampleStep) {
        const v = isFloat16 ? float16ToFloat32(alphaRaw[i]) : alphaRaw[i];
        if (v < -0.15 || v > 1.15) {
          applySigmoid = true;
          break;
        }
      }
    }

    for (let i = 0; i < pixels; i++) {
      const rawVal = isFloat16 ? float16ToFloat32(alphaRaw[i]) : alphaRaw[i];
      if (!Number.isFinite(rawVal)) {
        alphaBytes[i] = 0;
        continue;
      }
      const prob = applySigmoid ? sigmoid(rawVal) : rawVal;
      alphaBytes[i] = Math.min(255, Math.max(0, Math.round(prob * 255)));
    }

    return {alphaBuffer: alphaBytes.buffer, w: outW, h: outH};
  } finally {
    try {
      inputTensor.dispose?.();
    } catch {
      // ignore
    }
    if (outputs) {
      for (const tensor of Object.values(outputs)) {
        try {
          tensor?.dispose?.();
        } catch {
          // ignore
        }
      }
    }
  }
}

async function handleRequest(msg: WorkerRequest): Promise<void> {
  if (msg.type === 'preload') {
    await ensureSession(msg.modelId, msg.preferredBackend, false, msg.requestId).catch(() => {});
    self.postMessage({type: 'preloaded', requestId: msg.requestId});
    return;
  }

  const lowMemory = Boolean(msg.lowMemory);
  let usedModelId: ModelId = msg.primaryModelId;
  let usedBackend: 'webgpu' | 'wasm' = 'wasm';
  let primaryAlpha: {alphaBuffer: ArrayBuffer; w: number; h: number} | null = null;
  let activeOrt: OrtRuntimeLike | null = null;

  try {
    const spec = COMMERCIAL_MODEL_REGISTRY[msg.primaryModelId];
    const ensured = await ensureSession(
      msg.primaryModelId,
      msg.preferredBackend,
      lowMemory,
      msg.requestId
    );
    activeOrt = ensured.ort;
    usedBackend = ensured.backendUsed;
    self.postMessage({
      type: 'progress',
      requestId: msg.requestId,
      key: `compute:primary:${msg.primaryModelId}`,
      current: 1,
      total: 4,
    });
    primaryAlpha = await runModelInference(
      ensured.session,
      ensured.ort,
      spec,
      msg.primaryRgbaBuffer,
      msg.primaryW,
      msg.primaryH
    );
  } catch (primaryErr) {
    // Fallback cleanly to commercially permitted Apache-2.0 fallback model (ORMBG Fast INT8 on WASM)
    if (msg.fallbackModelId !== msg.primaryModelId || usedBackend === 'webgpu') {
      const fbSpec = COMMERCIAL_MODEL_REGISTRY[msg.fallbackModelId];
      const fbBuffer = msg.fallbackRgbaBuffer ?? msg.primaryRgbaBuffer;
      const fbW = msg.fallbackW ?? msg.primaryW;
      const fbH = msg.fallbackH ?? msg.primaryH;
      const ensured = await ensureSession(
        msg.fallbackModelId,
        'wasm',
        true,
        msg.requestId
      );
      activeOrt = ensured.ort;
      usedModelId = msg.fallbackModelId;
      usedBackend = 'wasm';
      self.postMessage({
        type: 'progress',
        requestId: msg.requestId,
        key: `compute:fallback:${msg.fallbackModelId}`,
        current: 1,
        total: 4,
      });
      primaryAlpha = await runModelInference(
        ensured.session,
        ensured.ort,
        fbSpec,
        fbBuffer,
        fbW,
        fbH
      );
    } else {
      throw primaryErr;
    }
  }

  // ROI zoomed pass using currently warm primary/fallback session (zero extra model load)
  let roiAlpha: {alphaBuffer: ArrayBuffer; w: number; h: number} | undefined;
  if (
    msg.roiRgbaBuffer &&
    msg.roiW &&
    msg.roiH &&
    activeSession &&
    activeOrt &&
    activeModelId &&
    usedModelId !== 'birefnet-lite-512'
  ) {
    try {
      self.postMessage({
        type: 'progress',
        requestId: msg.requestId,
        key: 'compute:roi',
        current: 2,
        total: 4,
      });
      roiAlpha = await runModelInference(
        activeSession,
        activeOrt,
        COMMERCIAL_MODEL_REGISTRY[activeModelId],
        msg.roiRgbaBuffer,
        msg.roiW,
        msg.roiH
      );
    } catch {
      roiAlpha = undefined;
    }
  }

  // Optional secondary portrait matting (MODNet Apache-2.0) after releasing primary session
  let secondaryAlpha: {alphaBuffer: ArrayBuffer; w: number; h: number} | undefined;
  if (
    msg.secondaryModelId &&
    msg.secondaryRgbaBuffer &&
    msg.secondaryW &&
    msg.secondaryH
  ) {
    try {
      const secSpec = COMMERCIAL_MODEL_REGISTRY[msg.secondaryModelId];
      const ensured = await ensureSession(
        msg.secondaryModelId,
        usedBackend,
        lowMemory,
        msg.requestId
      );
      self.postMessage({
        type: 'progress',
        requestId: msg.requestId,
        key: `compute:portrait:${msg.secondaryModelId}`,
        current: 3,
        total: 4,
      });
      secondaryAlpha = await runModelInference(
        ensured.session,
        ensured.ort,
        secSpec,
        msg.secondaryRgbaBuffer,
        msg.secondaryW,
        msg.secondaryH
      );
      if (lowMemory) {
        await releaseActiveSession();
      }
    } catch {
      secondaryAlpha = undefined;
    }
  }

  self.postMessage({
    type: 'progress',
    requestId: msg.requestId,
    key: 'compute:done',
    current: 4,
    total: 4,
  });

  const transferables: ArrayBuffer[] = [primaryAlpha.alphaBuffer];
  if (secondaryAlpha) transferables.push(secondaryAlpha.alphaBuffer);
  if (roiAlpha) transferables.push(roiAlpha.alphaBuffer);

  self.postMessage(
    {
      type: 'result',
      requestId: msg.requestId,
      modelUsed: usedModelId,
      backendUsed: usedBackend,
      primaryAlphaBuffer: primaryAlpha.alphaBuffer,
      primaryW: primaryAlpha.w,
      primaryH: primaryAlpha.h,
      secondaryAlphaBuffer: secondaryAlpha?.alphaBuffer,
      secondaryW: secondaryAlpha?.w,
      secondaryH: secondaryAlpha?.h,
      roiAlphaBuffer: roiAlpha?.alphaBuffer,
      roiW: roiAlpha?.w,
      roiH: roiAlpha?.h,
    },
    transferables
  );
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  chain = chain
    .then(() => handleRequest(msg))
    .catch((err) => {
      self.postMessage({
        type: 'error',
        requestId: msg.requestId,
        error: err instanceof Error ? err.message : 'Background removal failed in worker.',
      });
    });
};
