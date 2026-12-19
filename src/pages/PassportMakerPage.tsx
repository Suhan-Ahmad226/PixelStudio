import React, {useEffect, useRef, useState} from 'react';
import {AlertCircle, Download, Grid, Info, RefreshCw, Wand2} from 'lucide-react';
import {PASSPORT_PRESETS} from '../data/presets';
import {useStudio} from '../context/StudioContext';
import {
  BgQualityMode,
  VisionAnalysisResult,
  preloadBackgroundRemovalEngine,
  runLocalAiBackgroundRemoval,
} from '../engine/backgroundEngine';
import {encodeCanvasByFormat} from '../engine/encoders';
import {saveHistoryRecord} from '../engine/historyDb';
import {buildMaskedForegroundCanvas} from '../engine/imageRenderer';
import {MagicBgRemovalOverlay} from '../components/LoadingPrimitives';
import {NumericInput} from '../components/NumericInput';
import {UploadDropzone} from '../components/UploadDropzone';
import {AdUnit} from '../components/ads/AdUnit';

export const PassportMakerPage: React.FC = () => {
  const {activeImage, clearActiveImage, language, privacyMode} = useStudio();
  const [presetId, setPresetId] = useState(PASSPORT_PRESETS[0].id);
  const preset = PASSPORT_PRESETS.find((p) => p.id === presetId) || PASSPORT_PRESETS[0];

  const [customWidthPx, setCustomWidthPx] = useState(preset.widthPx);
  const [customHeightPx, setCustomHeightPx] = useState(preset.heightPx);
  const [bgColor, setBgColor] = useState(preset.backgroundColor);
  const [zoom, setZoom] = useState(1.1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [copies, setCopies] = useState<4 | 6 | 8 | 12>(6);
  const [showGuides, setShowGuides] = useState(true);

  const [bgQuality, setBgQuality] = useState<BgQualityMode>('fast');
  const [visionAnalysis, setVisionAnalysis] = useState<VisionAnalysisResult | null>(null);
  const [bgProgress, setBgProgress] = useState<{stage: string; progress: number} | null>(null);
  const [bgError, setBgError] = useState<string | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskedSourceRef = useRef<HTMLCanvasElement | null>(null);
  const [hasMask, setHasMask] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const singleCanvasRef = useRef<HTMLCanvasElement>(null);
  const sheetCanvasRef = useRef<HTMLCanvasElement>(null);
  const isMountedRef = useRef(true);
  const activeIdRef = useRef<string | null>(activeImage?.id ?? null);
  activeIdRef.current = activeImage?.id ?? null;

  useEffect(() => {
    setCustomWidthPx(preset.widthPx);
    setCustomHeightPx(preset.heightPx);
    setBgColor(preset.backgroundColor);
  }, [preset]);

  useEffect(() => {
    if (maskCanvasRef.current) {
      maskCanvasRef.current.width = 0;
      maskCanvasRef.current.height = 0;
      maskCanvasRef.current = null;
    }
    if (maskedSourceRef.current) {
      maskedSourceRef.current.width = 0;
      maskedSourceRef.current.height = 0;
      maskedSourceRef.current = null;
    }
    setVisionAnalysis(null);
    setHasMask(false);
  }, [activeImage]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (maskCanvasRef.current) {
        maskCanvasRef.current.width = 0;
        maskCanvasRef.current.height = 0;
        maskCanvasRef.current = null;
      }
      if (maskedSourceRef.current) {
        maskedSourceRef.current.width = 0;
        maskedSourceRef.current.height = 0;
        maskedSourceRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (activeImage && !hasMask) {
      preloadBackgroundRemovalEngine(bgQuality, true);
    }
  }, [activeImage, bgQuality, hasMask]);

  // Cache masked foreground with edge feather & halo decontamination once when mask is generated
  useEffect(() => {
    if (!activeImage || !hasMask || !maskCanvasRef.current) {
      if (maskedSourceRef.current) {
        maskedSourceRef.current.width = 0;
        maskedSourceRef.current.height = 0;
        maskedSourceRef.current = null;
      }
      return;
    }
    if (maskedSourceRef.current) {
      maskedSourceRef.current.width = 0;
      maskedSourceRef.current.height = 0;
    }
    maskedSourceRef.current = buildMaskedForegroundCanvas(
      activeImage,
      maskCanvasRef.current,
      1,
      1600,
      0,
      true
    );
  }, [activeImage, hasMask]);

  const drawA4Sheet = (
    targetSheet: HTMLCanvasElement,
    singlePhoto: HTMLCanvasElement,
    scaleFactor: number
  ) => {
    const fullW = 2480;
    const fullH = 3508;
    targetSheet.width = Math.round(fullW * scaleFactor);
    targetSheet.height = Math.round(fullH * scaleFactor);
    const sCtx = targetSheet.getContext('2d');
    if (!sCtx) return;

    sCtx.fillStyle = '#ffffff';
    sCtx.fillRect(0, 0, targetSheet.width, targetSheet.height);

    const margin = 120 * scaleFactor;
    const gap = 48 * scaleFactor;
    const itemW = singlePhoto.width * scaleFactor;
    const itemH = singlePhoto.height * scaleFactor;
    const cols = Math.max(1, Math.floor((targetSheet.width - margin * 2 + gap) / (itemW + gap)));
    let placed = 0;
    for (let r = 0; placed < copies; r++) {
      for (let c = 0; c < cols && placed < copies; c++) {
        const px = margin + c * (itemW + gap);
        const py = margin + r * (itemH + gap);
        if (py + itemH > targetSheet.height - margin) break;
        sCtx.drawImage(singlePhoto, px, py, itemW, itemH);
        sCtx.strokeStyle = '#cbd5e1';
        sCtx.lineWidth = Math.max(1, 2 * scaleFactor);
        sCtx.strokeRect(px, py, itemW, itemH);
        placed++;
      }
      if (margin + (r + 1) * (itemH + gap) > targetSheet.height - margin) break;
    }
  };

  // Draw single passport photo & lightweight 1/4-scale A4 sheet preview at 60fps
  useEffect(() => {
    if (!activeImage || !singleCanvasRef.current) return;
    let rafId = 0;
    rafId = requestAnimationFrame(() => {
      const canvas = singleCanvasRef.current;
      if (!canvas) return;
      canvas.width = customWidthPx;
      canvas.height = customHeightPx;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const source: CanvasImageSource =
        hasMask && maskedSourceRef.current ? maskedSourceRef.current : activeImage.imageElement;

      const srcAspect = activeImage.width / activeImage.height;
      const dstAspect = canvas.width / canvas.height;
      let drawW = canvas.width;
      let drawH = canvas.height;
      if (srcAspect > dstAspect) drawW = canvas.height * srcAspect;
      else drawH = canvas.width / srcAspect;

      drawW *= zoom;
      drawH *= zoom;

      const dx = (canvas.width - drawW) / 2 + (offsetX / 100) * canvas.width;
      const dy = (canvas.height - drawH) / 2 + (offsetY / 100) * canvas.height;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, dx, dy, drawW, drawH);

      if (sheetCanvasRef.current) {
        drawA4Sheet(sheetCanvasRef.current, canvas, 0.25);
      }
    });

    return () => cancelAnimationFrame(rafId);
  }, [activeImage, customWidthPx, customHeightPx, bgColor, zoom, offsetX, offsetY, copies, hasMask]);

  const handleRemoveBg = async () => {
    if (!activeImage) return;
    const runImageId = activeImage.id;
    setBgError(null);
    setBgProgress({
      stage: bgQuality === 'hd' ? 'Starting HD AI cutout...' : 'Starting fast AI cutout...',
      progress: 5,
    });
    try {
      const mask = await runLocalAiBackgroundRemoval(
        activeImage.imageElement,
        (p) => {
          if (isMountedRef.current && activeIdRef.current === runImageId) {
            setBgProgress(p);
          }
        },
        bgQuality,
        {
          focusMode: 'portrait',
          onVisionAnalysis: (res) => {
            if (isMountedRef.current && activeIdRef.current === runImageId) {
              setVisionAnalysis(res);
            }
          },
        }
      );
      if (!isMountedRef.current || activeIdRef.current !== runImageId) {
        mask.width = 0;
        mask.height = 0;
        return;
      }
      if (maskCanvasRef.current && maskCanvasRef.current !== mask) {
        maskCanvasRef.current.width = 0;
        maskCanvasRef.current.height = 0;
      }
      maskCanvasRef.current = mask;
      setHasMask(true);
    } catch (err) {
      if (isMountedRef.current && activeIdRef.current === runImageId) {
        setBgError(err instanceof Error ? err.message : 'Background removal failed.');
      }
    } finally {
      if (isMountedRef.current && activeIdRef.current === runImageId) {
        setBgProgress(null);
      }
    }
  };

  const downloadCanvas = async (isA4Sheet: boolean) => {
    if (!singleCanvasRef.current || !activeImage || isDownloading) return;
    setIsDownloading(true);
    setBgError(null);
    let fullSheet: HTMLCanvasElement | null = null;
    try {
      let targetCanvas: HTMLCanvasElement = singleCanvasRef.current;
      let suffix = 'single';

      if (isA4Sheet) {
        fullSheet = document.createElement('canvas');
        drawA4Sheet(fullSheet, singleCanvasRef.current, 1);
        targetCanvas = fullSheet;
        suffix = `a4-${copies}x`;
      }

      const outW = targetCanvas.width;
      const outH = targetCanvas.height;
      const blob = await encodeCanvasByFormat(targetCanvas, 'image/jpeg', 95, 300);

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${preset.id}-${suffix}.jpg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);

      await saveHistoryRecord(
        {
          tool: 'passport-photo-maker',
          originalName: activeImage.fileName,
          originalSize: activeImage.originalSize,
          outputSize: blob.size,
          width: outW,
          height: outH,
          format: 'image/jpeg',
          previewCanvas: singleCanvasRef.current,
          outputBlob: blob,
        },
        privacyMode
      );
    } catch (err) {
      setBgError(err instanceof Error ? err.message : 'Could not export passport photo. Please try again.');
    } finally {
      if (fullSheet) {
        fullSheet.width = 0;
        fullSheet.height = 0;
      }
      setIsDownloading(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {language === 'bn' ? 'পাসপোর্ট, ভিসা ও আইডি ফটো মেকার' : 'Passport, Visa & ID Photo Maker'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            {language === 'bn'
              ? 'দেশভিত্তিক যাচাইকৃত মাপ (300 DPI), হেড গাইড এবং প্রিন্টেবল A4 শিট তৈরি করুন।'
              : 'Verified country specifications at 300 DPI with head alignment guides and A4 print sheets.'}
          </p>
        </div>

        {activeImage && (
          <button
            type="button"
            onClick={clearActiveImage}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {language === 'bn' ? 'ছবি পরিবর্তন করুন' : 'Replace Photo'}
          </button>
        )}
      </div>

      {!activeImage ? (
        <div className="mt-8">
          <UploadDropzone targetRoute="/tools/passport-photo-maker" />
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          {/* Controls */}
          <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Country / Document Preset
              <select
                value={presetId}
                onChange={(e) => setPresetId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                {PASSPORT_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {language === 'bn' ? `${p.countryBn} — ${p.documentTypeBn}` : `${p.country} — ${p.documentType}`}
                  </option>
                ))}
              </select>
            </label>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1 dark:border-slate-800 dark:bg-slate-950">
              <p className="font-semibold text-slate-900 dark:text-white">
                {preset.widthMm} × {preset.heightMm} mm · {preset.widthPx} × {preset.heightPx} px @ {preset.dpi} DPI
              </p>
              <p className="text-slate-600 dark:text-slate-400">{preset.specificationNote}</p>
              <p className="font-mono-tabular text-[11px] text-slate-500">
                Verified {preset.verifiedDate} · {preset.sourceRef}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Width (px)
                <NumericInput
                  min={100}
                  max={3000}
                  integer
                  fallback={preset.widthPx}
                  value={customWidthPx}
                  onChange={(next) => {
                    if (next !== null) setCustomWidthPx(next);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono-tabular text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </label>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Height (px)
                <NumericInput
                  min={100}
                  max={3000}
                  integer
                  fallback={preset.heightPx}
                  value={customHeightPx}
                  onChange={(next) => {
                    if (next !== null) setCustomHeightPx(next);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono-tabular text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </label>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  disabled={!!bgProgress}
                  onClick={() => setBgQuality('fast')}
                  className={`rounded-md py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                    bgQuality === 'fast'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Fast
                </button>
                <button
                  type="button"
                  disabled={!!bgProgress}
                  onClick={() => setBgQuality('hd')}
                  className={`rounded-md py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                    bgQuality === 'hd'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  HD Precision
                </button>
              </div>
              <button
                type="button"
                disabled={!!bgProgress}
                onClick={handleRemoveBg}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600"
              >
                <Wand2 className="h-4 w-4" />
                {bgProgress
                  ? `Processing (${Math.min(100, Math.max(0, Math.round(bgProgress.progress)))}%)...`
                  : 'Auto-Replace Background (AI)'}
              </button>
              {visionAnalysis && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-800/50">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {visionAnalysis.summaryLabel}
                  </span>
                  <span className="ml-1.5 text-slate-500 dark:text-slate-400">
                    · Portrait & face shield
                  </span>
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
              {bgError && <p className="mt-1.5 text-xs text-red-600">{bgError}</p>}
            </div>

            <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Background Color</span>
              <div className="flex items-center gap-1.5">
                {['#ffffff', '#f1f5f9', '#dbeafe', '#bfdbfe'].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setBgColor(hex)}
                    className="h-6 w-6 rounded border border-slate-300"
                    style={{backgroundColor: hex}}
                    aria-label={`Background ${hex}`}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom background color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="h-6 w-8 cursor-pointer rounded"
                />
              </div>
            </div>

            <div className="space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Scale ({Math.round(zoom * 100)}%)
                <input
                  type="range"
                  min={0.6}
                  max={2.4}
                  step={0.02}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="mt-1 w-full accent-blue-600"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Horizontal Offset ({offsetX}%)
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={offsetX}
                  onChange={(e) => setOffsetX(Number(e.target.value))}
                  className="mt-1 w-full accent-blue-600"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Vertical Offset ({offsetY}%)
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={offsetY}
                  onChange={(e) => setOffsetY(Number(e.target.value))}
                  className="mt-1 w-full accent-blue-600"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={showGuides}
                  onChange={(e) => setShowGuides(e.target.checked)}
                  className="accent-blue-600"
                />
                Show Head & Eye Alignment Guide
              </label>
            </div>

            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                A4 Sheet Copies
                <select
                  value={copies}
                  onChange={(e) => setCopies(Number(e.target.value) as 4 | 6 | 8 | 12)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value={4}>4 Copies on A4</option>
                  <option value={6}>6 Copies on A4</option>
                  <option value={8}>8 Copies on A4</option>
                  <option value={12}>12 Copies on A4</option>
                </select>
              </label>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Official acceptance depends on the issuing government authority. Always confirm latest rules before submission.
              </span>
            </div>
          </div>

          {/* Previews */}
          <div className="space-y-6 lg:col-span-8">
            <div className="grid gap-6 md:grid-cols-2">
              {/* Single Output */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Single Digital Photo</h2>
                  <span className="font-mono-tabular text-xs text-slate-500">
                    {customWidthPx}×{customHeightPx} px
                  </span>
                </div>

                <div className="relative mt-4 flex justify-center rounded-lg bg-slate-100 p-4 dark:bg-slate-950">
                  <div className="relative inline-block overflow-hidden rounded border border-slate-300 shadow-xs">
                    <canvas ref={singleCanvasRef} className="block max-h-72 w-auto" />
                    {bgProgress && <MagicBgRemovalOverlay progress={bgProgress} compact />}
                    {showGuides && !bgProgress && (
                      <div className="pointer-events-none absolute inset-0">
                        <div className="absolute inset-x-0 top-[10%] border-t border-dashed border-blue-600/80" />
                        <div className="absolute inset-x-0 top-[76%] border-t border-dashed border-blue-600/80" />
                        <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-blue-600/60" />
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isDownloading}
                  onClick={() => downloadCanvas(false)}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600"
                >
                  <Download className="h-4 w-4" />
                  {isDownloading ? 'Exporting 300 DPI JPG...' : 'Download Single Photo (300 DPI JPG)'}
                </button>
              </div>

              {/* A4 Printable Sheet */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Printable A4 Sheet</h2>
                  <span className="font-mono-tabular text-xs text-slate-500">
                    {copies} copies · 2480×3508 px
                  </span>
                </div>

                <div className="mt-4 flex justify-center rounded-lg bg-slate-100 p-4 dark:bg-slate-950">
                  <canvas
                    ref={sheetCanvasRef}
                    className="block max-h-72 w-auto rounded border border-slate-300 bg-white shadow-xs"
                  />
                </div>

                <button
                  type="button"
                  disabled={isDownloading}
                  onClick={() => downloadCanvas(true)}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 dark:bg-slate-800"
                >
                  <Grid className="h-4 w-4" />
                  {isDownloading ? 'Building A4 Print Sheet...' : 'Download A4 Print Sheet (300 DPI JPG)'}
                </button>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
              <span>
                Tip: Center the top of the head near the upper dashed line and the chin near the lower dashed line for biometric compliance.
              </span>
            </div>

            <AdUnit slotKey="tool" minHeight={100} />
          </div>
        </div>
      )}
    </div>
  );
};
