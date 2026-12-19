import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  FlipHorizontal,
  FlipVertical,
  RotateCcw,
  RotateCw,
  Trash2,
  Plus,
  Download,
  Copy,
  Check,
  Wand2,
  Eraser,
  Paintbrush,
  Crop,
  ImagePlus,
  Loader2,
} from 'lucide-react';
import {
  BackgroundMode,
  CompressionResult,
  DecodedImage,
  EditState,
  EditorTab,
  ExportSettings,
  FilterPreset,
  OutputFormat,
  ResizeUnit,
} from '../../types/studio';
import {SAMPLE_IMAGES} from '../../data/presets';
import {
  BgQualityMode,
  BgRemovalMetadata,
  ModelId,
  RoutingMode,
  SubjectFocusMode,
  VisionAnalysisResult,
} from '../../engine/backgroundEngine';
import {COMMERCIAL_MODEL_REGISTRY} from '../../engine/modelRouter';
import {formatBytes} from '../../engine/compressionEngine';
import {isAvifEncodingSupported} from '../../engine/encoders';
import {DEFAULT_ADJUSTMENTS} from '../../engine/imageRenderer';
import {LazyImage} from '../LoadingPrimitives';
import {NumericInput} from '../NumericInput';

const SOLID_COLOR_SWATCHES = [
  {hex: '#ffffff', label: 'Pure White'},
  {hex: '#f1f5f9', label: 'Studio Light'},
  {hex: '#fef3c7', label: 'Warm Cream'},
  {hex: '#000000', label: 'Jet Black'},
  {hex: '#0f172a', label: 'Slate Dark'},
  {hex: '#dbeafe', label: 'Passport Blue'},
  {hex: '#38bdf8', label: 'Sky Blue'},
  {hex: '#1e3a8a', label: 'Royal Navy'},
  {hex: '#10b981', label: 'Emerald'},
  {hex: '#ef4444', label: 'Coral Red'},
  {hex: '#f43f5e', label: 'Rose'},
  {hex: '#6366f1', label: 'Violet'},
];

const GRADIENT_PRESETS = [
  {label: 'Studio Navy', from: '#1e3a8a', to: '#3b82f6', angle: 135},
  {label: 'Ocean Teal', from: '#0f766e', to: '#38bdf8', angle: 135},
  {label: 'Sunset Glow', from: '#f97316', to: '#ec4899', angle: 120},
  {label: 'Mint Fresh', from: '#10b981', to: '#a7f3d0', angle: 145},
  {label: 'Charcoal', from: '#0f172a', to: '#334155', angle: 180},
  {label: 'Royal Plum', from: '#4c1d95', to: '#ec4899', angle: 135},
];

interface EditorPanelProps {
  tab: EditorTab;
  doc: DecodedImage;
  state: EditState;
  updateState: (updater: (prev: EditState) => EditState, recordHistory?: boolean) => void;
  exportSettings: ExportSettings;
  setExportSettings: React.Dispatch<React.SetStateAction<ExportSettings>>;
  compressionResult: CompressionResult | null;
  isCompressing: boolean;
  onRunCompression: () => void;
  onRunBgRemoval: () => void;
  onQuickApplyBackground: (bgMode: BackgroundMode, patch?: Partial<EditState['background']>) => void;
  onSelectPresetBgUrl: (url: string) => void;
  bgQuality: BgQualityMode;
  setBgQuality: (q: BgQualityMode) => void;
  routingMode?: RoutingMode;
  setRoutingMode?: (m: RoutingMode) => void;
  manualModelId?: ModelId;
  setManualModelId?: (id: ModelId) => void;
  bgMetadata?: BgRemovalMetadata | null;
  onCancelBgRemoval?: () => void;
  remoteGpuAvailable?: boolean;
  onRequestRemoteGpu?: () => void;
  subjectFocus: SubjectFocusMode;
  setSubjectFocus: (m: SubjectFocusMode) => void;
  visionAnalysis: VisionAnalysisResult | null;
  showDetectionBoxes: boolean;
  setShowDetectionBoxes: (v: boolean) => void;
  bgProgress: {stage: string; progress: number; modelLabel?: string; backendLabel?: string} | null;
  bgError: string | null;
  brushMode: 'none' | 'mask-erase' | 'mask-restore' | 'draw';
  setBrushMode: (m: 'none' | 'mask-erase' | 'mask-restore' | 'draw') => void;
  brushSize: number;
  setBrushSize: (n: number) => void;
  brushHardness?: number;
  setBrushHardness?: (n: number) => void;
  brushOpacity?: number;
  setBrushOpacity?: (n: number) => void;
  drawColor: string;
  setDrawColor: (c: string) => void;
  onUploadCustomBg: (file: File) => void;
  cropAspect: number | null;
  setCropAspect: (ratio: number | null) => void;
  isAdjustingCrop: boolean;
  setIsAdjustingCrop: (v: boolean) => void;
  onDownload: () => void;
  onCopyImage: () => void;
  copied: boolean;
  isExporting: boolean;
}

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}> = ({label, value, min, max, step = 1, unit = '', onChange}) => {
  const sliderId = React.useId();
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <label htmlFor={sliderId} className="font-medium text-slate-700 dark:text-slate-300">
          {label}
        </label>
        <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
          {value}
          {unit}
        </span>
      </div>
      <input
        id={sliderId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer accent-blue-600"
      />
    </div>
  );
};

export const EditorToolPanels: React.FC<EditorPanelProps> = ({
  tab,
  doc,
  state,
  updateState,
  exportSettings,
  setExportSettings,
  compressionResult,
  isCompressing,
  onRunCompression,
  onRunBgRemoval,
  onQuickApplyBackground,
  onSelectPresetBgUrl,
  bgQuality,
  setBgQuality,
  routingMode = 'auto',
  setRoutingMode,
  manualModelId = 'ormbg-quantized',
  setManualModelId,
  bgMetadata = null,
  onCancelBgRemoval,
  remoteGpuAvailable = false,
  onRequestRemoteGpu,
  subjectFocus,
  setSubjectFocus,
  visionAnalysis,
  showDetectionBoxes,
  setShowDetectionBoxes,
  bgProgress,
  bgError,
  brushMode,
  setBrushMode,
  brushSize,
  setBrushSize,
  brushHardness = 55,
  setBrushHardness,
  brushOpacity = 100,
  setBrushOpacity,
  drawColor,
  setDrawColor,
  onUploadCustomBg,
  cropAspect,
  setCropAspect,
  isAdjustingCrop,
  setIsAdjustingCrop,
  onDownload,
  onCopyImage,
  copied,
  isExporting,
}) => {
  const avifSupported = isAvifEncodingSupported();
  const [targetSizeUnit, setTargetSizeUnit] = React.useState<'KB' | 'MB'>('KB');

  if (tab === 'background') {
    const bg = state.background;
    const presetBackdrops = [
      {label: 'Sample Product', url: SAMPLE_IMAGES[1].url},
      {label: 'Sample Landscape', url: SAMPLE_IMAGES[2].url},
    ];

    return (
      <div className="space-y-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Background</h3>
            {bg.hasMask && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Cutout ready
              </span>
            )}
          </div>
          <div className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              AI Routing Mode
            </span>
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(
                [
                  ['auto', 'Auto'],
                  ['fast', 'Fast'],
                  ['quality', 'Quality'],
                  ['manual', 'Manual'],
                ] as const
              ).map(([modeKey, label]) => (
                <button
                  key={modeKey}
                  type="button"
                  disabled={!!bgProgress}
                  onClick={() => {
                    if (setRoutingMode) setRoutingMode(modeKey);
                    if (modeKey === 'fast') setBgQuality('fast');
                    else if (modeKey === 'quality') setBgQuality('hd');
                  }}
                  className={`rounded-md py-1.5 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                    routingMode === modeKey
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {routingMode === 'manual' && setManualModelId && (
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Commercially Licensed Model
              <select
                value={manualModelId}
                disabled={!!bgProgress}
                onChange={(e) => setManualModelId(e.target.value as ModelId)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {Object.values(COMMERCIAL_MODEL_REGISTRY).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id === 'modnet-portrait'
                      ? `${m.displayName} — Ultra-Fast (${m.license}, ~${Math.round(m.approxBytes / 1_000_000)} MB)`
                      : `${m.displayName} (${m.license}, ~${Math.round(m.approxBytes / 1_000_000)} MB)`}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Subject Detection Focus
            </span>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(
                [
                  ['auto', 'Auto AI'],
                  ['portrait', 'Face / Person'],
                  ['object', 'Object'],
                ] as const
              ).map(([modeKey, label]) => (
                <button
                  key={modeKey}
                  type="button"
                  disabled={!!bgProgress}
                  onClick={() => setSubjectFocus(modeKey)}
                  className={`rounded-md py-1.5 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                    subjectFocus === modeKey
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!!bgProgress}
              onClick={onRunBgRemoval}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {bgProgress ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
              {bgProgress
                ? `Processing (${Math.min(100, Math.max(0, Math.round(bgProgress.progress)))}%)...`
                : bg.hasMask
                  ? `Re-Run Cutout`
                  : 'Remove Background'}
            </button>
            {bgProgress && onCancelBgRemoval && (
              <button
                type="button"
                onClick={onCancelBgRemoval}
                className="rounded-lg border border-red-300 bg-white px-3 py-2.5 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-slate-900 dark:text-red-300"
              >
                Cancel
              </button>
            )}
          </div>

          {remoteGpuAvailable && onRequestRemoteGpu && (
            <button
              type="button"
              disabled={!!bgProgress}
              onClick={onRequestRemoteGpu}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200"
            >
              Use Optional Remote GPU (Requires Consent)
            </button>
          )}

          {bgMetadata && !bgProgress && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] space-y-1 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {bgMetadata.modelDisplayName}
                </span>
                <span className="font-mono-tabular shrink-0 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                  {bgMetadata.license}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono-tabular text-[10px] text-slate-600 dark:text-slate-400">
                <span>Runtime: {bgMetadata.backendUsed.toUpperCase()}</span>
                <span>{(bgMetadata.elapsedMs / 1000).toFixed(2)}s</span>
                <span>FG: {Math.round(bgMetadata.metrics.foregroundRatio * 100)}%</span>
                <span>Soft edge: {Math.round(bgMetadata.metrics.softEdgeRatio * 100)}%</span>
              </div>
              {bgMetadata.disclosureNote && (
                <p className="text-[10px] text-amber-700 dark:text-amber-300 leading-snug">
                  {bgMetadata.disclosureNote}
                </p>
              )}
            </div>
          )}

          {visionAnalysis && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] dark:border-slate-800 dark:bg-slate-800/50">
              <div className="min-w-0">
                <span className="block font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {visionAnalysis.summaryLabel}
                </span>
                <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                  {visionAnalysis.hasHumanSubject
                    ? 'Face & hair protection active'
                    : 'Object contour detection active'}
                </span>
              </div>
              {(visionAnalysis.faces.length > 0 || visionAnalysis.objects.length > 0) && (
                <button
                  type="button"
                  onClick={() => setShowDetectionBoxes(!showDetectionBoxes)}
                  className={`shrink-0 rounded border px-2 py-1 text-[10px] font-semibold transition-colors ${
                    showDetectionBoxes
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  {showDetectionBoxes ? 'Hide Boxes' : 'Show Boxes'}
                </button>
              )}
            </div>
          )}

          {bgProgress && (
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, Math.max(0, Math.round(bgProgress.progress)))}
              aria-label={bgProgress.stage}
              className="space-y-1.5 rounded-lg border border-blue-200/80 bg-blue-50/70 p-2.5 dark:border-blue-900/70 dark:bg-blue-950/30"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                  {bgProgress.stage}
                </span>
                <span className="font-mono-tabular shrink-0 font-semibold text-blue-700 dark:text-blue-300">
                  {Math.min(100, Math.max(0, Math.round(bgProgress.progress)))}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-500 transition-[width] duration-300 ease-out"
                  style={{width: `${Math.min(100, Math.max(4, bgProgress.progress))}%`}}
                />
              </div>
            </div>
          )}

          {bgError && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
              {bgError}
            </div>
          )}
        </div>

        {/* Always-accessible Background Replacement section (auto-triggers fast AI cutout if no mask yet) */}
        <div className="border-t border-slate-200 pt-4 dark:border-slate-800 space-y-3">
          <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Background Style</h4>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['transparent', 'Transparent'],
                ['solid', 'Solid Color'],
                ['gradient', 'Gradient'],
                ['blur', 'Blur BG'],
                ['image', 'Custom Photo'],
                ['original', 'Original'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                disabled={!!bgProgress}
                onClick={() => onQuickApplyBackground(m)}
                className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                  bg.mode === m
                    ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-slate-200 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* 1-Click Quick Solid Colors (always visible for instant switching) */}
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Solid Colors
              </span>
              <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                {bg.mode === 'solid' ? bg.solidColor : '1-Click Apply'}
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {SOLID_COLOR_SWATCHES.map((sw) => {
                const selected = bg.mode === 'solid' && bg.solidColor.toLowerCase() === sw.hex;
                return (
                  <button
                    key={sw.hex}
                    type="button"
                    disabled={!!bgProgress}
                    title={sw.label}
                    aria-label={`Apply solid color ${sw.label}`}
                    onClick={() => onQuickApplyBackground('solid', {solidColor: sw.hex})}
                    className={`h-7 w-full rounded-md border transition-transform hover:scale-105 ${
                      selected
                        ? 'ring-2 ring-blue-600 ring-offset-1 border-blue-600 dark:ring-offset-slate-900'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                    style={{backgroundColor: sw.hex}}
                  />
                );
              })}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <input
                type="color"
                value={bg.solidColor}
                aria-label="Pick custom solid background color"
                onChange={(e) => onQuickApplyBackground('solid', {solidColor: e.target.value})}
                className="h-8 w-10 shrink-0 cursor-pointer rounded border border-slate-300 bg-transparent"
              />
              <input
                type="text"
                value={bg.solidColor}
                aria-label="Hex color code"
                onChange={(e) => onQuickApplyBackground('solid', {solidColor: e.target.value})}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          {bg.mode === 'gradient' && (
            <div className="space-y-2.5 rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
              <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Gradient Presets
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {GRADIENT_PRESETS.map((gp) => (
                  <button
                    key={gp.label}
                    type="button"
                    onClick={() =>
                      onQuickApplyBackground('gradient', {
                        gradientFrom: gp.from,
                        gradientTo: gp.to,
                        gradientAngle: gp.angle,
                      })
                    }
                    className="group relative h-8 overflow-hidden rounded-md border border-slate-300 text-[10px] font-semibold text-white shadow-xs dark:border-slate-600"
                    style={{
                      background: `linear-gradient(${gp.angle}deg, ${gp.from}, ${gp.to})`,
                    }}
                  >
                    <span className="drop-shadow-xs">{gp.label}</span>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="text-xs text-slate-600 dark:text-slate-400">
                  From
                  <input
                    type="color"
                    value={bg.gradientFrom}
                    onChange={(e) =>
                      updateState((p) => ({...p, background: {...p.background, gradientFrom: e.target.value}}))
                    }
                    className="mt-1 block h-8 w-full cursor-pointer rounded"
                  />
                </label>
                <label className="text-xs text-slate-600 dark:text-slate-400">
                  To
                  <input
                    type="color"
                    value={bg.gradientTo}
                    onChange={(e) =>
                      updateState((p) => ({...p, background: {...p.background, gradientTo: e.target.value}}))
                    }
                    className="mt-1 block h-8 w-full cursor-pointer rounded"
                  />
                </label>
              </div>
              <SliderRow
                label="Angle"
                value={bg.gradientAngle}
                min={0}
                max={360}
                unit="°"
                onChange={(v) =>
                  updateState((p) => ({...p, background: {...p.background, gradientAngle: v}}))
                }
              />
            </div>
          )}

          {bg.mode === 'blur' && (
            <SliderRow
              label="Blur Intensity"
              value={bg.blurIntensity}
              min={4}
              max={40}
              unit="px"
              onChange={(v) =>
                updateState((p) => ({...p, background: {...p.background, blurIntensity: v}}))
              }
            />
          )}

          {/* Custom Image Upload + Preset Scenes (always easy to upload any background) */}
          <div className="space-y-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
            <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              Custom Background Image
            </span>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-blue-400 bg-blue-50/40 p-2.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-50 dark:border-blue-700 dark:bg-blue-950/30 dark:text-blue-300 dark:hover:bg-blue-950/50">
              <ImagePlus className="h-4 w-4 shrink-0" />
              <span>Upload Any Background Photo</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadCustomBg(f);
                  e.target.value = '';
                }}
              />
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {presetBackdrops.map((pb) => (
                <button
                  key={pb.label}
                  type="button"
                  disabled={!!bgProgress}
                  onClick={() => onSelectPresetBgUrl(pb.url)}
                  className={`group relative h-12 overflow-hidden rounded-md border text-left transition-all ${
                    bg.mode === 'image' && bg.customBgUrl === pb.url
                      ? 'border-blue-600 ring-2 ring-blue-600'
                      : 'border-slate-300 hover:border-blue-500 dark:border-slate-700'
                  }`}
                >
                  <LazyImage
                    src={pb.url}
                    alt={pb.label}
                    wrapperClassName="h-full w-full"
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                  <span className="absolute inset-x-0 bottom-0 bg-slate-950/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
                    {pb.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {bg.hasMask && (
          <details open className="border-t border-slate-200 pt-3 dark:border-slate-800">
            <summary className="cursor-pointer select-none text-xs font-semibold text-slate-800 dark:text-slate-200">
              Mask Brush & Refinement
            </summary>
            <div className="mt-3 space-y-4">
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setBrushMode('none')}
                  className={`rounded-md border py-1.5 text-xs font-medium ${
                    brushMode === 'none'
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                      : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  View
                </button>
                <button
                  type="button"
                  onClick={() => setBrushMode('mask-erase')}
                  className={`inline-flex items-center justify-center gap-1 rounded-md border py-1.5 text-xs font-medium ${
                    brushMode === 'mask-erase'
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                      : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Eraser className="h-3.5 w-3.5" />
                  Erase
                </button>
                <button
                  type="button"
                  onClick={() => setBrushMode('mask-restore')}
                  className={`inline-flex items-center justify-center gap-1 rounded-md border py-1.5 text-xs font-medium ${
                    brushMode === 'mask-restore'
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                      : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Paintbrush className="h-3.5 w-3.5" />
                  Restore
                </button>
              </div>
              {brushMode !== 'none' && (
                <div className="space-y-3">
                  <SliderRow label="Brush Size" value={brushSize} min={6} max={90} unit="px" onChange={setBrushSize} />
                  {setBrushHardness && (
                    <SliderRow label="Brush Hardness" value={brushHardness} min={0} max={100} unit="%" onChange={setBrushHardness} />
                  )}
                  {setBrushOpacity && (
                    <SliderRow label="Brush Opacity" value={brushOpacity} min={10} max={100} unit="%" onChange={setBrushOpacity} />
                  )}
                </div>
              )}
              <SliderRow
                label="Edge Feather"
                value={bg.edgeFeather}
                min={0}
                max={12}
                unit="px"
                onChange={(v) => updateState((p) => ({...p, background: {...p.background, edgeFeather: v}}))}
              />
              <SliderRow
                label="Edge Shrink / Expand"
                value={bg.edgeChoke}
                min={-4}
                max={4}
                unit="px"
                onChange={(v) => updateState((p) => ({...p, background: {...p.background, edgeChoke: v}}))}
              />
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={bg.decontaminate}
                  onChange={(e) =>
                    updateState((p) => ({
                      ...p,
                      background: {...p.background, decontaminate: e.target.checked},
                    }))
                  }
                  className="rounded border-slate-300 accent-blue-600"
                />
                Remove Edge Color Halo
              </label>
              <SliderRow
                label="Subject Scale"
                value={Math.round(bg.subjectScale * 100)}
                min={50}
                max={150}
                unit="%"
                onChange={(v) => updateState((p) => ({...p, background: {...p.background, subjectScale: v / 100}}))}
              />
              <SliderRow
                label="Horizontal Position"
                value={Math.round(bg.subjectOffsetX * 100)}
                min={-40}
                max={40}
                unit="%"
                onChange={(v) => updateState((p) => ({...p, background: {...p.background, subjectOffsetX: v / 100}}))}
              />
              <SliderRow
                label="Vertical Position"
                value={Math.round(bg.subjectOffsetY * 100)}
                min={-40}
                max={40}
                unit="%"
                onChange={(v) => updateState((p) => ({...p, background: {...p.background, subjectOffsetY: v / 100}}))}
              />
              <SliderRow
                label="Drop Shadow"
                value={bg.shadowIntensity}
                min={0}
                max={100}
                onChange={(v) => updateState((p) => ({...p, background: {...p.background, shadowIntensity: v}}))}
              />
            </div>
          </details>
        )}
      </div>
    );
  }

  if (tab === 'resize') {
    const isRot90 = state.rotate90 === 90 || state.rotate90 === 270;
    const visOrigW = Math.max(1, Math.round((isRot90 ? doc.height * state.crop.height : doc.width * state.crop.width)));
    const visOrigH = Math.max(1, Math.round((isRot90 ? doc.width * state.crop.width : doc.height * state.crop.height)));
    const aspect = visOrigW / Math.max(1, visOrigH);
    const toDisplayUnit = (px: number, unit: ResizeUnit, origPx: number): string => {
      if (unit === 'px') return String(px);
      if (unit === 'percent') return String(Math.round((px / Math.max(1, origPx)) * 100));
      if (unit === 'in') return (px / state.dpi).toFixed(2);
      return ((px / state.dpi) * 2.54).toFixed(2);
    };
    const fromDisplayUnit = (val: number, unit: ResizeUnit, origPx: number): number => {
      if (unit === 'px') return Math.max(1, Math.round(val));
      if (unit === 'percent') return Math.max(1, Math.round((val / 100) * origPx));
      if (unit === 'in') return Math.max(1, Math.round(val * state.dpi));
      return Math.max(1, Math.round((val / 2.54) * state.dpi));
    };

    const setWidth = (raw: number) => {
      const px = fromDisplayUnit(raw, state.resizeUnit, visOrigW);
      updateState((p) => ({
        ...p,
        targetWidth: px,
        targetHeight: p.lockAspectRatio ? Math.max(1, Math.round(px / aspect)) : p.targetHeight,
      }));
    };

    const setHeight = (raw: number) => {
      const px = fromDisplayUnit(raw, state.resizeUnit, visOrigH);
      updateState((p) => ({
        ...p,
        targetHeight: px,
        targetWidth: p.lockAspectRatio ? Math.max(1, Math.round(px * aspect)) : p.targetWidth,
      }));
    };

    const resizePresets = [
      {label: 'Square 500×500', w: 500, h: 500},
      {label: 'HD 1280×720', w: 1280, h: 720},
      {label: 'Full HD 1920×1080', w: 1920, h: 1080},
      {label: '4K 3840×2160', w: 3840, h: 2160},
      {label: 'Instagram 1080×1080', w: 1080, h: 1080},
      {label: 'Story 1080×1920', w: 1080, h: 1920},
    ];

    return (
      <div className="space-y-5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Dimensions & Unit</h3>
          <div className="mt-2 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {(['px', 'percent', 'cm', 'in'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => updateState((p) => ({...p, resizeUnit: u}))}
                className={`rounded-md py-1 text-xs font-medium ${
                  state.resizeUnit === u
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {u === 'percent' ? '%' : u}
              </button>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Width ({state.resizeUnit})
              <NumericInput
                step={state.resizeUnit === 'px' || state.resizeUnit === 'percent' ? 1 : 0.1}
                min={state.resizeUnit === 'px' || state.resizeUnit === 'percent' ? 1 : 0.1}
                max={state.resizeUnit === 'px' ? 12000 : state.resizeUnit === 'percent' ? 1000 : 200}
                integer={state.resizeUnit === 'px' || state.resizeUnit === 'percent'}
                fallback={Number(toDisplayUnit(state.targetWidth, state.resizeUnit, visOrigW)) || 100}
                value={Number(toDisplayUnit(state.targetWidth, state.resizeUnit, visOrigW))}
                onChange={(next) => {
                  if (next !== null) setWidth(next);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Height ({state.resizeUnit})
              <NumericInput
                step={state.resizeUnit === 'px' || state.resizeUnit === 'percent' ? 1 : 0.1}
                min={state.resizeUnit === 'px' || state.resizeUnit === 'percent' ? 1 : 0.1}
                max={state.resizeUnit === 'px' ? 12000 : state.resizeUnit === 'percent' ? 1000 : 200}
                integer={state.resizeUnit === 'px' || state.resizeUnit === 'percent'}
                fallback={Number(toDisplayUnit(state.targetHeight, state.resizeUnit, visOrigH)) || 100}
                value={Number(toDisplayUnit(state.targetHeight, state.resizeUnit, visOrigH))}
                onChange={(next) => {
                  if (next !== null) setHeight(next);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
          </div>

          <label className="mt-3 flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={state.lockAspectRatio}
              onChange={(e) => updateState((p) => ({...p, lockAspectRatio: e.target.checked}))}
              className="rounded border-slate-300 accent-blue-600"
            />
            Maintain aspect ratio
          </label>
        </div>

        <div className="border-t border-slate-200 pt-4 dark:border-slate-800 space-y-3">
          <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Fit, DPI & Resampling</h4>
          <div className="grid grid-cols-3 gap-1.5">
            {(['fill', 'contain', 'cover'] as const).map((fit) => (
              <button
                key={fit}
                type="button"
                onClick={() => updateState((p) => ({...p, resizeFit: fit}))}
                className={`rounded-md border py-1.5 text-xs font-medium capitalize ${
                  state.resizeFit === fit
                    ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {fit}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-slate-600 dark:text-slate-400">
              DPI
              <select
                value={state.dpi}
                onChange={(e) => updateState((p) => ({...p, dpi: Number(e.target.value) as 72 | 96 | 150 | 300}))}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value={72}>72 DPI (Screen)</option>
                <option value={96}>96 DPI (Web)</option>
                <option value={150}>150 DPI (Draft Print)</option>
                <option value={300}>300 DPI (Photo Print)</option>
              </select>
            </label>
            <label className="text-xs text-slate-600 dark:text-slate-400">
              Resampling
              <select
                value={state.resampling}
                onChange={(e) =>
                  updateState((p) => ({...p, resampling: e.target.value as EditState['resampling']}))
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="smooth-high">High Quality (Lanczos/Bicubic)</option>
                <option value="bilinear">Bilinear</option>
                <option value="pixelated">Nearest Neighbor</option>
              </select>
            </label>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Quick Presets</h4>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {resizePresets.map((pr) => (
              <button
                key={pr.label}
                type="button"
                onClick={() =>
                  updateState((p) => ({...p, targetWidth: pr.w, targetHeight: pr.h, lockAspectRatio: false}))
                }
                className="rounded-md border border-slate-200 px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:border-blue-500 dark:border-slate-700 dark:text-slate-300"
              >
                {pr.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'crop') {
    const isRot90 = state.rotate90 === 90 || state.rotate90 === 270;
    const visW = isRot90 ? doc.height : doc.width;
    const visH = isRot90 ? doc.width : doc.height;
    const cropPxW = Math.max(1, Math.round((isRot90 ? state.crop.height : state.crop.width) * visW));
    const cropPxH = Math.max(1, Math.round((isRot90 ? state.crop.width : state.crop.height) * visH));

    const resetFullCrop = () => {
      setCropAspect(null);
      setIsAdjustingCrop(true);
      updateState((p) => {
        const rot = p.rotate90 === 90 || p.rotate90 === 270;
        return {
          ...p,
          crop: {x: 0, y: 0, width: 1, height: 1},
          targetWidth: rot ? doc.height : doc.width,
          targetHeight: rot ? doc.width : doc.height,
        };
      });
    };

    const applyAspectCrop = (ratio: number | null) => {
      setCropAspect(ratio);
      setIsAdjustingCrop(true);
      if (!ratio) {
        return;
      }
      const visRatio = visW / visH;
      let vw = 1;
      let vh = 1;
      if (visRatio > ratio) {
        vw = ratio / visRatio;
      } else {
        vh = visRatio / ratio;
      }
      const vx = (1 - vw) / 2;
      const vy = (1 - vh) / 2;
      const nw = Math.round(vw * visW);
      const nh = Math.round(vh * visH);
      updateState((p) => {
        const rot = p.rotate90 === 90 || p.rotate90 === 270;
        return {
          ...p,
          crop: rot ? {x: vy, y: vx, width: vh, height: vw} : {x: vx, y: vy, width: vw, height: vh},
          targetWidth: nw,
          targetHeight: nh,
        };
      });
    };

    const aspectChoices: Array<{label: string; ratio: number | null}> = [
      {label: 'Free Crop', ratio: null},
      {label: '1:1 Square', ratio: 1},
      {label: '4:3 Photo', ratio: 4 / 3},
      {label: '16:9 Wide', ratio: 16 / 9},
      {label: '3:4 Portrait', ratio: 3 / 4},
      {label: '9:16 Story', ratio: 9 / 16},
      {label: '4:5 Social', ratio: 4 / 5},
    ];

    return (
      <div className="space-y-4">
        <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-900/60 dark:bg-blue-950/30">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Free Crop</h3>
            <span className="font-mono-tabular text-[11px] font-semibold text-blue-700 dark:text-blue-300">
              {cropPxW} × {cropPxH} px
            </span>
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsAdjustingCrop(!isAdjustingCrop)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                isAdjustingCrop
                  ? 'bg-blue-700 text-white hover:bg-blue-800 dark:bg-blue-600'
                  : 'border border-blue-600 bg-white text-blue-700 hover:bg-blue-50 dark:bg-slate-900 dark:text-blue-300'
              }`}
            >
              {isAdjustingCrop ? <Check className="h-3.5 w-3.5" /> : <Crop className="h-3.5 w-3.5" />}
              {isAdjustingCrop ? 'Apply Preview' : 'Adjust Crop'}
            </button>
            <button
              type="button"
              onClick={resetFullCrop}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              Reset
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Aspect Ratio</h4>
          <div className="grid grid-cols-2 gap-1.5">
            {aspectChoices.map((item) => {
              const isSelected =
                item.ratio === null
                  ? cropAspect === null
                  : cropAspect !== null && Math.abs(cropAspect - item.ratio) < 0.001;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => applyAspectCrop(item.ratio)}
                  className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'border-slate-200 text-slate-700 hover:border-blue-500 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-slate-200 pt-3.5 dark:border-slate-800">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Rotate & Flip</h3>
          <div className="mt-2 grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() =>
                updateState((p) => ({
                  ...p,
                  rotate90: (((p.rotate90 + 270) % 360) as 0 | 90 | 180 | 270),
                  targetWidth: p.targetHeight,
                  targetHeight: p.targetWidth,
                }))
              }
              title="Rotate 90° Left"
              className="flex items-center justify-center rounded-lg border border-slate-200 py-2 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                updateState((p) => ({
                  ...p,
                  rotate90: (((p.rotate90 + 90) % 360) as 0 | 90 | 180 | 270),
                  targetWidth: p.targetHeight,
                  targetHeight: p.targetWidth,
                }))
              }
              title="Rotate 90° Right"
              className="flex items-center justify-center rounded-lg border border-slate-200 py-2 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => updateState((p) => ({...p, flipH: !p.flipH}))}
              title="Flip Horizontal"
              className={`flex items-center justify-center rounded-lg border py-2 ${
                state.flipH
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
              }`}
            >
              <FlipHorizontal className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => updateState((p) => ({...p, flipV: !p.flipV}))}
              title="Flip Vertical"
              className={`flex items-center justify-center rounded-lg border py-2 ${
                state.flipV
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
              }`}
            >
              <FlipVertical className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-3.5 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Straighten / Angle
            </h3>
            <div className="flex items-center gap-2">
              <span className="font-mono-tabular text-xs font-medium text-slate-600 dark:text-slate-300">
                {state.freeAngle > 0 ? `+${state.freeAngle}°` : `${state.freeAngle}°`}
              </span>
              {state.freeAngle !== 0 && (
                <button
                  type="button"
                  onClick={() => updateState((p) => ({...p, freeAngle: 0}))}
                  className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Reset 0°
                </button>
              )}
            </div>
          </div>
          <input
            type="range"
            min={-45}
            max={45}
            step={0.5}
            value={state.freeAngle}
            aria-label="Straighten angle in degrees"
            onChange={(e) => updateState((p) => ({...p, freeAngle: Number(e.target.value)}))}
            className="h-1.5 w-full cursor-pointer accent-blue-600"
          />
          <div className="flex justify-between text-[10px] font-mono-tabular text-slate-400">
            <span>-45°</span>
            <span>0°</span>
            <span>+45°</span>
          </div>
        </div>

        <details className="border-t border-slate-200 pt-3 dark:border-slate-800">
          <summary className="cursor-pointer select-none text-xs font-semibold text-slate-800 dark:text-slate-200">
            Exact Crop Bounds
          </summary>
          <div className="mt-3 space-y-3">
            <SliderRow
              label="Left"
              value={Math.round(state.crop.x * 100)}
              min={0}
              max={Math.round((1 - state.crop.width) * 100)}
              unit="%"
              onChange={(v) => updateState((p) => ({...p, crop: {...p.crop, x: v / 100}}))}
            />
            <SliderRow
              label="Top"
              value={Math.round(state.crop.y * 100)}
              min={0}
              max={Math.round((1 - state.crop.height) * 100)}
              unit="%"
              onChange={(v) => updateState((p) => ({...p, crop: {...p.crop, y: v / 100}}))}
            />
            <SliderRow
              label="Width"
              value={Math.round(state.crop.width * 100)}
              min={10}
              max={100}
              unit="%"
              onChange={(v) => {
                const nw = v / 100;
                updateState((p) => {
                  const rot = p.rotate90 === 90 || p.rotate90 === 270;
                  return {
                    ...p,
                    crop: {...p.crop, width: nw, x: Math.min(p.crop.x, 1 - nw)},
                    targetWidth: rot ? p.targetWidth : Math.max(1, Math.round(nw * doc.width)),
                    targetHeight: rot ? Math.max(1, Math.round(nw * doc.width)) : p.targetHeight,
                  };
                });
              }}
            />
            <SliderRow
              label="Height"
              value={Math.round(state.crop.height * 100)}
              min={10}
              max={100}
              unit="%"
              onChange={(v) => {
                const nh = v / 100;
                updateState((p) => {
                  const rot = p.rotate90 === 90 || p.rotate90 === 270;
                  return {
                    ...p,
                    crop: {...p.crop, height: nh, y: Math.min(p.crop.y, 1 - nh)},
                    targetWidth: rot ? Math.max(1, Math.round(nh * doc.height)) : p.targetWidth,
                    targetHeight: rot ? p.targetHeight : Math.max(1, Math.round(nh * doc.height)),
                  };
                });
              }}
            />
          </div>
        </details>
      </div>
    );
  }

  if (tab === 'compress') {
    const targetPresets = [5, 10, 15, 20, 25, 30, 50, 75, 100, 150, 200, 250, 500, 750, 1000, 1024, 2048];
    const savedPct = compressionResult
      ? Math.round(((doc.originalSize - compressionResult.actualSize) / Math.max(1, doc.originalSize)) * 100)
      : 0;

    return (
      <div className="space-y-5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Compression Mode</h3>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {(
              [
                ['auto', 'Auto'],
                ['target-size', 'Target KB'],
                ['quality', 'Quality Slider'],
                ['balanced', 'Balanced'],
                ['lossy', 'Small Size'],
                ['lossless', 'Lossless'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setExportSettings((p) => ({...p, compressionMode: m}))}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                  exportSettings.compressionMode === m
                    ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
          Output Format
          <select
            value={exportSettings.format}
            onChange={(e) => setExportSettings((p) => ({...p, format: e.target.value as OutputFormat}))}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="image/jpeg">JPG (Best for Target KB photos)</option>
            <option value="image/webp">WebP (Smallest modern web format)</option>
            <option value="image/png">PNG (Lossless / Transparency)</option>
            {avifSupported && <option value="image/avif">AVIF (Next-gen compression)</option>}
          </select>
        </label>

        {exportSettings.compressionMode === 'target-size' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Target File Size ({targetSizeUnit})
              </span>
              <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-[11px] font-semibold dark:bg-slate-800">
                {(['KB', 'MB'] as const).map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    onClick={() => setTargetSizeUnit(unit)}
                    className={`rounded px-2 py-0.5 transition-colors ${
                      targetSizeUnit === unit
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {unit}
                  </button>
                ))}
              </div>
            </div>
            <NumericInput
              min={targetSizeUnit === 'MB' ? 0.05 : 5}
              max={targetSizeUnit === 'MB' ? 20 : 20000}
              step={targetSizeUnit === 'MB' ? 0.05 : 1}
              integer={targetSizeUnit === 'KB'}
              fallback={targetSizeUnit === 'MB' ? 0.1 : 100}
              placeholder={targetSizeUnit === 'MB' ? 'e.g. 0.5' : 'e.g. 100'}
              value={
                targetSizeUnit === 'MB'
                  ? Number((((exportSettings.targetSizeKB ?? 100)) / 1024).toFixed(2))
                  : exportSettings.targetSizeKB
              }
              onChange={(next) => {
                if (next === null) return;
                const kb = targetSizeUnit === 'MB' ? Math.round(next * 1024) : Math.round(next);
                setExportSettings((p) => ({...p, targetSizeKB: Math.max(5, Math.min(20000, kb))}));
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-tabular text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex flex-wrap gap-1.5">
              {targetPresets.map((kb) => (
                <button
                  key={kb}
                  type="button"
                  onClick={() => setExportSettings((p) => ({...p, targetSizeKB: kb}))}
                  className={`rounded-md border px-2 py-1 font-mono-tabular text-[11px] font-medium ${
                    exportSettings.targetSizeKB === kb
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {kb >= 1024 ? `${kb / 1024} MB` : `${kb} KB`}
                </button>
              ))}
            </div>
            <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
              Note: Exact file size cannot always be guaranteed, especially for lossless PNG or images with transparency. The compressor targets the closest achievable size under your limit.
            </p>
          </div>
        )}

        {exportSettings.compressionMode === 'quality' && (
          <SliderRow
            label="Output Quality"
            value={exportSettings.quality}
            min={5}
            max={100}
            unit="%"
            onChange={(v) => setExportSettings((p) => ({...p, quality: v}))}
          />
        )}

        <button
          type="button"
          disabled={isCompressing}
          onClick={onRunCompression}
          className="w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 dark:bg-blue-600"
        >
          {isCompressing ? 'Measuring actual file size...' : 'Measure Compression Result'}
        </button>

        {compressionResult && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950 space-y-2.5">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <p className="text-slate-500">Original</p>
                <p className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
                  {formatBytes(doc.originalSize)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Compressed</p>
                <p className="font-mono-tabular text-sm font-bold text-blue-700 dark:text-blue-400">
                  {formatBytes(compressionResult.actualSize)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2 text-xs">
              {compressionResult.targetAchieved ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              )}
              <span className="text-slate-700 dark:text-slate-300">
                {compressionResult.message}{' '}
                {savedPct > 0 && <strong className="font-mono-tabular">({savedPct}% smaller)</strong>}
              </span>
            </div>

            {!compressionResult.targetAchieved &&
              compressionResult.recommendedWidth &&
              compressionResult.recommendedHeight && (
                <button
                  type="button"
                  onClick={() =>
                    updateState((p) => ({
                      ...p,
                      targetWidth: compressionResult.recommendedWidth!,
                      targetHeight: compressionResult.recommendedHeight!,
                    }))
                  }
                  className="w-full rounded-md border border-amber-500 bg-amber-50 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-200"
                >
                  Scale to {compressionResult.recommendedWidth}×{compressionResult.recommendedHeight}px to fit target
                </button>
              )}
          </div>
        )}
      </div>
    );
  }

  if (tab === 'enhance') {
    return (
      <div className="space-y-4">
        <div>
          <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Upscale</h4>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {([1, 2, 4] as const).map((factor) => (
              <button
                key={factor}
                type="button"
                onClick={() => updateState((p) => ({...p, enhance: {...p.enhance, upscaleFactor: factor}}))}
                className={`rounded-md border py-2 font-mono-tabular text-xs font-semibold ${
                  state.enhance.upscaleFactor === factor
                    ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {factor === 1 ? '1× Native' : `${factor}× Upscale`}
              </button>
            ))}
          </div>
        </div>

        <SliderRow
          label="Noise Reduction"
          value={state.enhance.denoise}
          min={0}
          max={100}
          onChange={(v) => updateState((p) => ({...p, enhance: {...p.enhance, denoise: v}}))}
        />
        <SliderRow
          label="Deblur & Detail Sharpen"
          value={state.enhance.deblur}
          min={0}
          max={100}
          onChange={(v) => updateState((p) => ({...p, enhance: {...p.enhance, deblur: v}}))}
        />
        <SliderRow
          label="Low-Light Shadow Recovery"
          value={state.enhance.lowLightBoost}
          min={0}
          max={100}
          onChange={(v) => updateState((p) => ({...p, enhance: {...p.enhance, lowLightBoost: v}}))}
        />

        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={state.enhance.colorRestore}
            onChange={(e) =>
              updateState((p) => ({...p, enhance: {...p.enhance, colorRestore: e.target.checked}}))
            }
            className="rounded border-slate-300 accent-blue-600"
          />
          Auto White-Balance & Color Restoration
        </label>
      </div>
    );
  }

  if (tab === 'adjust') {
    const a = state.adjustments;
    const setAdj = (key: keyof typeof a, val: number) =>
      updateState((p) => ({...p, adjustments: {...p.adjustments, [key]: val}}));

    return (
      <div className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Color & Tone</h3>
          <button
            type="button"
            onClick={() => updateState((p) => ({...p, adjustments: {...DEFAULT_ADJUSTMENTS}}))}
            className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
          >
            Reset Tone
          </button>
        </div>
        <SliderRow label="Brightness" value={a.brightness} min={-100} max={100} onChange={(v) => setAdj('brightness', v)} />
        <SliderRow label="Contrast" value={a.contrast} min={-100} max={100} onChange={(v) => setAdj('contrast', v)} />
        <SliderRow label="Saturation" value={a.saturation} min={-100} max={100} onChange={(v) => setAdj('saturation', v)} />
        <SliderRow label="Exposure" value={a.exposure} min={-100} max={100} onChange={(v) => setAdj('exposure', v)} />
        <SliderRow label="Highlights" value={a.highlights} min={-100} max={100} onChange={(v) => setAdj('highlights', v)} />
        <SliderRow label="Shadows" value={a.shadows} min={-100} max={100} onChange={(v) => setAdj('shadows', v)} />
        <SliderRow label="Temperature" value={a.temperature} min={-100} max={100} onChange={(v) => setAdj('temperature', v)} />
        <SliderRow label="Tint" value={a.tint} min={-100} max={100} onChange={(v) => setAdj('tint', v)} />
        <SliderRow label="Gamma" value={a.gamma} min={0.5} max={2.0} step={0.05} onChange={(v) => setAdj('gamma', v)} />
        <SliderRow label="Sharpness" value={a.sharpness} min={0} max={100} onChange={(v) => setAdj('sharpness', v)} />
        <SliderRow label="Blur" value={a.blur} min={0} max={20} unit="px" onChange={(v) => setAdj('blur', v)} />
        <SliderRow label="Vignette" value={a.vignette} min={0} max={100} onChange={(v) => setAdj('vignette', v)} />
      </div>
    );
  }

  if (tab === 'filters') {
    const filters: Array<{id: FilterPreset; label: string}> = [
      {id: 'none', label: 'Original'},
      {id: 'bw', label: 'Black & White'},
      {id: 'grayscale', label: 'Grayscale'},
      {id: 'vintage', label: 'Vintage'},
      {id: 'sepia', label: 'Sepia'},
      {id: 'warm', label: 'Warm'},
      {id: 'cool', label: 'Cool'},
      {id: 'cinematic', label: 'Cinematic'},
      {id: 'portrait', label: 'Portrait'},
    ];
    return (
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Color Filters</h3>
        <div className="grid grid-cols-2 gap-2">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => updateState((p) => ({...p, filter: f.id}))}
              className={`rounded-lg border px-3 py-2.5 text-left text-xs font-medium ${
                state.filter === f.id
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-slate-200 text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (tab === 'creative') {
    const addText = () => {
      updateState((p) => ({
        ...p,
        creative: {
          ...p.creative,
          texts: [
            ...p.creative.texts,
            {
              id: crypto.randomUUID(),
              text: 'BGPic',
              x: 0.5,
              y: 0.5,
              fontSize: 6,
              color: '#ffffff',
              fontFamily: 'Plus Jakarta Sans, sans-serif',
              bold: true,
              italic: false,
              opacity: 1,
            },
          ],
        },
      }));
    };

    const addShape = (type: 'rect' | 'circle') => {
      updateState((p) => ({
        ...p,
        creative: {
          ...p.creative,
          shapes: [
            ...p.creative.shapes,
            {
              id: crypto.randomUUID(),
              type,
              x: 0.35,
              y: 0.35,
              width: 0.3,
              height: 0.3,
              color: '#3b82f6',
              strokeOnly: true,
              strokeWidth: 8,
              opacity: 0.9,
            },
          ],
        },
      }));
    };

    return (
      <div className="space-y-5">
        {/* Draw Brush */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Freehand Draw</h3>
            {state.creative.strokes.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  updateState((p) => ({...p, creative: {...p.creative, strokes: []}}))
                }
                className="text-xs font-medium text-red-600 hover:underline dark:text-red-400"
              >
                Clear Strokes
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBrushMode(brushMode === 'draw' ? 'none' : 'draw')}
              className={`flex-1 rounded-lg border py-2 text-xs font-semibold ${
                brushMode === 'draw'
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-200'
              }`}
            >
              {brushMode === 'draw' ? 'Drawing Active (Drag Canvas)' : 'Enable Draw Brush'}
            </button>
            <input
              type="color"
              aria-label="Brush color"
              title="Brush color"
              value={drawColor}
              onChange={(e) => setDrawColor(e.target.value)}
              className="h-9 w-10 cursor-pointer rounded border border-slate-300"
            />
          </div>
          {brushMode === 'draw' && (
            <SliderRow label="Brush Width" value={brushSize} min={4} max={60} onChange={setBrushSize} />
          )}
        </div>

        {/* Text Layers */}
        <div className="border-t border-slate-200 pt-4 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Text Overlays</h4>
            <button
              type="button"
              onClick={addText}
              className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white dark:bg-blue-600"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Text
            </button>
          </div>

          {state.creative.texts.map((layer) => (
            <div
              key={layer.id}
              className="space-y-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-700"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="Text overlay content"
                  value={layer.text}
                  onChange={(e) =>
                    updateState((p) => ({
                      ...p,
                      creative: {
                        ...p.creative,
                        texts: p.creative.texts.map((x) =>
                          x.id === layer.id ? {...x, text: e.target.value} : x
                        ),
                      },
                    }))
                  }
                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  type="color"
                  aria-label="Text overlay color"
                  title="Text overlay color"
                  value={layer.color}
                  onChange={(e) =>
                    updateState((p) => ({
                      ...p,
                      creative: {
                        ...p.creative,
                        texts: p.creative.texts.map((x) =>
                          x.id === layer.id ? {...x, color: e.target.value} : x
                        ),
                      },
                    }))
                  }
                  className="h-7 w-8 shrink-0 rounded"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateState((p) => ({
                      ...p,
                      creative: {
                        ...p.creative,
                        texts: p.creative.texts.filter((x) => x.id !== layer.id),
                      },
                    }))
                  }
                  aria-label="Remove text layer"
                  className="text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <SliderRow
                  label="Size"
                  value={layer.fontSize}
                  min={2}
                  max={20}
                  onChange={(v) =>
                    updateState((p) => ({
                      ...p,
                      creative: {
                        ...p.creative,
                        texts: p.creative.texts.map((x) => (x.id === layer.id ? {...x, fontSize: v} : x)),
                      },
                    }))
                  }
                />
                <SliderRow
                  label="X"
                  value={Math.round(layer.x * 100)}
                  min={5}
                  max={95}
                  onChange={(v) =>
                    updateState((p) => ({
                      ...p,
                      creative: {
                        ...p.creative,
                        texts: p.creative.texts.map((x) => (x.id === layer.id ? {...x, x: v / 100} : x)),
                      },
                    }))
                  }
                />
                <SliderRow
                  label="Y"
                  value={Math.round(layer.y * 100)}
                  min={5}
                  max={95}
                  onChange={(v) =>
                    updateState((p) => ({
                      ...p,
                      creative: {
                        ...p.creative,
                        texts: p.creative.texts.map((x) => (x.id === layer.id ? {...x, y: v / 100} : x)),
                      },
                    }))
                  }
                />
              </div>
            </div>
          ))}
        </div>

        {/* Shapes, Borders, Watermark */}
        <div className="border-t border-slate-200 pt-4 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Shapes</h4>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => addShape('rect')}
                className="rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700"
              >
                + Rect
              </button>
              <button
                type="button"
                onClick={() => addShape('circle')}
                className="rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700"
              >
                + Circle
              </button>
            </div>
          </div>

          {state.creative.shapes.map((shape, idx) => (
            <div
              key={shape.id}
              className="space-y-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-700"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium capitalize text-slate-700 dark:text-slate-200">
                  {shape.type} #{idx + 1}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateState((p) => ({
                        ...p,
                        creative: {
                          ...p.creative,
                          shapes: p.creative.shapes.map((s) =>
                            s.id === shape.id ? {...s, strokeOnly: !s.strokeOnly} : s
                          ),
                        },
                      }))
                    }
                    className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium dark:border-slate-700"
                  >
                    {shape.strokeOnly ? 'Outline' : 'Filled'}
                  </button>
                  <input
                    type="color"
                    value={shape.color}
                    onChange={(e) =>
                      updateState((p) => ({
                        ...p,
                        creative: {
                          ...p.creative,
                          shapes: p.creative.shapes.map((s) =>
                            s.id === shape.id ? {...s, color: e.target.value} : s
                          ),
                        },
                      }))
                    }
                    className="h-6 w-7 cursor-pointer rounded"
                    aria-label="Shape color"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateState((p) => ({
                        ...p,
                        creative: {
                          ...p.creative,
                          shapes: p.creative.shapes.filter((s) => s.id !== shape.id),
                        },
                      }))
                    }
                    aria-label="Remove shape"
                    className="text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <SliderRow
                  label="X"
                  value={Math.round(shape.x * 100)}
                  min={0}
                  max={90}
                  unit="%"
                  onChange={(v) =>
                    updateState((p) => ({
                      ...p,
                      creative: {
                        ...p.creative,
                        shapes: p.creative.shapes.map((s) =>
                          s.id === shape.id ? {...s, x: v / 100} : s
                        ),
                      },
                    }))
                  }
                />
                <SliderRow
                  label="Y"
                  value={Math.round(shape.y * 100)}
                  min={0}
                  max={90}
                  unit="%"
                  onChange={(v) =>
                    updateState((p) => ({
                      ...p,
                      creative: {
                        ...p.creative,
                        shapes: p.creative.shapes.map((s) =>
                          s.id === shape.id ? {...s, y: v / 100} : s
                        ),
                      },
                    }))
                  }
                />
                <SliderRow
                  label="W"
                  value={Math.round(shape.width * 100)}
                  min={5}
                  max={100}
                  unit="%"
                  onChange={(v) =>
                    updateState((p) => ({
                      ...p,
                      creative: {
                        ...p.creative,
                        shapes: p.creative.shapes.map((s) =>
                          s.id === shape.id ? {...s, width: v / 100} : s
                        ),
                      },
                    }))
                  }
                />
                <SliderRow
                  label="H"
                  value={Math.round(shape.height * 100)}
                  min={5}
                  max={100}
                  unit="%"
                  onChange={(v) =>
                    updateState((p) => ({
                      ...p,
                      creative: {
                        ...p.creative,
                        shapes: p.creative.shapes.map((s) =>
                          s.id === shape.id ? {...s, height: v / 100} : s
                        ),
                      },
                    }))
                  }
                />
              </div>
            </div>
          ))}

          <SliderRow
            label="Border Frame"
            value={state.creative.borderWidth}
            min={0}
            max={12}
            unit="%"
            onChange={(v) =>
              updateState((p) => ({...p, creative: {...p.creative, borderWidth: v}}))
            }
          />
          {state.creative.borderWidth > 0 && (
            <label className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Border Color</span>
              <input
                type="color"
                value={state.creative.borderColor}
                onChange={(e) =>
                  updateState((p) => ({...p, creative: {...p.creative, borderColor: e.target.value}}))
                }
                className="h-7 w-9 cursor-pointer rounded border border-slate-300"
              />
            </label>
          )}
          <SliderRow
            label="Rounded Corners"
            value={state.creative.borderRadius}
            min={0}
            max={50}
            unit="%"
            onChange={(v) =>
              updateState((p) => ({...p, creative: {...p.creative, borderRadius: v}}))
            }
          />
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Custom Watermark Text
            <input
              type="text"
              value={state.creative.watermarkText}
              placeholder="e.g. © Studio Name"
              onChange={(e) =>
                updateState((p) => ({...p, creative: {...p.creative, watermarkText: e.target.value}}))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          {state.creative.watermarkText.trim() && (
            <SliderRow
              label="Watermark Opacity"
              value={Math.round(state.creative.watermarkOpacity * 100)}
              min={10}
              max={100}
              unit="%"
              onChange={(v) =>
                updateState((p) => ({
                  ...p,
                  creative: {...p.creative, watermarkOpacity: v / 100},
                }))
              }
            />
          )}
        </div>
      </div>
    );
  }

  // Export tab
  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Universal Export</h3>

      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
        Filename
        <input
          type="text"
          value={exportSettings.filename}
          onChange={(e) => setExportSettings((p) => ({...p, filename: e.target.value}))}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
        />
      </label>

      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
        Format
        <select
          value={exportSettings.format}
          onChange={(e) => setExportSettings((p) => ({...p, format: e.target.value as OutputFormat}))}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="image/png">PNG (Lossless + Transparent)</option>
          <option value="image/jpeg">JPG (Smallest photo size)</option>
          <option value="image/webp">WebP (Modern transparent + small)</option>
          {avifSupported && <option value="image/avif">AVIF</option>}
          <option value="image/bmp">BMP (24-bit Bitmap)</option>
          <option value="image/x-icon">ICO (Multi-size Favicon)</option>
          <option value="application/pdf">PDF (Print-ready document)</option>
        </select>
      </label>

      {(exportSettings.format === 'image/jpeg' ||
        exportSettings.format === 'image/webp' ||
        exportSettings.format === 'image/avif' ||
        exportSettings.format === 'application/pdf') && (
        <SliderRow
          label="Quality"
          value={exportSettings.quality}
          min={5}
          max={100}
          unit="%"
          onChange={(v) => setExportSettings((p) => ({...p, quality: v, compressionMode: 'quality'}))}
        />
      )}

      {(exportSettings.format === 'image/jpeg' || exportSettings.format === 'image/bmp') && (
        <div className="space-y-2">
          {state.background.hasMask && state.background.mode === 'transparent' && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                {exportSettings.format === 'image/jpeg' ? 'JPG' : 'BMP'} does not support transparency. Transparent areas will be flattened using the fill color below. Choose PNG or WebP to keep transparency.
              </span>
            </div>
          )}
          <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300">
            <span>Fill Transparency With</span>
            <input
              type="color"
              value={exportSettings.backgroundColorForOpaque}
              onChange={(e) =>
                setExportSettings((p) => ({...p, backgroundColorForOpaque: e.target.value}))
              }
              className="h-7 w-10 cursor-pointer rounded border border-slate-300"
            />
          </label>
        </div>
      )}

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950 space-y-1">
        <div className="flex justify-between">
          <span className="text-slate-500">Original</span>
          <span className="font-mono-tabular text-slate-800 dark:text-slate-200">
            {doc.width}×{doc.height} · {formatBytes(doc.originalSize)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">Output</span>
          <span className="font-mono-tabular font-semibold text-blue-700 dark:text-blue-400">
            {state.targetWidth * state.enhance.upscaleFactor}×{state.targetHeight * state.enhance.upscaleFactor}
            {compressionResult ? ` · ${formatBytes(compressionResult.actualSize)}` : ''}
          </span>
        </div>
      </div>

      <div className="space-y-2 pt-1">
        <button
          type="button"
          disabled={isExporting}
          onClick={onDownload}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          {isExporting ? 'Encoding file...' : 'Download File'}
        </button>

        <button
          type="button"
          onClick={onCopyImage}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Copied to Clipboard' : 'Copy Image'}
        </button>
      </div>
    </div>
  );
};
