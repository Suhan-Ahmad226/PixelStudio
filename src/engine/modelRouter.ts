/**
 * PixelStudio Hybrid AI Model Registry & Intelligent Model Router
 *
 * Strictly registers ONLY commercially permitted (MIT / Apache-2.0) model weights.
 * Restricted/copyleft packages (e.g. RMBG 3.0 commercial-restricted weights and
 * AGPL-3.0 runtime wrappers) are explicitly excluded from default commercial routing.
 */

export type RoutingMode = 'auto' | 'fast' | 'quality' | 'manual';

export type ModelId =
  | 'ormbg-quantized'
  | 'ormbg-fp16'
  | 'birefnet-lite-512'
  | 'modnet-portrait';

export type ExecutionBackend = 'webgpu' | 'wasm' | 'remote-gpu';

export type ImageCategoryHint = 'auto' | 'portrait' | 'object' | 'product' | 'animal' | 'complex';

export interface ModelSpec {
  id: ModelId;
  displayName: string;
  family: 'ORMBG' | 'BiRefNet' | 'MODNet';
  license: 'Apache-2.0' | 'MIT';
  commercialUseAllowed: true;
  repositoryUrl: string;
  onnxUrl: string;
  artifactRevision: string;
  artifactSha256?: string;
  approxBytes: number;
  inputDim: number;
  normMean: [number, number, number];
  normStd: [number, number, number];
  outputPostprocess: 'min-max' | 'sigmoid' | 'auto';
  defaultInputName: string;
  defaultOutputName: string;
  minRecommendedMemoryGb: number;
  bestFor: string;
  note?: string;
}

export const COMMERCIAL_MODEL_REGISTRY: Record<ModelId, ModelSpec> = {
  'ormbg-quantized': {
    id: 'ormbg-quantized',
    displayName: 'ORMBG Fast (INT8)',
    family: 'ORMBG',
    license: 'Apache-2.0',
    commercialUseAllowed: true,
    repositoryUrl: 'https://huggingface.co/onnx-community/ormbg-ONNX',
    onnxUrl: 'https://huggingface.co/onnx-community/ormbg-ONNX/resolve/c491647edeccbd2729873e962c5af52aadeb8ffc/onnx/model_quantized.onnx',
    artifactRevision: 'c491647edeccbd2729873e962c5af52aadeb8ffc',
    artifactSha256: 'ffbcae62a7b675d616e64cb392ee028786c4cf74f83596590fba13733ef00171',
    approxBytes: 44_310_000,
    inputDim: 1024,
    normMean: [0, 0, 0],
    normStd: [255, 255, 255],
    outputPostprocess: 'min-max',
    defaultInputName: 'pixel_values',
    defaultOutputName: 'alphas',
    minRecommendedMemoryGb: 2,
    bestFor: 'Human subjects and portraits, including memory-constrained devices',
  },
  'ormbg-fp16': {
    id: 'ormbg-fp16',
    displayName: 'ORMBG Precision (FP16)',
    family: 'ORMBG',
    license: 'Apache-2.0',
    commercialUseAllowed: true,
    repositoryUrl: 'https://huggingface.co/onnx-community/ormbg-ONNX',
    onnxUrl: 'https://huggingface.co/onnx-community/ormbg-ONNX/resolve/c491647edeccbd2729873e962c5af52aadeb8ffc/onnx/model_fp16.onnx',
    artifactRevision: 'c491647edeccbd2729873e962c5af52aadeb8ffc',
    artifactSha256: '06e4236d2c2fae771f56b6e4723b6ed870a554b661ea4da4a74f650bbd53cf57',
    approxBytes: 88_120_000,
    inputDim: 1024,
    normMean: [0, 0, 0],
    normStd: [255, 255, 255],
    outputPostprocess: 'min-max',
    defaultInputName: 'pixel_values',
    defaultOutputName: 'alphas',
    minRecommendedMemoryGb: 6,
    bestFor: 'Desktop HD cutouts for products, people, complex silhouettes',
  },
  'birefnet-lite-512': {
    id: 'birefnet-lite-512',
    displayName: 'BiRefNet Lite (512px, MIT)',
    family: 'BiRefNet',
    license: 'MIT',
    commercialUseAllowed: true,
    repositoryUrl: 'https://huggingface.co/studioludens/birefnet-lite-512',
    onnxUrl: 'https://huggingface.co/studioludens/birefnet-lite-512/resolve/962e67969ec6acec9c19fab76acee4f5e22e990c/onnx/model_fp16.onnx',
    artifactRevision: '962e67969ec6acec9c19fab76acee4f5e22e990c',
    artifactSha256: 'eff9216bb2f9d3f023d9c2b7196845a7485739ab1f231593633e4d2344ffc516',
    approxBytes: 94_000_000,
    inputDim: 512,
    normMean: [123.675, 116.28, 103.53], // ImageNet [0.485, 0.456, 0.406] * 255
    normStd: [58.395, 57.12, 57.375], // ImageNet [0.229, 0.224, 0.225] * 255
    outputPostprocess: 'sigmoid',
    defaultInputName: 'input_image',
    defaultOutputName: 'output_image',
    minRecommendedMemoryGb: 4,
    bestFor: 'Complex objects, furniture, vehicles, and fine dichotomous segmentation',
    note: 'Review upstream academic dataset attributions before redistributing weights separately.',
  },
  'modnet-portrait': {
    id: 'modnet-portrait',
    displayName: 'MODNet Portrait Matting (INT8)',
    family: 'MODNet',
    license: 'Apache-2.0',
    commercialUseAllowed: true,
    repositoryUrl: 'https://huggingface.co/Xenova/modnet',
    onnxUrl: 'https://huggingface.co/Xenova/modnet/resolve/c61fb909bcae504ff5af27da3d1b41ef50f0416b/onnx/model_quantized.onnx',
    artifactRevision: 'c61fb909bcae504ff5af27da3d1b41ef50f0416b',
    artifactSha256: '92e49898c3e05a6d7a944fc67a8cb87c4aad754ffb6ebd949528c7d1105fee3a',
    approxBytes: 6_632_188,
    inputDim: 512,
    normMean: [127.5, 127.5, 127.5],
    normStd: [127.5, 127.5, 127.5],
    outputPostprocess: 'auto',
    defaultInputName: 'input',
    defaultOutputName: 'output',
    minRecommendedMemoryGb: 2,
    bestFor: 'Secondary human portrait, hair strand, and soft alpha refinement',
  },
};

export const RESTRICTED_MODELS = [
  {
    name: 'BRIA RMBG 3.0',
    reason: 'Requires a paid commercial license for commercial websites; excluded from default routing.',
  },
  {
    name: '@imgly/background-removal runtime wrapper',
    reason: 'AGPL-3.0 copyleft requires commercial license for proprietary hosted apps; excluded from default ONNX worker path.',
  },
] as const;

export interface DeviceCapabilities {
  hasWebGpu: boolean;
  webGpuAdapterName: string | null;
  deviceMemoryGb: number;
  hardwareConcurrency: number;
  isMobile: boolean;
  crossOriginIsolated: boolean;
  lowMemory: boolean;
  canRunHeavyFp16: boolean;
}

export interface RouteRequest {
  routingMode: RoutingMode;
  manualModelId?: ModelId;
  imageWidth: number;
  imageHeight: number;
  hasHumanSubject: boolean;
  categoryHint: ImageCategoryHint;
  capabilities: DeviceCapabilities;
}

export interface RoutePlan {
  primaryModel: ModelSpec;
  secondaryPortraitRefiner: ModelSpec | null;
  fallbackModel: ModelSpec;
  preferredBackend: ExecutionBackend;
  fallbackBackend: ExecutionBackend;
  runRoiPass: boolean;
  maxMaskDim: number;
  disclosureNote: string | null;
}

let cachedCapsPromise: Promise<DeviceCapabilities> | null = null;

/**
 * Genuine runtime browser capability probe. Never reports WebGPU unless
 * `navigator.gpu.requestAdapter()` resolves to a non-null adapter.
 */
export async function detectDeviceCapabilities(): Promise<DeviceCapabilities> {
  if (cachedCapsPromise) return cachedCapsPromise;

  cachedCapsPromise = (async () => {
    const nav =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & {
            deviceMemory?: number;
            gpu?: {
              requestAdapter?: () => Promise<{name?: string; info?: {description?: string; architecture?: string}} | null>;
            };
          })
        : undefined;

    const deviceMemoryGb = nav?.deviceMemory ?? 4;
    const hardwareConcurrency = nav?.hardwareConcurrency ?? 2;
    const ua = nav?.userAgent ?? '';
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    const crossOriginIsolated = typeof self !== 'undefined' ? Boolean(self.crossOriginIsolated) : false;

    let hasWebGpu = false;
    let webGpuAdapterName: string | null = null;
    if (nav?.gpu && typeof nav.gpu.requestAdapter === 'function') {
      try {
        const adapter = await nav.gpu.requestAdapter();
        if (adapter) {
          hasWebGpu = true;
          webGpuAdapterName =
            adapter.info?.description || adapter.info?.architecture || 'WebGPU Adapter';
        }
      } catch {
        hasWebGpu = false;
      }
    }

    const lowMemory = isMobile || deviceMemoryGb <= 4;
    const canRunHeavyFp16 = !isMobile && (hasWebGpu || deviceMemoryGb >= 6);

    return {
      hasWebGpu,
      webGpuAdapterName,
      deviceMemoryGb,
      hardwareConcurrency,
      isMobile,
      crossOriginIsolated,
      lowMemory,
      canRunHeavyFp16,
    };
  })();

  return cachedCapsPromise;
}

export function resetCapabilitiesCacheForTests(): void {
  cachedCapsPromise = null;
}

/**
 * Pure deterministic model routing decision based on verified device capability,
 * routing mode, subject detection, and memory safety bounds.
 */
export function selectModelPlan(req: RouteRequest): RoutePlan {
  const {capabilities, routingMode, manualModelId, hasHumanSubject, categoryHint} = req;
  // Remote GPU is not implemented in this browser-only build. Never route to a
  // backend the worker cannot execute; use verified WebGPU or local WASM only.
  const preferredBackend: ExecutionBackend = capabilities.hasWebGpu ? 'webgpu' : 'wasm';
  const fallbackBackend: ExecutionBackend = 'wasm';
  const maxMaskDim =
    routingMode === 'fast' || capabilities.lowMemory
      ? 960
      : routingMode === 'quality'
        ? 1400
        : 1024;
  const isPortrait =
    categoryHint === 'portrait' || (categoryHint === 'auto' && hasHumanSubject);
  const isGeneralObjectCategory =
    categoryHint === 'object' || categoryHint === 'product' || categoryHint === 'animal' || categoryHint === 'complex';

  let primaryModel = COMMERCIAL_MODEL_REGISTRY['ormbg-quantized'];
  let secondaryPortraitRefiner: ModelSpec | null = null;
  let disclosureNote: string | null = null;

  if (routingMode === 'manual' && manualModelId && COMMERCIAL_MODEL_REGISTRY[manualModelId]) {
    primaryModel = COMMERCIAL_MODEL_REGISTRY[manualModelId];
    if (
      capabilities.lowMemory &&
      primaryModel.minRecommendedMemoryGb > capabilities.deviceMemoryGb
    ) {
      disclosureNote = `${primaryModel.displayName} may use high memory on this device (${capabilities.deviceMemoryGb} GB reported). Automatic fallback to ORMBG Fast (INT8) is enabled if needed.`;
    }
    if (isPortrait && primaryModel.id === 'ormbg-fp16') {
      secondaryPortraitRefiner = COMMERCIAL_MODEL_REGISTRY['modnet-portrait'];
    }
  } else if (routingMode === 'fast') {
    primaryModel = COMMERCIAL_MODEL_REGISTRY['ormbg-quantized'];
    secondaryPortraitRefiner = null;
    if (isGeneralObjectCategory) {
      disclosureNote = 'Fast mode uses the lightweight ORMBG model, which is optimized for people and may be less accurate on general objects.';
    }
  } else if (routingMode === 'quality') {
    if (capabilities.canRunHeavyFp16) {
      primaryModel = isGeneralObjectCategory
        ? COMMERCIAL_MODEL_REGISTRY['birefnet-lite-512']
        : COMMERCIAL_MODEL_REGISTRY['ormbg-fp16'];
    } else {
      primaryModel = COMMERCIAL_MODEL_REGISTRY['ormbg-quantized'];
      disclosureNote = isGeneralObjectCategory
        ? 'This device is using the lightweight portrait-focused ORMBG fallback; general-object cutouts may be less accurate.'
        : 'Using memory-safe quantized precision on this device to prevent browser crashes.';
    }
    secondaryPortraitRefiner = isPortrait ? COMMERCIAL_MODEL_REGISTRY['modnet-portrait'] : null;
  } else {
    // BiRefNet is preferred for known non-human objects on capable GPUs. ORMBG
    // remains the low-latency portrait fallback for unknown/portrait content.
    if (isGeneralObjectCategory && capabilities.hasWebGpu && capabilities.canRunHeavyFp16) {
      primaryModel = COMMERCIAL_MODEL_REGISTRY['birefnet-lite-512'];
    } else {
      primaryModel = COMMERCIAL_MODEL_REGISTRY['ormbg-quantized'];
      if (isGeneralObjectCategory) {
        disclosureNote = 'This device is using the lightweight portrait-focused ORMBG fallback; general-object cutouts may be less accurate.';
      }
    }
    secondaryPortraitRefiner = null;
  }

  // Only run the expensive second ROI inference pass in explicit Quality mode
  const runRoiPass = routingMode === 'quality';

  return {
    primaryModel,
    secondaryPortraitRefiner,
    fallbackModel: COMMERCIAL_MODEL_REGISTRY['ormbg-quantized'],
    preferredBackend,
    fallbackBackend,
    runRoiPass,
    maxMaskDim,
    disclosureNote,
  };
}
