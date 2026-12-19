import {
  AdjustmentsState,
  BackgroundState,
  CreativeState,
  DecodedImage,
  EditState,
  EnhanceState,
  FilterPreset,
} from '../types/studio';
import {applyEnhancementPipeline} from './enhancerEngine';

export const DEFAULT_ADJUSTMENTS: AdjustmentsState = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  highlights: 0,
  shadows: 0,
  temperature: 0,
  tint: 0,
  vibrance: 0,
  gamma: 1,
  sharpness: 0,
  blur: 0,
  vignette: 0,
};

export const DEFAULT_BACKGROUND: BackgroundState = {
  hasMask: false,
  mode: 'transparent',
  solidColor: '#ffffff',
  gradientFrom: '#1e3a8a',
  gradientTo: '#3b82f6',
  gradientAngle: 135,
  blurIntensity: 16,
  customBgUrl: null,
  edgeFeather: 1,
  edgeChoke: 0,
  decontaminate: true,
  subjectScale: 1,
  subjectOffsetX: 0,
  subjectOffsetY: 0,
  shadowIntensity: 0,
};

export const DEFAULT_CREATIVE: CreativeState = {
  texts: [],
  shapes: [],
  strokes: [],
  borderWidth: 0,
  borderColor: '#ffffff',
  borderRadius: 0,
  watermarkText: '',
  watermarkOpacity: 0.35,
};

export const DEFAULT_ENHANCE: EnhanceState = {
  upscaleFactor: 1,
  denoise: 0,
  deblur: 0,
  lowLightBoost: 0,
  colorRestore: false,
};

export function createInitialEditState(width: number, height: number): EditState {
  return {
    rotate90: 0,
    freeAngle: 0,
    flipH: false,
    flipV: false,
    crop: {x: 0, y: 0, width: 1, height: 1},
    targetWidth: width,
    targetHeight: height,
    lockAspectRatio: true,
    resizeUnit: 'px',
    resizeFit: 'fill',
    resampling: 'smooth-high',
    dpi: 96,
    filter: 'none',
    adjustments: {...DEFAULT_ADJUSTMENTS},
    background: {...DEFAULT_BACKGROUND},
    creative: {
      ...DEFAULT_CREATIVE,
      texts: [],
      shapes: [],
      strokes: [],
    },
    enhance: {...DEFAULT_ENHANCE},
  };
}

function buildFilterString(adjustments: AdjustmentsState, filter: FilterPreset): string {
  const b = 100 + adjustments.brightness + adjustments.exposure * 0.6;
  const c = 100 + adjustments.contrast;
  const s = 100 + adjustments.saturation + adjustments.vibrance * 0.5;

  const parts = [
    `brightness(${Math.max(10, b)}%)`,
    `contrast(${Math.max(10, c)}%)`,
    `saturate(${Math.max(0, s)}%)`,
  ];

  if (adjustments.blur > 0) {
    parts.push(`blur(${adjustments.blur}px)`);
  }

  switch (filter) {
    case 'bw':
      parts.push('grayscale(100%) contrast(115%)');
      break;
    case 'grayscale':
      parts.push('grayscale(100%)');
      break;
    case 'sepia':
      parts.push('sepia(85%)');
      break;
    case 'vintage':
      parts.push('sepia(45%) contrast(92%) brightness(104%) saturate(85%)');
      break;
    case 'warm':
      parts.push('sepia(22%) saturate(118%)');
      break;
    case 'cool':
      parts.push('hue-rotate(12deg) saturate(108%) brightness(102%)');
      break;
    case 'cinematic':
      parts.push('contrast(118%) saturate(90%) brightness(96%)');
      break;
    case 'portrait':
      parts.push('brightness(104%) contrast(104%) saturate(106%)');
      break;
    default:
      break;
  }

  return parts.join(' ');
}

function applyPixelToneAdjustments(ctx: CanvasRenderingContext2D, width: number, height: number, adj: AdjustmentsState) {
  const needsPixelPass =
    adj.temperature !== 0 ||
    adj.tint !== 0 ||
    adj.highlights !== 0 ||
    adj.shadows !== 0 ||
    Math.abs(adj.gamma - 1) > 0.01;

  if (!needsPixelPass) return;

  const imageData = ctx.getImageData(0, 0, width, height);
  const d = imageData.data;
  const temp = adj.temperature * 0.65;
  const tint = adj.tint * 0.5;
  const applyGamma = Math.abs(adj.gamma - 1) > 0.01;
  let gammaLut: Uint8ClampedArray | null = null;
  if (applyGamma) {
    const invGamma = 1 / Math.max(0.25, adj.gamma);
    gammaLut = new Uint8ClampedArray(256);
    for (let v = 0; v < 256; v++) {
      gammaLut[v] = Math.round(Math.pow(v / 255, invGamma) * 255);
    }
  }

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    if (temp !== 0) {
      r += temp;
      b -= temp;
    }
    if (tint !== 0) {
      g -= tint;
    }

    if (adj.shadows !== 0 || adj.highlights !== 0) {
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (adj.shadows !== 0 && lum < 0.45) {
        const weight = (0.45 - lum) / 0.45;
        const delta = adj.shadows * 0.7 * weight;
        r += delta;
        g += delta;
        b += delta;
      }
      if (adj.highlights !== 0 && lum > 0.55) {
        const weight = (lum - 0.55) / 0.45;
        const delta = adj.highlights * 0.7 * weight;
        r += delta;
        g += delta;
        b += delta;
      }
    }

    let rc = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
    let gc = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
    let bc = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);

    if (gammaLut) {
      rc = gammaLut[rc];
      gc = gammaLut[gc];
      bc = gammaLut[bc];
    }

    d[i] = rc;
    d[i + 1] = gc;
    d[i + 2] = bc;
  }

  ctx.putImageData(imageData, 0, 0);
}

function applySharpenConvolution(ctx: CanvasRenderingContext2D, width: number, height: number, amount: number) {
  if (amount <= 0) return;
  const strength = Math.min(1.5, amount / 60);
  const src = ctx.getImageData(0, 0, width, height);
  const dst = ctx.createImageData(width, height);
  const s = src.data;
  const d = dst.data;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        d[idx] = s[idx];
        d[idx + 1] = s[idx + 1];
        d[idx + 2] = s[idx + 2];
        d[idx + 3] = s[idx + 3];
        continue;
      }
      const up = ((y - 1) * width + x) * 4;
      const dn = ((y + 1) * width + x) * 4;
      const lf = (y * width + (x - 1)) * 4;
      const rt = (y * width + (x + 1)) * 4;

      for (let c = 0; c < 3; c++) {
        const lap = 4 * s[idx + c] - s[up + c] - s[dn + c] - s[lf + c] - s[rt + c];
        d[idx + c] = Math.min(255, Math.max(0, s[idx + c] + lap * strength));
      }
      d[idx + 3] = s[idx + 3];
    }
  }
  ctx.putImageData(dst, 0, 0);
}

export interface RenderOptions {
  maxPreviewDimension?: number;
  maskCanvas?: HTMLCanvasElement | null;
  maskedSourceCanvas?: HTMLCanvasElement | null;
  customBgImage?: HTMLImageElement | null;
  applyUpscale?: boolean;
  opaqueBackgroundColor?: string;
  ignoreCrop?: boolean;
}

/**
 * Removes background color spill/halos from semi-transparent edge pixels
 * by pulling RGB toward nearby opaque foreground pixels, and optionally
 * applies a fast alpha choke (shrink/expand) to tighten cutout rims.
 */
function applyMaskEdgeCleanup(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  edgeChoke: number,
  decontaminate: boolean
) {
  if (!decontaminate && edgeChoke === 0) return;

  let imgData: ImageData;
  try {
    imgData = ctx.getImageData(0, 0, w, h);
  } catch {
    // Low-memory fallback: keep cleanly feathered composite without edge pixel pass.
    return;
  }

  const d = imgData.data;
  const total = w * h;
  const resScale = Math.max(0.5, Math.max(w, h) / 960);

  // Optional 1-pass alpha choke (shrink when > 0, expand when < 0)
  if (edgeChoke !== 0) {
    const radius = Math.min(12, Math.max(1, Math.round(Math.abs(edgeChoke) * resScale)));
    const alphaCopy = new Uint8Array(total);
    for (let i = 0; i < total; i++) alphaCopy[i] = d[i * 4 + 3];
    const shrink = edgeChoke > 0;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      const yMin = Math.max(0, y - radius);
      const yMax = Math.min(h - 1, y + radius);
      for (let x = 0; x < w; x++) {
        const idx = row + x;
        const a = alphaCopy[idx];
        if ((shrink && a === 0) || (!shrink && a === 255)) continue;
        let target = a;
        const xMin = Math.max(0, x - radius);
        const xMax = Math.min(w - 1, x + radius);
        for (let ny = yMin; ny <= yMax; ny++) {
          const nA = alphaCopy[ny * w + x];
          if (shrink ? nA < target : nA > target) target = nA;
        }
        for (let nx = xMin; nx <= xMax; nx++) {
          const nA = alphaCopy[row + nx];
          if (shrink ? nA < target : nA > target) target = nA;
        }
        d[idx * 4 + 3] = shrink ? Math.round(a * 0.35 + target * 0.65) : Math.round(a * 0.4 + target * 0.6);
      }
    }
  }

  // Color spill decontamination on semi-transparent boundary pixels only
  if (decontaminate) {
    const step = Math.max(2, Math.round(2 * resScale));
    const step2 = step * 2;
    const offsetsX = [-step, step, 0, 0, -step2, step2, -step2, step2];
    const offsetsY = [0, 0, -step, step, -step2, -step2, step2, step2];
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const p = (row + x) * 4;
        const a = d[p + 3];
        if (a <= 10 || a >= 236) continue;

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let count = 0;

        for (let k = 0; k < 8; k++) {
          const nx = Math.max(0, Math.min(w - 1, x + offsetsX[k]));
          const ny = Math.max(0, Math.min(h - 1, y + offsetsY[k]));
          const np = (ny * w + nx) * 4;
          if (d[np + 3] >= 235) {
            sumR += d[np];
            sumG += d[np + 1];
            sumB += d[np + 2];
            count++;
          }
        }

        if (count > 0) {
          const fgR = sumR / count;
          const fgG = sumG / count;
          const fgB = sumB / count;
          const weight = Math.min(0.88, ((240 - a) / 230) * 0.9);
          const inv = 1 - weight;
          d[p] = Math.round(d[p] * inv + fgR * weight);
          d[p + 1] = Math.round(d[p + 1] * inv + fgG * weight);
          d[p + 2] = Math.round(d[p + 2] * inv + fgB * weight);
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

export function buildMaskedForegroundCanvas(
  doc: DecodedImage,
  maskCanvas: HTMLCanvasElement,
  edgeFeather: number,
  maxDim?: number,
  edgeChoke = 0,
  decontaminate = true
): HTMLCanvasElement {
  const effectiveMaxDim = maxDim ?? 4096;
  const scale = Math.min(1, effectiveMaxDim / Math.max(doc.width, doc.height));
  const w = Math.max(1, Math.round(doc.width * scale));
  const h = Math.max(1, Math.round(doc.height * scale));
  const masked = document.createElement('canvas');
  masked.width = w;
  masked.height = h;
  const mCtx = masked.getContext('2d', {willReadFrequently: true});
  if (mCtx) {
    mCtx.imageSmoothingEnabled = true;
    mCtx.imageSmoothingQuality = 'high';
    mCtx.drawImage(doc.imageElement, 0, 0, w, h);
    mCtx.globalCompositeOperation = 'destination-in';
    if (edgeFeather > 0) {
      mCtx.filter = `blur(${edgeFeather * 0.55 * scale}px)`;
    }
    mCtx.drawImage(maskCanvas, 0, 0, w, h);
    mCtx.filter = 'none';
    mCtx.globalCompositeOperation = 'source-over';
    applyMaskEdgeCleanup(mCtx, w, h, edgeChoke, decontaminate);
  }
  return masked;
}

export async function renderEditedCanvas(
  doc: DecodedImage,
  state: EditState,
  options: RenderOptions = {}
): Promise<HTMLCanvasElement> {
  const {
    maxPreviewDimension,
    maskCanvas,
    maskedSourceCanvas,
    customBgImage,
    applyUpscale = false,
    opaqueBackgroundColor,
    ignoreCrop = false,
  } = options;

  // 1. Source dimensions with crop (or full image while adjusting free crop handles)
  const sx = ignoreCrop ? 0 : Math.max(0, Math.round(state.crop.x * doc.width));
  const sy = ignoreCrop ? 0 : Math.max(0, Math.round(state.crop.y * doc.height));
  const sw = ignoreCrop ? doc.width : Math.max(1, Math.round(state.crop.width * doc.width));
  const sh = ignoreCrop ? doc.height : Math.max(1, Math.round(state.crop.height * doc.height));

  // 2. Output dimensions after 90° rotation + target resize
  const isRotated90 = state.rotate90 === 90 || state.rotate90 === 270;
  let outW = ignoreCrop
    ? isRotated90
      ? doc.height
      : doc.width
    : Math.max(1, state.targetWidth || (isRotated90 ? sh : sw));
  let outH = ignoreCrop
    ? isRotated90
      ? doc.width
      : doc.height
    : Math.max(1, state.targetHeight || (isRotated90 ? sw : sh));

  if (!ignoreCrop && applyUpscale && state.enhance.upscaleFactor > 1) {
    outW = Math.min(8000, outW * state.enhance.upscaleFactor);
    outH = Math.min(8000, outH * state.enhance.upscaleFactor);
  }

  if (maxPreviewDimension && Math.max(outW, outH) > maxPreviewDimension) {
    const scale = maxPreviewDimension / Math.max(outW, outH);
    outW = Math.max(1, Math.round(outW * scale));
    outH = Math.max(1, Math.round(outH * scale));
  }

  // Create intermediate cropped/transformed foreground canvas
  const fgCanvas = document.createElement('canvas');
  fgCanvas.width = outW;
  fgCanvas.height = outH;
  const fgCtx = fgCanvas.getContext('2d', {willReadFrequently: true});
  if (!fgCtx) throw new Error('Canvas 2D context unavailable.');

  fgCtx.imageSmoothingEnabled = state.resampling !== 'pixelated';
  fgCtx.imageSmoothingQuality = state.resampling === 'smooth-high' ? 'high' : 'medium';

  // Apply foreground source with transforms
  const drawSource = (ctx: CanvasRenderingContext2D, source: CanvasImageSource, w: number, h: number, srcW = doc.width, srcH = doc.height) => {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    const totalRad = ((state.rotate90 + state.freeAngle) * Math.PI) / 180;
    ctx.rotate(totalRad);
    ctx.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);

    const drawW = isRotated90 ? h : w;
    const drawH = isRotated90 ? w : h;

    const scaleRatioX = srcW / doc.width;
    const scaleRatioY = srcH / doc.height;
    const rsx = sx * scaleRatioX;
    const rsy = sy * scaleRatioY;
    const rsw = sw * scaleRatioX;
    const rsh = sh * scaleRatioY;

    if (state.resizeFit === 'fill' || ignoreCrop) {
      ctx.drawImage(source, rsx, rsy, rsw, rsh, -drawW / 2, -drawH / 2, drawW, drawH);
    } else {
      const srcAspect = sw / sh;
      const dstAspect = drawW / drawH;
      let rw = drawW;
      let rh = drawH;
      if (state.resizeFit === 'contain') {
        if (srcAspect > dstAspect) rh = drawW / srcAspect;
        else rw = drawH * srcAspect;
      } else if (state.resizeFit === 'cover') {
        if (srcAspect > dstAspect) rw = drawH * srcAspect;
        else rh = drawW / srcAspect;
      }
      ctx.drawImage(source, rsx, rsy, rsw, rsh, -rw / 2, -rh / 2, rw, rh);
    }
    ctx.restore();
  };

  // Use pre-cached masked source when available for instant 60fps preview
  let foregroundSource: CanvasImageSource = doc.imageElement;
  let fgSrcW = doc.width;
  let fgSrcH = doc.height;
  let tempBuiltMaskCanvas: HTMLCanvasElement | null = null;
  if (state.background.hasMask) {
    if (maskedSourceCanvas) {
      foregroundSource = maskedSourceCanvas;
      fgSrcW = maskedSourceCanvas.width;
      fgSrcH = maskedSourceCanvas.height;
    } else if (maskCanvas) {
      const maxDocDim = Math.max(doc.width, doc.height);
      const exportMaskMaxDim =
        Math.max(outW, outH) <= 2400
          ? Math.min(maxDocDim, Math.max(outW, outH, 1600))
          : Math.min(maxDocDim, 4096);
      tempBuiltMaskCanvas = buildMaskedForegroundCanvas(
        doc,
        maskCanvas,
        state.background.edgeFeather,
        exportMaskMaxDim,
        state.background.edgeChoke,
        state.background.decontaminate
      );
      foregroundSource = tempBuiltMaskCanvas;
      fgSrcW = tempBuiltMaskCanvas.width;
      fgSrcH = tempBuiltMaskCanvas.height;
    }
  }

  fgCtx.filter = buildFilterString(state.adjustments, state.filter);
  drawSource(fgCtx, foregroundSource, outW, outH, fgSrcW, fgSrcH);
  fgCtx.filter = 'none';
  if (tempBuiltMaskCanvas) {
    tempBuiltMaskCanvas.width = 0;
    tempBuiltMaskCanvas.height = 0;
    tempBuiltMaskCanvas = null;
  }

  // Pixel tone & enhancement passes on foreground
  applyPixelToneAdjustments(fgCtx, outW, outH, state.adjustments);
  if (state.adjustments.sharpness > 0) {
    applySharpenConvolution(fgCtx, outW, outH, state.adjustments.sharpness);
  }
  if (
    state.enhance.denoise > 0 ||
    state.enhance.deblur > 0 ||
    state.enhance.lowLightBoost > 0 ||
    state.enhance.colorRestore
  ) {
    applyEnhancementPipeline(fgCtx, outW, outH, state.enhance);
  }

  // Composite final canvas (Background + Foreground + Creative Layers)
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const ctx = outCanvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  // Rounded corner clipping if set
  if (state.creative.borderRadius > 0) {
    const r = (Math.min(outW, outH) * state.creative.borderRadius) / 100;
    ctx.beginPath();
    ctx.roundRect(0, 0, outW, outH, r);
    ctx.clip();
  }

  // Background fill (for opaque formats like JPG/BMP or Background Replacement modes)
  if (opaqueBackgroundColor && (!state.background.hasMask || state.background.mode === 'transparent')) {
    ctx.fillStyle = opaqueBackgroundColor;
    ctx.fillRect(0, 0, outW, outH);
  }

  if (state.background.hasMask && state.background.mode !== 'transparent') {
    const bg = state.background;
    if (bg.mode === 'solid') {
      ctx.fillStyle = bg.solidColor;
      ctx.fillRect(0, 0, outW, outH);
    } else if (bg.mode === 'gradient') {
      const rad = (bg.gradientAngle * Math.PI) / 180;
      const x0 = outW / 2 - Math.cos(rad) * outW * 0.5;
      const y0 = outH / 2 - Math.sin(rad) * outH * 0.5;
      const x1 = outW / 2 + Math.cos(rad) * outW * 0.5;
      const y1 = outH / 2 + Math.sin(rad) * outH * 0.5;
      const grad = ctx.createLinearGradient(x0, y0, x1, y1);
      grad.addColorStop(0, bg.gradientFrom);
      grad.addColorStop(1, bg.gradientTo);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, outW, outH);
    } else if (bg.mode === 'blur') {
      ctx.save();
      ctx.filter = `blur(${bg.blurIntensity}px)`;
      drawSource(ctx, doc.imageElement, outW, outH);
      ctx.restore();
    } else if (bg.mode === 'image' && customBgImage) {
      const imgAspect = customBgImage.naturalWidth / customBgImage.naturalHeight;
      const dstAspect = outW / outH;
      let bw = outW;
      let bh = outH;
      if (imgAspect > dstAspect) bw = outH * imgAspect;
      else bh = outW / imgAspect;
      ctx.drawImage(customBgImage, (outW - bw) / 2, (outH - bh) / 2, bw, bh);
    } else if (bg.mode === 'original') {
      drawSource(ctx, doc.imageElement, outW, outH);
    }
  }

  // Draw foreground with optional subject scale, offset, and shadow
  ctx.save();
  if (state.background.hasMask) {
    if (state.background.shadowIntensity > 0) {
      ctx.shadowColor = `rgba(0, 0, 0, ${Math.min(0.75, state.background.shadowIntensity / 120)})`;
      ctx.shadowBlur = Math.max(8, Math.round(Math.min(outW, outH) * 0.03));
      ctx.shadowOffsetY = Math.round(Math.min(outW, outH) * 0.015);
    }
    const sc = state.background.subjectScale;
    const ox = state.background.subjectOffsetX * outW;
    const oy = state.background.subjectOffsetY * outH;
    ctx.translate(outW / 2 + ox, outH / 2 + oy);
    ctx.scale(sc, sc);
    ctx.drawImage(fgCanvas, -outW / 2, -outH / 2, outW, outH);
  } else {
    ctx.drawImage(fgCanvas, 0, 0, outW, outH);
  }
  ctx.restore();
  fgCanvas.width = 0;
  fgCanvas.height = 0;

  // Vignette
  if (state.adjustments.vignette > 0) {
    const vAlpha = Math.min(0.85, state.adjustments.vignette / 110);
    const grad = ctx.createRadialGradient(
      outW / 2,
      outH / 2,
      Math.min(outW, outH) * 0.25,
      outW / 2,
      outH / 2,
      Math.max(outW, outH) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${vAlpha})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, outW, outH);
  }

  // Creative: Brush strokes
  for (const stroke of state.creative.strokes) {
    if (stroke.points.length === 0) continue;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const lineW = (stroke.size / 1000) * Math.min(outW, outH);
    ctx.lineWidth = lineW;
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.globalCompositeOperation = stroke.isEraser ? 'destination-out' : 'source-over';
    if (stroke.points.length === 1) {
      ctx.beginPath();
      ctx.arc(stroke.points[0].x * outW, stroke.points[0].y * outH, Math.max(1, lineW / 2), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x * outW, stroke.points[0].y * outH);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].x * outW, stroke.points[i].y * outH);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Creative: Shapes
  for (const shape of state.creative.shapes) {
    ctx.save();
    ctx.globalAlpha = shape.opacity;
    ctx.fillStyle = shape.color;
    ctx.strokeStyle = shape.color;
    ctx.lineWidth = (shape.strokeWidth / 1000) * Math.min(outW, outH);
    const px = shape.x * outW;
    const py = shape.y * outH;
    const pw = shape.width * outW;
    const ph = shape.height * outH;
    if (shape.type === 'rect') {
      if (shape.strokeOnly) ctx.strokeRect(px, py, pw, ph);
      else ctx.fillRect(px, py, pw, ph);
    } else if (shape.type === 'circle') {
      ctx.beginPath();
      ctx.ellipse(px + pw / 2, py + ph / 2, Math.abs(pw / 2), Math.abs(ph / 2), 0, 0, Math.PI * 2);
      if (shape.strokeOnly) ctx.stroke();
      else ctx.fill();
    } else if (shape.type === 'line') {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + pw, py + ph);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Creative: Text layers
  for (const t of state.creative.texts) {
    if (!t.text.trim()) continue;
    ctx.save();
    ctx.globalAlpha = t.opacity;
    const fontPx = Math.max(12, Math.round(t.fontSize * Math.min(outW, outH) * 0.01));
    ctx.font = `${t.italic ? 'italic ' : ''}${t.bold ? 'bold ' : ''}${fontPx}px ${t.fontFamily}`;
    ctx.fillStyle = t.color;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(t.text, t.x * outW, t.y * outH);
    ctx.restore();
  }

  // Creative: Watermark
  if (state.creative.watermarkText.trim()) {
    ctx.save();
    ctx.globalAlpha = state.creative.watermarkOpacity;
    const wmSize = Math.max(14, Math.round(Math.min(outW, outH) * 0.045));
    ctx.font = `600 ${wmSize}px 'Plus Jakarta Sans', sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 4;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(state.creative.watermarkText, outW - wmSize * 0.6, outH - wmSize * 0.5);
    ctx.restore();
  }

  // Creative: Border frame
  if (state.creative.borderWidth > 0) {
    const bw = Math.min(Math.min(outW, outH) * 0.25, (state.creative.borderWidth / 100) * Math.min(outW, outH));
    ctx.save();
    ctx.strokeStyle = state.creative.borderColor;
    ctx.lineWidth = bw * 2;
    ctx.strokeRect(0, 0, outW, outH);
    ctx.restore();
  }

  return outCanvas;
}
