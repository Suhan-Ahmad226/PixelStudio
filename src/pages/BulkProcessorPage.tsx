import React, {useEffect, useRef, useState} from 'react';
import JSZip from 'jszip';
import {Download, Pause, Play, RotateCw, Trash2, Upload, X} from 'lucide-react';
import {compressByMode, formatBytes} from '../engine/compressionEngine';
import {decodeImageFile, releaseDecodedImage} from '../engine/imageDecoder';
import {encodeCanvasByFormat, getExtensionForFormat} from '../engine/encoders';
import {MAX_FILE_BYTES, sanitizeFilename, stripExtension} from '../engine/fileValidation';
import {OutputFormat} from '../types/studio';
import {NumericInput} from '../components/NumericInput';
import {AdUnit} from '../components/ads/AdUnit';

const MAX_BULK_FILES = 50;
const MAX_BULK_INPUT_BYTES = 100 * 1024 * 1024;
const MAX_BULK_OUTPUT_BYTES = 100 * 1024 * 1024;

interface BulkItem {
  id: string;
  file: File;
  status: 'queued' | 'processing' | 'done' | 'error' | 'cancelled';
  outputBlob?: Blob;
  outputName?: string;
  outputWidth?: number;
  outputHeight?: number;
  error?: string;
}

export const BulkProcessorPage: React.FC = () => {
  const [items, setItems] = useState<BulkItem[]>([]);
  const [maxWidth, setMaxWidth] = useState<number>(1920);
  const [enableResize, setEnableResize] = useState(true);
  const [format, setFormat] = useState<OutputFormat>('image/webp');
  const [quality, setQuality] = useState(82);
  const [targetKB, setTargetKB] = useState<number | ''>('');
  const [renamePrefix, setRenamePrefix] = useState('');
  const [watermark, setWatermark] = useState('');

  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [queueMessage, setQueueMessage] = useState<string | null>(null);
  const pausedRef = useRef(false);
  const cancelledRef = useRef(false);
  const isMountedRef = useRef(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    isMountedRef.current = true;
    const win = window as unknown as {__pixelStudioPendingBulk?: File[]};
    if (win.__pixelStudioPendingBulk?.length) {
      addFiles(win.__pixelStudioPendingBulk);
      delete win.__pixelStudioPendingBulk;
    }
    return () => {
      isMountedRef.current = false;
      cancelledRef.current = true;
    };
  }, []);

  const addFiles = (files: FileList | File[]) => {
    if (isRunning) {
      setQueueMessage('Wait until the current batch stops before adding more images.');
      return;
    }

    const incoming = Array.from(files);
    const remainingSlots = Math.max(0, MAX_BULK_FILES - items.length);
    let remainingBytes = Math.max(0, MAX_BULK_INPUT_BYTES - items.reduce((sum, item) => sum + item.file.size, 0));
    const accepted: File[] = [];
    let rejectedCount = 0;

    for (const file of incoming) {
      if (accepted.length >= remainingSlots || file.size > MAX_FILE_BYTES || file.size > remainingBytes) {
        rejectedCount++;
        continue;
      }
      accepted.push(file);
      remainingBytes -= file.size;
    }

    if (accepted.length) {
      const newItems: BulkItem[] = accepted.map((file) => ({
        id: crypto.randomUUID(),
        file,
        status: 'queued',
      }));
      setItems((prev) => [...prev, ...newItems]);
    }

    setQueueMessage(
      rejectedCount
        ? `${accepted.length} image(s) added. ${rejectedCount} file(s) skipped because the queue is limited to ${MAX_BULK_FILES} images and ${Math.round(MAX_BULK_INPUT_BYTES / (1024 * 1024))} MB total input.`
        : accepted.length
          ? `${accepted.length} image(s) added to the queue.`
          : 'The queue is full. Remove some images before adding more.'
    );
  };

  const runQueue = async () => {
    setIsRunning(true);
    setIsPaused(false);
    pausedRef.current = false;
    cancelledRef.current = false;

    const snapshot = [...items];
    let accumulatedOutputBytes = items.reduce((sum, item) => sum + (item.outputBlob?.size || 0), 0);
    for (const item of snapshot) {
      if (cancelledRef.current) break;
      while (pausedRef.current && !cancelledRef.current) {
        await new Promise((r) => setTimeout(r, 200));
      }
      if (cancelledRef.current) break;
      if (item.status === 'done') continue;

      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? {...x, status: 'processing', error: undefined} : x))
      );

      try {
        const decoded = await decodeImageFile(item.file);
        try {
          let outW = decoded.width;
          let outH = decoded.height;
          if (enableResize && maxWidth > 0 && outW > maxWidth) {
            const ratio = maxWidth / outW;
            outW = maxWidth;
            outH = Math.max(1, Math.round(outH * ratio));
          }

          const canvas = document.createElement('canvas');
          canvas.width = outW;
          canvas.height = outH;
          try {
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Canvas unavailable');

            if (format === 'image/jpeg' || format === 'image/bmp') {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, outW, outH);
            }
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(decoded.imageElement, 0, 0, outW, outH);

            if (watermark.trim()) {
              const size = Math.max(14, Math.round(Math.min(outW, outH) * 0.04));
              ctx.save();
              ctx.globalAlpha = 0.45;
              ctx.font = `600 ${size}px sans-serif`;
              ctx.fillStyle = '#ffffff';
              ctx.shadowColor = 'rgba(0,0,0,0.4)';
              ctx.shadowBlur = 4;
              ctx.textAlign = 'right';
              ctx.textBaseline = 'bottom';
              ctx.fillText(watermark.trim(), outW - size * 0.6, outH - size * 0.5);
              ctx.restore();
            }

            let blob: Blob;
            if (typeof targetKB === 'number' && targetKB > 0) {
              const comp = await compressByMode(
                canvas,
                format,
                'target-size',
                quality,
                Math.max(10, targetKB)
              );
              blob = comp.blob;
            } else {
              blob = await encodeCanvasByFormat(canvas, format, quality);
            }
            if (accumulatedOutputBytes + blob.size > MAX_BULK_OUTPUT_BYTES) {
              throw new Error('The batch reached its 100 MB output memory limit. Download the completed files and clear the queue before processing more images.');
            }
            accumulatedOutputBytes += blob.size;

            const ext = getExtensionForFormat(format);
            const base = sanitizeFilename(`${renamePrefix}${stripExtension(item.file.name)}`);

            if (!isMountedRef.current) return;
            setItems((prev) =>
              prev.map((x) =>
                x.id === item.id
                  ? {
                      ...x,
                      status: 'done',
                      outputBlob: blob,
                      outputName: `${base}.${ext}`,
                      outputWidth: outW,
                      outputHeight: outH,
                    }
                  : x
              )
            );
          } finally {
            canvas.width = 0;
            canvas.height = 0;
          }
        } finally {
          releaseDecodedImage(decoded);
        }
      } catch (err) {
        if (!isMountedRef.current) return;
        setItems((prev) =>
          prev.map((x) =>
            x.id === item.id
              ? {...x, status: 'error', error: err instanceof Error ? err.message : 'Failed'}
              : x
          )
        );
      }
      await new Promise((r) => requestAnimationFrame(() => r(undefined)));
    }

    if (isMountedRef.current) {
      setIsRunning(false);
    }
  };

  const downloadZip = async () => {
    const completed = items.filter((i) => i.status === 'done' && i.outputBlob);
    if (completed.length === 0 || isZipping) return;
    setIsZipping(true);
    setQueueMessage(null);
    try {
      const zip = new JSZip();
      const usedNames = new Set<string>();
      completed.forEach((item, idx) => {
        if (item.outputBlob) {
          const rawName = item.outputName || `image-${idx + 1}.jpg`;
          let uniqueName = rawName;
          if (usedNames.has(uniqueName)) {
            const dot = rawName.lastIndexOf('.');
            const stem = dot > 0 ? rawName.slice(0, dot) : rawName;
            const ext = dot > 0 ? rawName.slice(dot) : '';
            let counter = 2;
            while (usedNames.has(`${stem}-${counter}${ext}`)) counter++;
            uniqueName = `${stem}-${counter}${ext}`;
          }
          usedNames.add(uniqueName);
          zip.file(uniqueName, item.outputBlob);
        }
      });
      const zipBlob = await zip.generateAsync({type: 'blob'});
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bgpic-batch-${completed.length}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      setQueueMessage(err instanceof Error ? err.message : 'Failed to create ZIP archive.');
    } finally {
      setIsZipping(false);
    }
  };

  const completedCount = items.filter((i) => i.status === 'done').length;
  const errorCount = items.filter((i) => i.status === 'error').length;
  const processedCount = completedCount + errorCount;
  const totalInputBytes = items.reduce((acc, i) => acc + i.file.size, 0);
  const totalOutputBytes = items.reduce((acc, i) => acc + (i.outputBlob?.size || 0), 0);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Bulk Image Studio
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Sequential queue-based batch resizing, compression, format conversion, renaming, and ZIP export (up to 50 files per batch).
          </p>
        </div>

        <button
          type="button"
          disabled={isRunning || items.length >= MAX_BULK_FILES}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600"
        >
          <Upload className="h-4 w-4" />
          Add Images
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          disabled={isRunning || items.length >= MAX_BULK_FILES}
          accept="image/*,.heic,.heif,.avif,.svg,.ico,.bmp,.tiff"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) addFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {queueMessage && (
        <div role="status" aria-live="polite" className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
          {queueMessage}
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Batch Settings */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Batch Settings</h2>

          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Output Format
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as OutputFormat)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="image/webp">WebP</option>
              <option value="image/jpeg">JPG</option>
              <option value="image/png">PNG</option>
            </select>
          </label>

          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Quality ({quality}%)
            <input
              type="range"
              min={10}
              max={100}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="mt-1 w-full accent-blue-600"
            />
          </label>

          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Optional Target Size (KB per image)
            <NumericInput
              min={10}
              max={20000}
              integer
              allowEmpty
              placeholder="Leave blank for quality mode"
              value={targetKB}
              onChange={(next) => setTargetKB(next === null ? '' : next)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={enableResize}
                onChange={(e) => setEnableResize(e.target.checked)}
                className="accent-blue-600"
              />
              Limit Max Width (px)
            </label>
            {enableResize && (
              <NumericInput
                min={64}
                max={8000}
                integer
                fallback={1920}
                aria-label="Limit max width in pixels"
                value={maxWidth}
                onChange={(next) => {
                  if (next !== null) setMaxWidth(next);
                }}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            )}
          </div>

          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Filename Prefix
            <input
              type="text"
              placeholder="e.g. web-"
              value={renamePrefix}
              onChange={(e) => setRenamePrefix(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Watermark Text (Optional)
            <input
              type="text"
              placeholder="e.g. © Brand"
              value={watermark}
              onChange={(e) => setWatermark(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <div className="flex flex-wrap gap-2 pt-2">
            {!isRunning ? (
              <button
                type="button"
                disabled={items.length === 0}
                onClick={runQueue}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-700 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600"
              >
                <Play className="h-4 w-4" />
                Start Batch ({items.length})
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    pausedRef.current = !pausedRef.current;
                    setIsPaused(pausedRef.current);
                  }}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 py-2 text-xs font-semibold dark:border-slate-700"
                >
                  {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  {isPaused ? 'Resume' : 'Pause'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    cancelledRef.current = true;
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-700"
                >
                  <X className="h-3.5 w-3.5" />
                  Stop after current
                </button>
              </>
            )}
          </div>

          {completedCount > 0 && (
            <button
              type="button"
              disabled={isZipping}
              onClick={downloadZip}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {isZipping ? 'Creating ZIP archive...' : `Download All as ZIP (${completedCount})`}
            </button>
          )}
        </div>

        {/* Queue Table */}
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 text-xs dark:border-slate-800">
            <span className="font-semibold text-slate-900 dark:text-white">
              Processing Queue ({processedCount}/{items.length} processed · {completedCount} done · {errorCount} failed)
            </span>
            <div className="flex items-center gap-3">
              {completedCount > 0 && (
                <span className="font-mono-tabular text-slate-600 dark:text-slate-400">
                  {formatBytes(totalInputBytes)} → {formatBytes(totalOutputBytes)}
                </span>
              )}
              {items.length > 0 && !isRunning && (
                <button
                  type="button"
                  onClick={() => setItems([])}
                  className="font-medium text-red-600 hover:underline dark:text-red-400"
                >
                  Clear All
                </button>
              )}
            </div>
          </div>

          {(isRunning || completedCount > 0) && items.length > 0 && (
            <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-400">
                <span>{isRunning ? (isPaused ? 'Paused' : 'Processing queue...') : 'Batch finished'}</span>
                <span className="font-mono-tabular">
                  {Math.round((processedCount / Math.max(1, items.length)) * 100)}%
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-blue-600 transition-[width] duration-200"
                  style={{width: `${Math.round((processedCount / Math.max(1, items.length)) * 100)}%`}}
                />
              </div>
            </div>
          )}

          {items.length === 0 ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
              }}
              className="flex flex-col items-center justify-center p-12 text-center"
            >
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Drop multiple images here or click Add Images
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Files are processed one-by-one in memory to keep mobile and low-RAM devices safe.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {items.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs transition-colors ${
                    item.status === 'processing'
                      ? 'bg-blue-50/70 border-l-2 border-l-blue-600 dark:bg-blue-950/30'
                      : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-900 dark:text-white">{item.file.name}</p>
                    <p className="mt-0.5 font-mono-tabular text-slate-500">
                      {formatBytes(item.file.size)}
                      {item.outputBlob && ` → ${formatBytes(item.outputBlob.size)} (${item.outputWidth}×${item.outputHeight})`}
                    </p>
                    {item.error && <p className="mt-0.5 text-red-600">{item.error}</p>}
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 font-medium capitalize ${
                        item.status === 'done'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : item.status === 'error'
                            ? 'text-red-600'
                            : item.status === 'processing'
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-500'
                      }`}
                    >
                      {item.status === 'processing' && <RotateCw className="h-3 w-3 animate-spin" />}
                      {item.status}
                    </span>

                    {item.status === 'error' && (
                      <button
                        type="button"
                        onClick={() =>
                          setItems((prev) => prev.map((x) => (x.id === item.id ? {...x, status: 'queued'} : x)))
                        }
                        title="Retry"
                        className="rounded p-1 text-slate-500 hover:text-blue-600"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {item.status === 'done' && item.outputBlob && (
                      <button
                        type="button"
                        onClick={() => {
                          const url = URL.createObjectURL(item.outputBlob!);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = item.outputName || 'output.jpg';
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
                          setTimeout(() => URL.revokeObjectURL(url), 3000);
                        }}
                        className="rounded border border-slate-300 px-2 py-1 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                      >
                        Download
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                      aria-label="Remove item"
                      className="rounded p-1 text-slate-400 hover:text-red-600 disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <AdUnit slotKey="tool" minHeight={100} className="mt-8" />
    </div>
  );
};
