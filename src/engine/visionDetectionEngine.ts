import type {
  FaceDetector as MpFaceDetector,
  ImageSegmenter as MpImageSegmenter,
  ObjectDetector as MpObjectDetector,
} from '@mediapipe/tasks-vision';

export type SubjectFocusMode = 'auto' | 'portrait' | 'object';

export interface DetectedSubjectBox {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  score: number; // 0..1
  label: string;
  kind: 'face' | 'person' | 'object';
  keypoints?: Array<{x: number; y: number}>;
}

export interface VisionAnalysisResult {
  faces: DetectedSubjectBox[];
  objects: DetectedSubjectBox[];
  hasHumanSubject: boolean;
  primarySubjectBox: {x: number; y: number; width: number; height: number} | null;
  summaryLabel: string;
}

export interface PortraitConfidenceMaps {
  width: number;
  height: number;
  humanProb: Float32Array;
  faceHairProb: Float32Array;
}

const VISION_CACHE_NAME = 'bgpic-vision-models-v1';
const LOCAL_WASM_BASE = '/mediapipe-wasm';
const CDN_WASM_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm';

const MODEL_URLS = {
  faceDetector:
    'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
  objectDetector:
    'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite',
  selfieMulticlass:
    'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
  selfieBinaryFallback:
    'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
} as const;

type VisionFileset = Awaited<
  ReturnType<(typeof import('@mediapipe/tasks-vision'))['FilesetResolver']['forVisionTasks']>
>;

let visionFilesetPromise: Promise<VisionFileset> | null = null;
let faceDetectorPromise: Promise<MpFaceDetector> | null = null;
let objectDetectorPromise: Promise<MpObjectDetector> | null = null;
let portraitSegmenterPromise: Promise<{segmenter: MpImageSegmenter; isMulticlass: boolean}> | null =
  null;
let tfliteFilterInstalled = false;
let visionOpLock: Promise<void> = Promise.resolve();
const analysisCache = new WeakMap<HTMLImageElement, Promise<VisionAnalysisResult>>();

async function runWithVisionLock<T>(task: () => Promise<T>): Promise<T> {
  let release!: () => void;
  const prev = visionOpLock;
  visionOpLock = new Promise<void>((resolve) => {
    release = resolve;
  });
  await prev;
  try {
    return await task();
  } finally {
    release();
  }
}

function installTfliteConsoleFilter(): void {
  if (tfliteFilterInstalled || typeof console === 'undefined') return;
  tfliteFilterInstalled = true;
  const origError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    const first = typeof args[0] === 'string' ? args[0] : '';
    if (
      first.startsWith('INFO: Created TensorFlow Lite') ||
      (first.startsWith('INFO: ') && /TensorFlow Lite|XNNPACK|delegate|GL version/i.test(first))
    ) {
      return;
    }
    origError(...args);
  };
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function formatObjectLabel(raw: string): string {
  const clean = raw.trim();
  if (!clean) return 'Object';
  return clean.replace(/\b\w/g, (c) => c.toUpperCase());
}

async function fetchVisionAssetCached(url: string): Promise<Uint8Array> {
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(VISION_CACHE_NAME);
      const cached = await cache.match(url);
      if (cached && cached.ok) {
        const buf = await cached.arrayBuffer();
        if (buf.byteLength > 10_000) {
          return new Uint8Array(buf);
        }
      }
    } catch {
      // Cache API unavailable; fall back to network fetch.
    }
  }

  const response = await fetch(url, {mode: 'cors', credentials: 'omit'});
  if (!response.ok) {
    throw new Error(`Failed to load vision model (${response.status})`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(VISION_CACHE_NAME);
      const cacheBuf = bytes.slice().buffer;
      await cache.put(
        url,
        new Response(cacheBuf, {
          status: 200,
          headers: {'Content-Type': 'application/octet-stream'},
        })
      );
    } catch {
      // Ignore quota errors
    }
  }

  return bytes;
}

async function getVisionFileset(): Promise<VisionFileset> {
  installTfliteConsoleFilter();
  if (!visionFilesetPromise) {
    visionFilesetPromise = (async () => {
      const {FilesetResolver} = await import('@mediapipe/tasks-vision');
      try {
        const probe = await fetch(`${LOCAL_WASM_BASE}/vision_wasm_internal.js`, {method: 'HEAD'});
        const ct = (probe.headers.get('content-type') || '').toLowerCase();
        if (probe.ok && !ct.includes('text/html')) {
          return await FilesetResolver.forVisionTasks(LOCAL_WASM_BASE);
        }
      } catch {
        // Fall through to CDN fallback if local wasm mount is unavailable.
      }
      return await FilesetResolver.forVisionTasks(CDN_WASM_BASE);
    })().catch((err) => {
      visionFilesetPromise = null;
      throw err;
    });
  }
  return visionFilesetPromise;
}

async function getFaceDetector(): Promise<MpFaceDetector> {
  if (!faceDetectorPromise) {
    faceDetectorPromise = (async () => {
      const [{FaceDetector}, fileset, modelBuffer] = await Promise.all([
        import('@mediapipe/tasks-vision'),
        getVisionFileset(),
        fetchVisionAssetCached(MODEL_URLS.faceDetector),
      ]);
      return await FaceDetector.createFromOptions(fileset, {
        baseOptions: {
          modelAssetBuffer: modelBuffer,
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.36,
        minSuppressionThreshold: 0.3,
      });
    })().catch((err) => {
      faceDetectorPromise = null;
      throw err;
    });
  }
  return faceDetectorPromise;
}

async function getObjectDetector(): Promise<MpObjectDetector> {
  if (!objectDetectorPromise) {
    objectDetectorPromise = (async () => {
      const [{ObjectDetector}, fileset, modelBuffer] = await Promise.all([
        import('@mediapipe/tasks-vision'),
        getVisionFileset(),
        fetchVisionAssetCached(MODEL_URLS.objectDetector),
      ]);
      return await ObjectDetector.createFromOptions(fileset, {
        baseOptions: {
          modelAssetBuffer: modelBuffer,
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        maxResults: 8,
        scoreThreshold: 0.28,
      });
    })().catch((err) => {
      objectDetectorPromise = null;
      throw err;
    });
  }
  return objectDetectorPromise;
}

async function getPortraitSegmenter(): Promise<{
  segmenter: MpImageSegmenter;
  isMulticlass: boolean;
}> {
  if (!portraitSegmenterPromise) {
    portraitSegmenterPromise = (async () => {
      const [{ImageSegmenter}, fileset] = await Promise.all([
        import('@mediapipe/tasks-vision'),
        getVisionFileset(),
      ]);
      try {
        const multiBuf = await fetchVisionAssetCached(MODEL_URLS.selfieMulticlass);
        const segmenter = await ImageSegmenter.createFromOptions(fileset, {
          baseOptions: {
            modelAssetBuffer: multiBuf,
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
        return {segmenter, isMulticlass: true};
      } catch {
        const binBuf = await fetchVisionAssetCached(MODEL_URLS.selfieBinaryFallback);
        const segmenter = await ImageSegmenter.createFromOptions(fileset, {
          baseOptions: {
            modelAssetBuffer: binBuf,
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
        return {segmenter, isMulticlass: false};
      }
    })().catch((err) => {
      portraitSegmenterPromise = null;
      throw err;
    });
  }
  return portraitSegmenterPromise;
}

function drawScaledAnalysisCanvas(
  sourceImage: HTMLImageElement,
  maxDim: number
): {canvas: HTMLCanvasElement; width: number; height: number} {
  const natW = Math.max(1, sourceImage.naturalWidth || sourceImage.width || maxDim);
  const natH = Math.max(1, sourceImage.naturalHeight || sourceImage.height || maxDim);
  const scale = Math.min(1, maxDim / Math.max(natW, natH));
  const width = Math.max(32, Math.round(natW * scale));
  const height = Math.max(32, Math.round(natH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceImage, 0, 0, width, height);
  }
  return {canvas, width, height};
}

function computeIoU(a: DetectedSubjectBox, b: DetectedSubjectBox): number {
  const ix0 = Math.max(a.x, b.x);
  const iy0 = Math.max(a.y, b.y);
  const ix1 = Math.min(a.x + a.width, b.x + b.width);
  const iy1 = Math.min(a.y + a.height, b.y + b.height);
  const iw = Math.max(0, ix1 - ix0);
  const ih = Math.max(0, iy1 - iy0);
  const inter = iw * ih;
  const union = a.width * a.height + b.width * b.height - inter;
  return union > 0 ? inter / union : 0;
}

function unionBoxes(
  boxes: Array<{x: number; y: number; width: number; height: number}>
): {x: number; y: number; width: number; height: number} | null {
  if (boxes.length === 0) return null;
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  for (const b of boxes) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }
  if (maxX <= minX || maxY <= minY) return null;
  return {
    x: clamp01(minX),
    y: clamp01(minY),
    width: clamp01(maxX - minX),
    height: clamp01(maxY - minY),
  };
}

export function preloadVisionDetectors(): void {
  void getFaceDetector().catch(() => {});
  void getObjectDetector().catch(() => {});
}

export async function analyzeImageSubjects(
  sourceImage: HTMLImageElement
): Promise<VisionAnalysisResult> {
  const existing = analysisCache.get(sourceImage);
  if (existing) {
    return existing;
  }

  const job = runWithVisionLock(async (): Promise<VisionAnalysisResult> => {
    const {canvas, width, height} = drawScaledAnalysisCanvas(sourceImage, 640);
    const faces: DetectedSubjectBox[] = [];
    const objects: DetectedSubjectBox[] = [];

    try {
      const [faceDet, objDet] = await Promise.all([
        getFaceDetector().catch(() => null),
        getObjectDetector().catch(() => null),
      ]);

      const faceRes = faceDet ? faceDet.detect(canvas) : null;
      const objectRes = objDet ? objDet.detect(canvas) : null;

      if (faceRes) {
        for (const det of faceRes.detections) {
          const box = det.boundingBox;
          if (!box || box.width <= 4 || box.height <= 4) continue;
          const score = det.categories?.[0]?.score ?? 0.85;
          faces.push({
            x: clamp01(box.originX / width),
            y: clamp01(box.originY / height),
            width: clamp01(box.width / width),
            height: clamp01(box.height / height),
            score,
            label: 'Face',
            kind: 'face',
            keypoints: (det.keypoints || []).map((kp) => ({
              x: clamp01(kp.x),
              y: clamp01(kp.y),
            })),
          });
        }
      }

      if (objectRes) {
        const rawObjects: DetectedSubjectBox[] = [];
        for (const det of objectRes.detections) {
          const box = det.boundingBox;
          if (!box || box.width <= 6 || box.height <= 6) continue;
          const cat = det.categories?.[0];
          const rawLabel = cat?.categoryName || cat?.displayName || 'Object';
          const score = cat?.score ?? 0.5;
          const normLabel = formatObjectLabel(rawLabel);
          const candidate: DetectedSubjectBox = {
            x: clamp01(box.originX / width),
            y: clamp01(box.originY / height),
            width: clamp01(box.width / width),
            height: clamp01(box.height / height),
            score,
            label: normLabel,
            kind: rawLabel.toLowerCase() === 'person' ? 'person' : 'object',
          };
          const dup = rawObjects.some(
            (prev) => prev.label === candidate.label && computeIoU(prev, candidate) > 0.6
          );
          if (!dup) rawObjects.push(candidate);
        }
        rawObjects.sort((a, b) => b.score - a.score);
        objects.push(...rawObjects.slice(0, 6));
      }
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }

    const personBoxes = objects.filter((o) => o.kind === 'person');
    const hasHumanSubject = faces.length > 0 || personBoxes.length > 0;

    let primarySubjectBox: {x: number; y: number; width: number; height: number} | null = null;
    if (hasHumanSubject) {
      // Expand face boxes into plausible head+torso region if person detector didn't emit a full box
      const expandedFaces = faces.map((f) => ({
        x: clamp01(f.x - f.width * 0.65),
        y: clamp01(f.y - f.height * 0.45),
        width: Math.min(1, f.width * 2.3),
        height: Math.min(1, f.height * 3.1),
      }));
      primarySubjectBox = unionBoxes([...personBoxes, ...expandedFaces]);
    } else if (objects.length > 0) {
      const salient = objects.filter((o) => o.score >= 0.34);
      primarySubjectBox = unionBoxes(salient.length > 0 ? salient : [objects[0]]);
    }

    const summaryParts: string[] = [];
    if (faces.length === 1) {
      summaryParts.push(`Face (${Math.round(faces[0].score * 100)}%)`);
    } else if (faces.length > 1) {
      summaryParts.push(`${faces.length} Faces`);
    }
    const seenLabels = new Set<string>();
    for (const obj of objects) {
      if (seenLabels.has(obj.label)) continue;
      seenLabels.add(obj.label);
      summaryParts.push(`${obj.label} (${Math.round(obj.score * 100)}%)`);
      if (summaryParts.length >= 3) break;
    }

    const summaryLabel =
      summaryParts.length > 0 ? summaryParts.join(' · ') : 'Auto Subject Segmentation';

    return {
      faces,
      objects,
      hasHumanSubject,
      primarySubjectBox,
      summaryLabel,
    };
  }).catch((err) => {
    analysisCache.delete(sourceImage);
    throw err;
  });

  analysisCache.set(sourceImage, job);
  return job;
}

function resampleBilinearFloat(
  src: Float32Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): Float32Array {
  if (srcW === dstW && srcH === dstH) {
    return new Float32Array(src);
  }
  const dst = new Float32Array(dstW * dstH);
  const scaleX = srcW > 1 ? (srcW - 1) / Math.max(1, dstW - 1) : 0;
  const scaleY = srcH > 1 ? (srcH - 1) / Math.max(1, dstH - 1) : 0;
  for (let y = 0; y < dstH; y++) {
    const fy = y * scaleY;
    const y0 = Math.floor(fy);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const wy = fy - y0;
    const wy0 = 1 - wy;
    const row0 = y0 * srcW;
    const row1 = y1 * srcW;
    const outRow = y * dstW;
    for (let x = 0; x < dstW; x++) {
      const fx = x * scaleX;
      const x0 = Math.floor(fx);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const wx = fx - x0;
      const v00 = src[row0 + x0];
      const v10 = src[row0 + x1];
      const v01 = src[row1 + x0];
      const v11 = src[row1 + x1];
      const top = v00 * (1 - wx) + v10 * wx;
      const bot = v01 * (1 - wx) + v11 * wx;
      dst[outRow + x] = clamp01(top * wy0 + bot * wy);
    }
  }
  return dst;
}

export async function extractPortraitConfidenceMaps(
  sourceImage: HTMLImageElement,
  outW: number,
  outH: number
): Promise<PortraitConfidenceMaps | null> {
  return runWithVisionLock(async () => {
    const {canvas} = drawScaledAnalysisCanvas(sourceImage, 512);
    try {
      const {segmenter, isMulticlass} = await getPortraitSegmenter();
      let captured: PortraitConfidenceMaps | null = null;

      segmenter.segment(canvas, (result) => {
        const masks = result.confidenceMasks;
        try {
          if (!masks || masks.length === 0) return;
          const maskW = masks[0].width;
          const maskH = masks[0].height;
          const len = maskW * maskH;

          const rawHuman = new Float32Array(len);
          const rawFaceHair = new Float32Array(len);

          if (isMulticlass && masks.length >= 4) {
            // Classes: 0=background, 1=hair, 2=body-skin, 3=face-skin, 4=clothes, 5=others
            const bg = masks[0].getAsFloat32Array();
            const hair = masks[1].getAsFloat32Array();
            const bodySkin = masks[2].getAsFloat32Array();
            const faceSkin = masks[3].getAsFloat32Array();
            const clothes = masks[4]?.getAsFloat32Array();
            const others = masks[5]?.getAsFloat32Array();

            for (let i = 0; i < len; i++) {
              const sumFg =
                hair[i] +
                bodySkin[i] +
                faceSkin[i] +
                (clothes ? clothes[i] : 0) +
                (others ? others[i] * 0.85 : 0);
              rawHuman[i] = clamp01(Math.max(1 - bg[i], sumFg));
              rawFaceHair[i] = clamp01(faceSkin[i] + hair[i] * 0.92 + bodySkin[i] * 0.72);
            }
          } else {
            // Binary selfie segmenter fallback: mask 0 (or 1) represents person confidence
            const idx = masks.length > 1 ? 1 : 0;
            const person = masks[idx].getAsFloat32Array();
            for (let i = 0; i < len; i++) {
              rawHuman[i] = clamp01(person[i]);
              rawFaceHair[i] = clamp01(person[i]);
            }
          }

          captured = {
            width: outW,
            height: outH,
            humanProb: resampleBilinearFloat(rawHuman, maskW, maskH, outW, outH),
            faceHairProb: resampleBilinearFloat(rawFaceHair, maskW, maskH, outW, outH),
          };
        } finally {
          if (masks) {
            for (const m of masks) {
              try {
                m.close?.();
              } catch {
                // ignore close error
              }
            }
          }
          try {
            result.close?.();
          } catch {
            // ignore close error
          }
        }
      });

      return captured;
    } catch {
      return null;
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  });
}
