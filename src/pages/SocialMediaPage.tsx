import React, {useEffect, useRef, useState} from 'react';
import {Download, RefreshCw, Sliders} from 'lucide-react';
import {SOCIAL_PRESETS} from '../data/presets';
import {useStudio} from '../context/StudioContext';
import {encodeCanvasByFormat} from '../engine/encoders';
import {saveHistoryRecord} from '../engine/historyDb';
import {UploadDropzone} from '../components/UploadDropzone';
import {NumericInput} from '../components/NumericInput';
import {AdUnit} from '../components/ads/AdUnit';
import {SocialPreset} from '../types/studio';

export const SocialMediaPage: React.FC = () => {
  const {activeImage, clearActiveImage, navigate, privacyMode} = useStudio();
  const [selected, setSelected] = useState<SocialPreset>(SOCIAL_PRESETS[0]);
  const [width, setWidth] = useState(selected.width);
  const [height, setHeight] = useState(selected.height);
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const [bgColor, setBgColor] = useState('#0f172a');
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setWidth(selected.width);
    setHeight(selected.height);
  }, [selected]);

  useEffect(() => {
    if (!activeImage || !canvasRef.current) return;
    const rafId = requestAnimationFrame(() => {
      const c = canvasRef.current;
      if (!c) return;
      c.width = width;
      c.height = height;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, width, height);

      const srcAspect = activeImage.width / activeImage.height;
      const dstAspect = width / height;
      let dw = width;
      let dh = height;

      if (fitMode === 'cover') {
        if (srcAspect > dstAspect) dw = height * srcAspect;
        else dh = width / srcAspect;
      } else {
        if (srcAspect > dstAspect) dh = width / srcAspect;
        else dw = height * srcAspect;
      }

      dw *= zoom;
      dh *= zoom;
      const dx = (width - dw) / 2 + (offsetX / 100) * width;
      const dy = (height - dh) / 2 + (offsetY / 100) * height;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(activeImage.imageElement, dx, dy, dw, dh);
    });
    return () => cancelAnimationFrame(rafId);
  }, [activeImage, width, height, fitMode, bgColor, zoom, offsetX, offsetY]);

  const handleDownload = async () => {
    if (!canvasRef.current || !activeImage || isExporting) return;
    setIsExporting(true);
    setExportError(null);
    let url: string | null = null;
    try {
      const blob = await encodeCanvasByFormat(canvasRef.current, 'image/jpeg', 92);
      url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selected.platform.toLowerCase()}-${selected.id}-${width}x${height}.jpg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => { if (url) URL.revokeObjectURL(url); }, 4000);
      await saveHistoryRecord(
        {
          tool: 'social-media-maker',
          originalName: activeImage.fileName,
          originalSize: activeImage.originalSize,
          outputSize: blob.size,
          width,
          height,
          format: 'image/jpeg',
          previewCanvas: canvasRef.current,
          outputBlob: blob,
        },
        privacyMode
      );
    } catch (err) {
      if (url) URL.revokeObjectURL(url);
      console.error('Social image export failed:', err);
      setExportError(err instanceof Error ? err.message : 'Could not export the image. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Social Media Image Studio
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Editable dimensions for Instagram, Facebook, YouTube, TikTok, LinkedIn, X, Pinterest, and WhatsApp.
          </p>
        </div>
        {activeImage && (
          <button
            type="button"
            onClick={clearActiveImage}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Replace Photo
          </button>
        )}
      </div>

      {exportError && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
        >
          {exportError}
        </div>
      )}

      {!activeImage ? (
        <div className="mt-8">
          <UploadDropzone targetRoute="/tools/social-media-image-maker" />
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="grid max-h-[340px] grid-cols-2 gap-2 overflow-y-auto pr-1">
              {SOCIAL_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelected(p)}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    selected.id === p.id
                      ? 'border-blue-600 bg-blue-50 dark:border-blue-500 dark:bg-blue-950/50'
                      : 'border-slate-200 bg-white hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {p.platform} · {p.label}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[11px] text-slate-500">
                    {p.width}×{p.height} ({p.aspectLabel})
                  </p>
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Width (px)
                  <NumericInput
                    value={width}
                    min={100}
                    max={5000}
                    integer
                    fallback={selected.width}
                    onChange={(next) => {
                      if (next !== null) setWidth(next);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono-tabular text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Height (px)
                  <NumericInput
                    value={height}
                    min={100}
                    max={5000}
                    integer
                    fallback={selected.height}
                    onChange={(next) => {
                      if (next !== null) setHeight(next);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono-tabular text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFitMode('cover')}
                  className={`flex-1 rounded-md border py-1.5 text-xs font-medium ${
                    fitMode === 'cover'
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Fill / Crop
                </button>
                <button
                  type="button"
                  onClick={() => setFitMode('contain')}
                  className={`flex-1 rounded-md border py-1.5 text-xs font-medium ${
                    fitMode === 'contain'
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Fit Inside
                </button>
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="h-8 w-10 cursor-pointer rounded border border-slate-300"
                  title="Background Padding Color"
                  aria-label="Background padding color"
                />
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Zoom ({Math.round(zoom * 100)}%)
                  </span>
                  {(zoom !== 1 || offsetX !== 0 || offsetY !== 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setZoom(1);
                        setOffsetX(0);
                        setOffsetY(0);
                      }}
                      className="font-medium text-blue-700 hover:underline dark:text-blue-400"
                    >
                      Reset Framing
                    </button>
                  )}
                </div>
                <input
                  type="range"
                  aria-label="Zoom level"
                  min={0.5}
                  max={2.5}
                  step={0.02}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs text-slate-600 dark:text-slate-400">
                    Pan X ({offsetX}%)
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      value={offsetX}
                      onChange={(e) => setOffsetX(Number(e.target.value))}
                      className="mt-1 w-full accent-blue-600"
                    />
                  </label>
                  <label className="block text-xs text-slate-600 dark:text-slate-400">
                    Pan Y ({offsetY}%)
                    <input
                      type="range"
                      min={-50}
                      max={50}
                      value={offsetY}
                      onChange={(e) => setOffsetY(Number(e.target.value))}
                      className="mt-1 w-full accent-blue-600"
                    />
                  </label>
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={handleDownload}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-700 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600"
                >
                  <Download className="h-4 w-4" />
                  {isExporting ? 'Exporting...' : `Download (${width}×${height})`}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/tools/photo-editor', 'resize')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium dark:border-slate-700"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  Full Editor
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-slate-100 p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
            <canvas
              ref={canvasRef}
              className="block h-auto w-auto max-h-[520px] max-w-full rounded border border-slate-300 shadow-sm dark:border-slate-700"
            />
          </div>
        </div>
      )}

      <AdUnit slotKey="tool" minHeight={100} className="mt-8" />
    </div>
  );
};
