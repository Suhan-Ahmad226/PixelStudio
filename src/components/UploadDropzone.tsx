import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Camera, Loader2, Upload} from 'lucide-react';
import {SAMPLE_IMAGES} from '../data/presets';
import {useStudio} from '../context/StudioContext';
import {preloadBackgroundRemovalEngine} from '../engine/backgroundEngine';
import {EditorTab} from '../types/studio';

interface UploadDropzoneProps {
  targetRoute?: string;
  initialTab?: EditorTab;
  onMultiFiles?: (files: File[]) => void;
  compact?: boolean;
}

export const UploadDropzone: React.FC<UploadDropzoneProps> = ({
  targetRoute = '/tools/photo-editor',
  initialTab,
  onMultiFiles,
  compact = false,
}) => {
  const {t, language, setActiveImageFile, loadSampleImage, navigate, isDecoding} = useStudio();
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (
      initialTab === 'background' ||
      targetRoute === '/tools/background-remover' ||
      targetRoute === '/tools/background-changer' ||
      targetRoute === '/tools/passport-photo-maker'
    ) {
      preloadBackgroundRemovalEngine('fast');
    }
  }, [initialTab, targetRoute]);

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;
      if (files.length > 1) {
        if (onMultiFiles) {
          onMultiFiles(files);
          return;
        }
        (window as unknown as {__pixelStudioPendingBulk?: File[]}).__pixelStudioPendingBulk = files;
        navigate('/tools/bulk-image-editor');
        return;
      }
      await setActiveImageFile(files[0], targetRoute, initialTab);
    },
    [initialTab, navigate, onMultiFiles, setActiveImageFile, targetRoute]
  );

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) imageFiles.push(f);
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        handleFiles(imageFiles);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFiles]);

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            handleFiles(e.dataTransfer.files);
          }
        }}
        onClick={() => !isDecoding && fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (!isDecoding && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        aria-label={t.hero.dropHeading}
        className={`group relative cursor-pointer rounded-2xl border-2 border-dashed transition-colors ${
          compact ? 'p-6' : 'p-7 sm:p-9'
        } ${
          isDragging
            ? 'border-blue-600 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
            : 'border-slate-300 bg-slate-50/60 hover:border-blue-500 hover:bg-blue-50/20 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-blue-500'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.heic,.heif,.avif,.svg,.ico,.bmp,.tiff"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="flex flex-col items-center text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-blue-700 shadow-xs transition-transform group-hover:scale-105 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-400">
            {isDecoding ? (
              <Loader2 className="h-5 w-5 animate-spin text-blue-600 dark:text-blue-400" />
            ) : (
              <Upload className="h-5 w-5" />
            )}
          </div>
          <p className="mt-3.5 text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
            {isDecoding ? (language === 'bn' ? 'ছবি খোলা হচ্ছে...' : 'Opening image...') : t.hero.dropHeading}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.hero.dropSub}</p>

          <div
            className="mt-4 flex flex-wrap items-center justify-center gap-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={isDecoding}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Upload className="h-4 w-4" />
              {t.hero.uploadCta}
            </button>
            <button
              type="button"
              disabled={isDecoding}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Camera className="h-4 w-4" />
              {t.hero.cameraBtn}
            </button>
          </div>
        </div>
      </div>

      {!compact && (
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>{t.hero.trySample}:</span>
          {SAMPLE_IMAGES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={isDecoding}
              onClick={() => loadSampleImage(sample.url, sample.fileName, targetRoute, initialTab)}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-500 hover:text-blue-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500"
            >
              {language === 'bn' ? sample.labelBn : sample.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
