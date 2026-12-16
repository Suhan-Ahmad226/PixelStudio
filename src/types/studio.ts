export type Language = 'en' | 'bn';

export type ThemeMode = 'light' | 'dark';

export type ToolId =
  | 'background-remover'
  | 'background-changer'
  | 'image-resizer'
  | 'image-compressor'
  | 'image-converter'
  | 'image-enhancer'
  | 'photo-editor'
  | 'passport-photo-maker'
  | 'bulk-processor'
  | 'social-media-maker'
  | 'image-to-pdf'
  | 'pdf-to-image'
  | 'ocr'
  | 'metadata'
  | 'utilities';

export type EditorTab =
  | 'background'
  | 'resize'
  | 'crop'
  | 'compress'
  | 'enhance'
  | 'adjust'
  | 'filters'
  | 'creative'
  | 'export';

export type OutputFormat = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif' | 'image/bmp' | 'image/x-icon' | 'application/pdf';

export type CompressionMode = 'auto' | 'target-size' | 'quality' | 'lossless' | 'lossy' | 'balanced';

export type ResizeUnit = 'px' | 'percent' | 'cm' | 'in';
export type ResizeFit = 'contain' | 'cover' | 'fill';
export type ResamplingAlgorithm = 'smooth-high' | 'bilinear' | 'pixelated';

export type FilterPreset =
  | 'none'
  | 'bw'
  | 'vintage'
  | 'sepia'
  | 'warm'
  | 'cool'
  | 'cinematic'
  | 'portrait'
  | 'grayscale';

export type BackgroundMode = 'original' | 'transparent' | 'solid' | 'gradient' | 'blur' | 'image';

export interface CropRect {
  x: number; // normalized 0..1
  y: number;
  width: number;
  height: number;
}

export interface TextLayer {
  id: string;
  text: string;
  x: number; // normalized 0..1
  y: number;
  fontSize: number; // relative to min(w,h) * 0.01
  color: string;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  opacity: number;
}

export interface ShapeLayer {
  id: string;
  type: 'rect' | 'circle' | 'line';
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  strokeOnly: boolean;
  strokeWidth: number;
  opacity: number;
}

export interface BrushStroke {
  id: string;
  points: Array<{x: number; y: number}>; // normalized 0..1
  color: string;
  size: number; // px relative to 1000px base
  isEraser: boolean;
}

export interface AdjustmentsState {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  exposure: number; // -100..100
  highlights: number; // -100..100
  shadows: number; // -100..100
  temperature: number; // -100..100
  tint: number; // -100..100
  vibrance: number; // -100..100
  gamma: number; // 0.5..2.0 (default 1.0)
  sharpness: number; // 0..100
  blur: number; // 0..20
  vignette: number; // 0..100
}

export interface BackgroundState {
  hasMask: boolean;
  mode: BackgroundMode;
  solidColor: string;
  gradientFrom: string;
  gradientTo: string;
  gradientAngle: number;
  blurIntensity: number; // 4..40
  customBgUrl: string | null;
  edgeFeather: number; // 0..12
  edgeChoke: number; // -5..5 px (shrink/expand cutout edge)
  decontaminate: boolean; // remove background color halo on semi-transparent edges
  subjectScale: number; // 0.5..1.5
  subjectOffsetX: number; // -0.4..0.4
  subjectOffsetY: number; // -0.4..0.4
  shadowIntensity: number; // 0..100
}

export interface CreativeState {
  texts: TextLayer[];
  shapes: ShapeLayer[];
  strokes: BrushStroke[];
  borderWidth: number;
  borderColor: string;
  borderRadius: number; // 0..50 (%)
  watermarkText: string;
  watermarkOpacity: number;
}

export interface EnhanceState {
  upscaleFactor: 1 | 2 | 4;
  denoise: number; // 0..100
  deblur: number; // 0..100
  lowLightBoost: number; // 0..100
  colorRestore: boolean;
}

export interface EditState {
  rotate90: 0 | 90 | 180 | 270;
  freeAngle: number; // -45..45
  flipH: boolean;
  flipV: boolean;
  crop: CropRect;
  targetWidth: number;
  targetHeight: number;
  lockAspectRatio: boolean;
  resizeUnit: ResizeUnit;
  resizeFit: ResizeFit;
  resampling: ResamplingAlgorithm;
  dpi: 72 | 96 | 150 | 300;
  filter: FilterPreset;
  adjustments: AdjustmentsState;
  background: BackgroundState;
  creative: CreativeState;
  enhance: EnhanceState;
}

export interface ExportSettings {
  format: OutputFormat;
  quality: number; // 1..100
  compressionMode: CompressionMode;
  targetSizeKB: number | null;
  keepMetadata: boolean;
  filename: string;
  backgroundColorForOpaque: string;
}

export interface DecodedImage {
  id: string;
  fileName: string;
  mimeType: string;
  originalSize: number;
  width: number;
  height: number;
  objectUrl: string;
  bitmap: ImageBitmap | null;
  imageElement: HTMLImageElement;
  exif: Record<string, unknown> | null;
  isAnimatedGif: boolean;
}

export interface CompressionResult {
  blob: Blob;
  actualSize: number;
  achievedQuality: number;
  targetAchieved: boolean;
  message: string;
  recommendedWidth?: number;
  recommendedHeight?: number;
}

export interface HistoryRecord {
  id: string;
  tool: string;
  originalName: string;
  originalSize: number;
  outputSize: number;
  width: number;
  height: number;
  format: string;
  createdAt: number;
  expiresAt: number;
  thumbnailDataUrl?: string;
  outputBlob?: Blob;
}

export interface PassportPreset {
  id: string;
  country: string;
  countryBn: string;
  documentType: string;
  documentTypeBn: string;
  widthMm: number;
  heightMm: number;
  dpi: 300;
  widthPx: number;
  heightPx: number;
  backgroundColor: string;
  headHeightRatioMin: number;
  headHeightRatioMax: number;
  specificationNote: string;
  verifiedDate: string;
  sourceRef: string;
}

export interface SocialPreset {
  id: string;
  platform: 'Facebook' | 'Instagram' | 'YouTube' | 'TikTok' | 'LinkedIn' | 'X' | 'Pinterest' | 'WhatsApp';
  label: string;
  width: number;
  height: number;
  aspectLabel: string;
}
