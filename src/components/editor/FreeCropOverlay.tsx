import React, {useRef} from 'react';
import {CropRect} from '../../types/studio';

interface FreeCropOverlayProps {
  crop: CropRect;
  aspectRatio: number | null; // null = Free Crop
  imageWidth: number;
  imageHeight: number;
  onChange: (next: CropRect) => void;
}

type HandleKind = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export const FreeCropOverlay: React.FC<FreeCropOverlayProps> = ({
  crop,
  aspectRatio,
  imageWidth,
  imageHeight,
  onChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    kind: HandleKind;
    startX: number;
    startY: number;
    startCrop: CropRect;
    rectW: number;
    rectH: number;
  } | null>(null);

  const MIN_SIZE = 0.05;

  const startDrag = (kind: HandleKind, e: React.PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    e.preventDefault();
    const box = containerRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      kind,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: {...crop},
      rectW: Math.max(1, rect.width),
      rectH: Math.max(1, rect.height),
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d) return;

    const dx = (e.clientX - d.startX) / d.rectW;
    const dy = (e.clientY - d.startY) / d.rectH;
    const s = d.startCrop;

    if (d.kind === 'move') {
      const nx = Math.max(0, Math.min(1 - s.width, s.x + dx));
      const ny = Math.max(0, Math.min(1 - s.height, s.y + dy));
      onChange({...s, x: nx, y: ny});
      return;
    }

    let left = s.x;
    let top = s.y;
    let right = s.x + s.width;
    let bottom = s.y + s.height;

    if (d.kind.includes('w')) left = Math.max(0, Math.min(right - MIN_SIZE, s.x + dx));
    if (d.kind.includes('e')) right = Math.min(1, Math.max(left + MIN_SIZE, s.x + s.width + dx));
    if (d.kind.includes('n')) top = Math.max(0, Math.min(bottom - MIN_SIZE, s.y + dy));
    if (d.kind.includes('s')) bottom = Math.min(1, Math.max(top + MIN_SIZE, s.y + s.height + dy));

    let width = right - left;
    let height = bottom - top;

    if (aspectRatio) {
      const targetNormRatio = aspectRatio * (imageHeight / Math.max(1, imageWidth));
      if (d.kind === 'n' || d.kind === 's') {
        width = Math.min(1 - left, height * targetNormRatio);
        height = width / targetNormRatio;
      } else {
        height = width / targetNormRatio;
        const maxH = d.kind.includes('n') ? bottom : 1 - top;
        if (height > maxH) {
          height = maxH;
          width = height * targetNormRatio;
        }
      }
      if (d.kind.includes('w')) left = Math.max(0, right - width);
      if (d.kind.includes('n')) top = Math.max(0, bottom - height);
    }

    onChange({
      x: Math.max(0, Math.min(1 - MIN_SIZE, left)),
      y: Math.max(0, Math.min(1 - MIN_SIZE, top)),
      width: Math.max(MIN_SIZE, Math.min(1 - left, width)),
      height: Math.max(MIN_SIZE, Math.min(1 - top, height)),
    });
  };

  const applyNormalizedStep = (kind: HandleKind, dx: number, dy: number, s: CropRect) => {
    if (kind === 'move') {
      const nx = Math.max(0, Math.min(1 - s.width, s.x + dx));
      const ny = Math.max(0, Math.min(1 - s.height, s.y + dy));
      onChange({...s, x: nx, y: ny});
      return;
    }

    let left = s.x;
    let top = s.y;
    let right = s.x + s.width;
    let bottom = s.y + s.height;

    if (kind.includes('w')) left = Math.max(0, Math.min(right - MIN_SIZE, s.x + dx));
    if (kind.includes('e')) right = Math.min(1, Math.max(left + MIN_SIZE, s.x + s.width + dx));
    if (kind.includes('n')) top = Math.max(0, Math.min(bottom - MIN_SIZE, s.y + dy));
    if (kind.includes('s')) bottom = Math.min(1, Math.max(top + MIN_SIZE, s.y + s.height + dy));

    let width = right - left;
    let height = bottom - top;

    if (aspectRatio) {
      const targetNormRatio = aspectRatio * (imageHeight / Math.max(1, imageWidth));
      if (kind === 'n' || kind === 's') {
        width = Math.min(1 - left, height * targetNormRatio);
        height = width / targetNormRatio;
      } else {
        height = width / targetNormRatio;
        const maxH = kind.includes('n') ? bottom : 1 - top;
        if (height > maxH) {
          height = maxH;
          width = height * targetNormRatio;
        }
      }
      if (kind.includes('w')) left = Math.max(0, right - width);
      if (kind.includes('n')) top = Math.max(0, bottom - height);
    }

    onChange({
      x: Math.max(0, Math.min(1 - MIN_SIZE, left)),
      y: Math.max(0, Math.min(1 - MIN_SIZE, top)),
      width: Math.max(MIN_SIZE, Math.min(1 - left, width)),
      height: Math.max(MIN_SIZE, Math.min(1 - top, height)),
    });
  };

  const handleKeyDown = (kind: HandleKind, e: React.KeyboardEvent<HTMLElement>) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;
    e.preventDefault();
    e.stopPropagation();
    applyNormalizedStep(kind, dx, dy, crop);
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const cropPxW = Math.max(1, Math.round(crop.width * imageWidth));
  const cropPxH = Math.max(1, Math.round(crop.height * imageHeight));

  return (
    <div ref={containerRef} className="absolute inset-0 select-none touch-none">
      {/* Darkened outside scrim */}
      <div
        className="pointer-events-none absolute inset-0 bg-slate-950/55"
        style={{
          clipPath: `polygon(
            0% 0%, 100% 0%, 100% 100%, 0% 100%,
            0% ${crop.y * 100}%,
            ${crop.x * 100}% ${crop.y * 100}%,
            ${crop.x * 100}% ${(crop.y + crop.height) * 100}%,
            ${(crop.x + crop.width) * 100}% ${(crop.y + crop.height) * 100}%,
            ${(crop.x + crop.width) * 100}% ${crop.y * 100}%,
            0% ${crop.y * 100}%
          )`,
        }}
      />

      {/* Interactive Crop Frame */}
      <div
        role="region"
        tabIndex={0}
        aria-label={`Crop region (${cropPxW} by ${cropPxH} pixels). Use arrow keys to move.`}
        onKeyDown={(e) => handleKeyDown('move', e)}
        onPointerDown={(e) => startDrag('move', e)}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        style={{
          left: `${crop.x * 100}%`,
          top: `${crop.y * 100}%`,
          width: `${crop.width * 100}%`,
          height: `${crop.height * 100}%`,
        }}
        className="absolute cursor-move border-2 border-white shadow-[0_0_0_1px_rgba(15,23,42,0.5)] focus:outline-2 focus:outline-blue-400"
      >
        {/* Rule of thirds grid */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-y-0 left-1/3 border-l border-white/35" />
          <div className="absolute inset-y-0 left-2/3 border-l border-white/35" />
          <div className="absolute inset-x-0 top-1/3 border-t border-white/35" />
          <div className="absolute inset-x-0 top-2/3 border-t border-white/35" />
        </div>

        {/* Dimension readout */}
        <div className="pointer-events-none absolute left-2 top-2 rounded bg-slate-950/80 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-white">
          {cropPxW} × {cropPxH}
        </div>

        {/* Corner & Edge Handles */}
        {(
          [
            ['nw', '-left-2 -top-2 cursor-nwse-resize', 'Resize top-left crop corner'],
            ['n', 'left-1/2 -top-2 -translate-x-1/2 cursor-ns-resize', 'Resize top crop edge'],
            ['ne', '-right-2 -top-2 cursor-nesw-resize', 'Resize top-right crop corner'],
            ['e', '-right-2 top-1/2 -translate-y-1/2 cursor-ew-resize', 'Resize right crop edge'],
            ['se', '-right-2 -bottom-2 cursor-nwse-resize', 'Resize bottom-right crop corner'],
            ['s', 'left-1/2 -bottom-2 -translate-x-1/2 cursor-ns-resize', 'Resize bottom crop edge'],
            ['sw', '-left-2 -bottom-2 cursor-nesw-resize', 'Resize bottom-left crop corner'],
            ['w', '-left-2 top-1/2 -translate-y-1/2 cursor-ew-resize', 'Resize left crop edge'],
          ] as Array<[HandleKind, string, string]>
        ).map(([kind, posClass, label]) => (
          <div
            key={kind}
            role="slider"
            tabIndex={0}
            aria-label={label}
            aria-valuetext={`${cropPxW} by ${cropPxH} pixels`}
            aria-valuemin={5}
            aria-valuemax={100}
            aria-valuenow={Math.round(crop.width * 100)}
            onKeyDown={(e) => handleKeyDown(kind, e)}
            onPointerDown={(e) => startDrag(kind, e)}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className={`absolute h-4 w-4 rounded-sm border border-slate-900 bg-white shadow-sm focus:ring-2 focus:ring-blue-500 focus:outline-none ${posClass}`}
          />
        ))}
      </div>
    </div>
  );
};
