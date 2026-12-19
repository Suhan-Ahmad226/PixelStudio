import React, {useEffect, useRef, useState} from 'react';
import {Image as ImageIcon, Sparkles, Wand2} from 'lucide-react';

interface LazyImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'loading'> {
  wrapperClassName?: string;
}

function isInstantSrc(src?: string): boolean {
  return !!src && (src.startsWith('data:') || src.startsWith('blob:'));
}

export const LazyImage: React.FC<LazyImageProps> = ({
  src,
  alt,
  className = '',
  wrapperClassName = '',
  onLoad,
  onError,
  ...rest
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(() => isInstantSrc(src));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (isInstantSrc(src)) {
      setLoaded(true);
      return;
    }
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  return (
    <div className={`relative overflow-hidden ${wrapperClassName}`}>
      {!loaded && !failed && (
        <div
          aria-hidden="true"
          className="absolute inset-0 h-full w-full bg-slate-100 dark:bg-slate-800"
        />
      )}

      {failed ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-slate-100 p-3 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
          <ImageIcon className="h-5 w-5" />
          <span className="max-w-full truncate text-[11px] font-medium">{alt || 'Preview'}</span>
        </div>
      ) : (
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            setLoaded(true);
            onLoad?.(e);
          }}
          onError={(e) => {
            setFailed(true);
            onError?.(e);
          }}
          className={`${className} transition-opacity duration-150 ${loaded ? 'opacity-100' : 'opacity-0'}`}
          {...rest}
        />
      )}
    </div>
  );
};

export const RouteLoadingFallback: React.FC = () => (
  <div className="mx-auto flex min-h-[38vh] max-w-7xl items-center justify-center px-4 py-12" aria-busy="true">
    <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600 dark:border-slate-700 dark:border-t-blue-400" />
  </div>
);

export const MagicBgRemovalOverlay: React.FC<{
  progress: {stage: string; progress: number};
  compact?: boolean;
}> = ({progress, compact = false}) => {
  const pct = Math.min(100, Math.max(4, Math.round(progress.progress)));

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-lg bg-slate-950/30 backdrop-blur-[2px]"
    >
      {/* Subtle optical grid veil */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.45) 1px, transparent 0)',
          backgroundSize: '18px 18px',
        }}
      />

      {/* Sweeping AI scan beam */}
      <div
        aria-hidden="true"
        className="magic-scan-beam absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-transparent via-blue-400/25 to-sky-300/60"
      >
        <div className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-transparent via-white to-transparent shadow-[0_0_12px_rgba(56,189,248,0.9)]" />
      </div>

      {/* Gentle floating magic sparkles */}
      {!compact && (
        <>
          <Sparkles
            aria-hidden="true"
            className="magic-spark-float absolute left-[18%] top-[22%] h-4 w-4 text-sky-200/90"
          />
          <Sparkles
            aria-hidden="true"
            className="magic-spark-float absolute right-[20%] top-[34%] h-3.5 w-3.5 text-blue-200/90"
            style={{animationDelay: '0.55s'}}
          />
          <Sparkles
            aria-hidden="true"
            className="magic-spark-float absolute left-[28%] bottom-[28%] h-3.5 w-3.5 text-white/85"
            style={{animationDelay: '1.1s'}}
          />
        </>
      )}

      {/* Centered floating status card */}
      <div className="absolute inset-x-3 bottom-3 flex justify-center sm:inset-x-4 sm:bottom-4">
        <div
          className={`w-full rounded-xl border border-white/20 bg-slate-900/92 text-white shadow-xl backdrop-blur-md ${
            compact ? 'max-w-[260px] p-2.5' : 'max-w-xs p-3.5'
          }`}
        >
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-600/90 text-white">
                <Wand2 className="h-3.5 w-3.5 animate-pulse" />
              </span>
              <span className="truncate text-xs font-semibold">{progress.stage}</span>
            </div>
            <span className="font-mono-tabular shrink-0 text-xs font-semibold text-sky-300">
              {pct}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-label={progress.stage}
            className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-700/80"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 via-sky-400 to-blue-400 transition-[width] duration-300 ease-out"
              style={{width: `${pct}%`}}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
