import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  Check,
  Crop,
  Download,
  Eraser,
  Eye,
  Gauge,
  Loader2,
  Maximize2,
  Palette,
  PenTool,
  Redo2,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  SplitSquareHorizontal,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import {
  BgQualityMode,
  BgRemovalAbortedError,
  BgRemovalMetadata,
  ModelId,
  RoutingMode,
  SubjectFocusMode,
  VisionAnalysisResult,
  cancelActiveBackgroundRemoval,
  paintMaskBrush,
  preloadBackgroundRemovalEngine,
  runLocalAiBackgroundRemoval,
} from '../engine/backgroundEngine';
import {isRemoteGpuAvailable, runRemoteGpuSegmentation} from '../engine/remoteGpuClient';
import {analyzeImageSubjects} from '../engine/visionDetectionEngine';
import {compressByMode, formatBytes} from '../engine/compressionEngine';
import {encodeCanvasByFormat, getExtensionForFormat} from '../engine/encoders';
import {sanitizeFilename, stripExtension} from '../engine/fileValidation';
import {saveHistoryRecord} from '../engine/historyDb';
import {buildMaskedForegroundCanvas, createInitialEditState, renderEditedCanvas} from '../engine/imageRenderer';
import {BackgroundMode, CompressionResult, CropRect, EditState, EditorTab, ExportSettings} from '../types/studio';
import {MagicBgRemovalOverlay} from './LoadingPrimitives';
import {UploadDropzone} from './UploadDropzone';
import {AdUnit} from './ads/AdUnit';
import {EditorToolPanels} from './editor/EditorToolPanels';
import {FreeCropOverlay} from './editor/FreeCropOverlay';

function mapPointSourceToVisual(
  u: number,
  v: number,
  rotate90: 0 | 90 | 180 | 270,
  flipH: boolean,
  flipV: boolean
): {x: number; y: number} {
  const fx = flipH ? -1 : 1;
  const fy = flipV ? -1 : 1;
  const sx = fx * (u - 0.5);
  const sy = fy * (v - 0.5);
  let vx = sx;
  let vy = sy;
  if (rotate90 === 90) {
    vx = -sy;
    vy = sx;
  } else if (rotate90 === 180) {
    vx = -sx;
    vy = -sy;
  } else if (rotate90 === 270) {
    vx = sy;
    vy = -sx;
  }
  return {x: vx + 0.5, y: vy + 0.5};
}

function mapPointVisualToSource(
  vx: number,
  vy: number,
  rotate90: 0 | 90 | 180 | 270,
  flipH: boolean,
  flipV: boolean
): {x: number; y: number} {
  const fx = flipH ? -1 : 1;
  const fy = flipV ? -1 : 1;
  const qx = vx - 0.5;
  const qy = vy - 0.5;
  let px = fx * qx;
  let py = fy * qy;
  if (rotate90 === 90) {
    px = fx * qy;
    py = -fy * qx;
  } else if (rotate90 === 180) {
    px = -fx * qx;
    py = -fy * qy;
  } else if (rotate90 === 270) {
    px = -fx * qy;
    py = fy * qx;
  }
  return {x: px + 0.5, y: py + 0.5};
}

function sourceToVisualCrop(
  crop: CropRect,
  rotate90: 0 | 90 | 180 | 270,
  flipH: boolean,
  flipV: boolean
): CropRect {
  const p1 = mapPointSourceToVisual(crop.x, crop.y, rotate90, flipH, flipV);
  const p2 = mapPointSourceToVisual(crop.x + crop.width, crop.y + crop.height, rotate90, flipH, flipV);
  const x = Math.max(0, Math.min(1, Math.min(p1.x, p2.x)));
  const y = Math.max(0, Math.min(1, Math.min(p1.y, p2.y)));
  const width = Math.max(0.05, Math.min(1 - x, Math.abs(p2.x - p1.x)));
  const height = Math.max(0.05, Math.min(1 - y, Math.abs(p2.y - p1.y)));
  return {x, y, width, height};
}

function visualToSourceCrop(
  vcrop: CropRect,
  rotate90: 0 | 90 | 180 | 270,
  flipH: boolean,
  flipV: boolean
): CropRect {
  const p1 = mapPointVisualToSource(vcrop.x, vcrop.y, rotate90, flipH, flipV);
  const p2 = mapPointVisualToSource(vcrop.x + vcrop.width, vcrop.y + vcrop.height, rotate90, flipH, flipV);
  const x = Math.max(0, Math.min(1, Math.min(p1.x, p2.x)));
  const y = Math.max(0, Math.min(1, Math.min(p1.y, p2.y)));
  const width = Math.max(0.05, Math.min(1 - x, Math.abs(p2.x - p1.x)));
  const height = Math.max(0.05, Math.min(1 - y, Math.abs(p2.y - p1.y)));
  return {x, y, width, height};
}

export const UniversalEditor: React.FC<{titleOverride?: string}> = ({titleOverride}) => {
  const {
    t,
    activeImage,
    navigate,
    initialEditorTab,
    privacyMode,
    clearActiveImage,
    route,
  } = useStudio();

  const [activeTab, setActiveTab] = useState<EditorTab>(initialEditorTab);
  const [editState, setEditState] = useState<EditState>(() =>
    createInitialEditState(activeImage?.width || 800, activeImage?.height || 600)
  );
  const [undoStack, setUndoStack] = useState<EditState[]>([]);
  const [redoStack, setRedoStack] = useState<EditState[]>([]);

  const [exportSettings, setExportSettings] = useState<ExportSettings>(() => ({
    format: activeImage?.mimeType === 'image/png' ? 'image/png' : 'image/jpeg',
    quality: 88,
    compressionMode: initialEditorTab === 'compress' ? 'target-size' : 'quality',
    targetSizeKB: 100,
    keepMetadata: false,
    filename: activeImage ? `${stripExtension(activeImage.fileName)}-edited` : 'bgpic-edited',
    backgroundColorForOpaque: '#ffffff',
  }));

  const [zoom, setZoom] = useState(1);
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [compareSplit, setCompareSplit] = useState(false);
  const [splitPos, setSplitPos] = useState(50);
  const [compressionResult, setCompressionResult] = useState<CompressionResult | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportStage, setExportStage] = useState<string>('Rendering & saving file...');
  const [copied, setCopied] = useState(false);

  // Interactive Free Crop state
  const [cropAspect, setCropAspect] = useState<number | null>(null);
  const [isAdjustingCrop, setIsAdjustingCrop] = useState(true);

  const [bgQuality, setBgQuality] = useState<BgQualityMode>('fast');
  const [routingMode, setRoutingMode] = useState<RoutingMode>('auto');
  const [manualModelId, setManualModelId] = useState<ModelId>('ormbg-quantized');
  const [bgMetadata, setBgMetadata] = useState<BgRemovalMetadata | null>(null);
  const [showRemoteGpuModal, setShowRemoteGpuModal] = useState(false);
  const remoteGpuAvailable = isRemoteGpuAvailable();
  const [subjectFocus, setSubjectFocus] = useState<SubjectFocusMode>('auto');
  const [visionAnalysis, setVisionAnalysis] = useState<VisionAnalysisResult | null>(null);
  const [showDetectionBoxes, setShowDetectionBoxes] = useState(false);
  const [bgProgress, setBgProgress] = useState<{
    stage: string;
    progress: number;
    modelLabel?: string;
    backendLabel?: string;
  } | null>(null);
  const [bgError, setBgError] = useState<string | null>(null);
  const [maskVersion, setMaskVersion] = useState(0);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskedPreviewCacheRef = useRef<HTMLCanvasElement | null>(null);
  const customBgImageRef = useRef<HTMLImageElement | null>(null);
  const customBgBlobUrlsRef = useRef<string[]>([]);
  const autoBgTriggeredForIdRef = useRef<string | null>(null);
  const isRunningBgRef = useRef(false);
  const bgAbortRef = useRef<AbortController | null>(null);
  const activeImageIdRef = useRef(activeImage?.id ?? null);
  activeImageIdRef.current = activeImage?.id ?? null;

  const [brushMode, setBrushMode] = useState<'none' | 'mask-erase' | 'mask-restore' | 'draw'>('none');
  const [brushSize, setBrushSize] = useState(24);
  const [brushHardness, setBrushHardness] = useState(55);
  const [brushOpacity, setBrushOpacity] = useState(100);
  const [drawColor, setDrawColor] = useState('#2563eb');
  const isDrawingRef = useRef(false);
  const activeStrokeIdRef = useRef<string | null>(null);
  const lastMaskPosRef = useRef<{x: number; y: number} | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const rafRenderRef = useRef<number | null>(null);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (maskCanvasRef.current) {
        maskCanvasRef.current.width = 0;
        maskCanvasRef.current.height = 0;
        maskCanvasRef.current = null;
      }
      if (maskedPreviewCacheRef.current) {
        maskedPreviewCacheRef.current.width = 0;
        maskedPreviewCacheRef.current.height = 0;
        maskedPreviewCacheRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setActiveTab(initialEditorTab);
    if (initialEditorTab === 'crop') setIsAdjustingCrop(true);
    if (initialEditorTab === 'compress') {
      setExportSettings((prev) => ({...prev, compressionMode: 'target-size'}));
    }
  }, [initialEditorTab]);

  // Pre-warm AI models & run quick face/object scan when user opens the Background tab on manual tools
  useEffect(() => {
    if (!activeImage || activeTab !== 'background') return;
    const isAutoBgRoute =
      route === '/tools/background-remover' || route === '/tools/background-changer';
    if (isAutoBgRoute && !editState.background.hasMask) {
      return;
    }
    if (!editState.background.hasMask) {
      preloadBackgroundRemovalEngine(bgQuality, subjectFocus === 'portrait');
    }
    if (!visionAnalysis && !isRunningBgRef.current) {
      const scanId = activeImage.id;
      void analyzeImageSubjects(activeImage.imageElement)
        .then((res) => {
          if (isMountedRef.current && activeImageIdRef.current === scanId) {
            setVisionAnalysis(res);
          }
        })
        .catch(() => {});
    }
  }, [activeImage, activeTab, bgQuality, editState.background.hasMask, route, subjectFocus, visionAnalysis]);

  // Reset editor state whenever activeImage changes
  useEffect(() => {
    if (!activeImage) return;
    setEditState(createInitialEditState(activeImage.width, activeImage.height));
    setUndoStack([]);
    setRedoStack([]);
    if (maskCanvasRef.current) {
      maskCanvasRef.current.width = 0;
      maskCanvasRef.current.height = 0;
      maskCanvasRef.current = null;
    }
    if (maskedPreviewCacheRef.current) {
      maskedPreviewCacheRef.current.width = 0;
      maskedPreviewCacheRef.current.height = 0;
      maskedPreviewCacheRef.current = null;
    }
    customBgImageRef.current = null;
    customBgBlobUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    customBgBlobUrlsRef.current = [];
    isRunningBgRef.current = false;
    bgAbortRef.current?.abort();
    bgAbortRef.current = null;
    setBgMetadata(null);
    setCompareSplit(false);
    setVisionAnalysis(null);
    setShowDetectionBoxes(false);
    setCompressionResult(null);
    setBgError(null);
    setBrushMode('none');
    setCropAspect(null);
    setIsAdjustingCrop(true);
    setExportSettings((prev) => ({
      ...prev,
      format:
        activeImage.mimeType === 'image/png' || activeImage.mimeType === 'image/svg+xml'
          ? 'image/png'
          : activeImage.mimeType === 'image/webp'
            ? 'image/webp'
            : 'image/jpeg',
      filename: `${stripExtension(activeImage.fileName)}-edited`,
    }));
  }, [activeImage]);

  const updateState = useCallback((updater: (prev: EditState) => EditState, recordHistory = true) => {
    setEditState((prev) => {
      const next = updater(prev);
      if (recordHistory) {
        setUndoStack((u) => [...u.slice(-24), prev]);
        setRedoStack([]);
      }
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setEditState((curr) => {
        setRedoStack((r) => [...r, curr]);
        return previous;
      });
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setEditState((curr) => {
        setUndoStack((u) => [...u, curr]);
        return next;
      });
      return r.slice(0, -1);
    });
  }, []);

  const handleReset = useCallback(() => {
    if (!activeImage) return;
    setUndoStack((u) => [...u.slice(-24), editState]);
    setEditState(createInitialEditState(activeImage.width, activeImage.height));
    setCompressionResult(null);
    setCropAspect(null);
    setIsAdjustingCrop(true);
  }, [activeImage, editState]);

  // Keyboard shortcuts Ctrl+Z / Ctrl+Y
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRedo, handleUndo]);

  // Rebuild cached masked preview foreground when mask or edge refinement controls change
  useEffect(() => {
    if (!activeImage || !editState.background.hasMask || !maskCanvasRef.current) {
      if (maskedPreviewCacheRef.current) {
        maskedPreviewCacheRef.current.width = 0;
        maskedPreviewCacheRef.current.height = 0;
        maskedPreviewCacheRef.current = null;
      }
      return;
    }
    if (maskedPreviewCacheRef.current) {
      maskedPreviewCacheRef.current.width = 0;
      maskedPreviewCacheRef.current.height = 0;
    }
    maskedPreviewCacheRef.current = buildMaskedForegroundCanvas(
      activeImage,
      maskCanvasRef.current,
      editState.background.edgeFeather,
      960,
      editState.background.edgeChoke,
      editState.background.decontaminate
    );
  }, [
    activeImage,
    editState.background.hasMask,
    editState.background.edgeFeather,
    editState.background.edgeChoke,
    editState.background.decontaminate,
    maskVersion,
  ]);

  // Revoke custom background blob URLs on unmount
  useEffect(() => {
    return () => {
      customBgBlobUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      customBgBlobUrlsRef.current = [];
    };
  }, []);

  // Keep customBgImageRef synchronized if customBgUrl changes via Undo/Redo
  useEffect(() => {
    const url = editState.background.customBgUrl;
    if (!url) {
      customBgImageRef.current = null;
      return;
    }
    if (customBgImageRef.current && customBgImageRef.current.src === url) return;
    let cancelled = false;
    const img = new Image();
    if (!url.startsWith('blob:')) img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      customBgImageRef.current = img;
      setMaskVersion((v) => v + 1);
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [editState.background.customBgUrl]);

  // Render live preview canvas coalesced via requestAnimationFrame for super-fast responsiveness
  useEffect(() => {
    if (!activeImage || !previewCanvasRef.current) return;
    let cancelled = false;

    if (rafRenderRef.current) cancelAnimationFrame(rafRenderRef.current);

    rafRenderRef.current = requestAnimationFrame(async () => {
      try {
        const targetEl = previewCanvasRef.current;
        if (!targetEl || cancelled) return;

        if (compareOriginal) {
          const scale = Math.min(1, 960 / Math.max(activeImage.width, activeImage.height));
          targetEl.width = Math.max(1, Math.round(activeImage.width * scale));
          targetEl.height = Math.max(1, Math.round(activeImage.height * scale));
          const ctx = targetEl.getContext('2d');
          ctx?.drawImage(activeImage.imageElement, 0, 0, targetEl.width, targetEl.height);
          return;
        }

        const showCropHandles = activeTab === 'crop' && isAdjustingCrop;

        const rendered = await renderEditedCanvas(activeImage, editState, {
          maxPreviewDimension: 960,
          maskCanvas: maskCanvasRef.current,
          maskedSourceCanvas: maskedPreviewCacheRef.current,
          customBgImage: customBgImageRef.current,
          applyUpscale: false,
          ignoreCrop: showCropHandles,
        });

        if (cancelled || !previewCanvasRef.current) {
          rendered.width = 0;
          rendered.height = 0;
          return;
        }
        targetEl.width = rendered.width;
        targetEl.height = rendered.height;
        const ctx = targetEl.getContext('2d');
        ctx?.drawImage(rendered, 0, 0);
        rendered.width = 0;
        rendered.height = 0;
      } catch {
        // Ignore transient canvas allocation errors during rapid slider scrubs
      }
    });

    return () => {
      cancelled = true;
      if (rafRenderRef.current) cancelAnimationFrame(rafRenderRef.current);
    };
  }, [activeImage, editState, compareOriginal, maskVersion, activeTab, isAdjustingCrop]);

  const handleRunCompression = useCallback(async () => {
    if (!activeImage) return;
    setIsCompressing(true);
    setBgError(null);
    let fullCanvas: HTMLCanvasElement | null = null;
    try {
      fullCanvas = await renderEditedCanvas(activeImage, editState, {
        maskCanvas: maskCanvasRef.current,
        customBgImage: customBgImageRef.current,
        applyUpscale: editState.enhance.upscaleFactor > 1,
        opaqueBackgroundColor:
          exportSettings.format === 'image/jpeg' ? exportSettings.backgroundColorForOpaque : undefined,
      });
      const safeTargetKb = Math.max(5, exportSettings.targetSizeKB || 100);
      const res = await compressByMode(
        fullCanvas,
        exportSettings.format,
        exportSettings.compressionMode,
        exportSettings.quality,
        safeTargetKb,
        editState.dpi
      );
      setCompressionResult(res);
    } catch (err) {
      setBgError(err instanceof Error ? err.message : 'Image compression failed. Please try again.');
    } finally {
      if (fullCanvas) {
        fullCanvas.width = 0;
        fullCanvas.height = 0;
      }
      setIsCompressing(false);
    }
  }, [activeImage, editState, exportSettings]);

  const handleCancelBgRemoval = useCallback(() => {
    bgAbortRef.current?.abort();
    bgAbortRef.current = null;
    cancelActiveBackgroundRemoval();
    isRunningBgRef.current = false;
    setBgProgress(null);
  }, []);

  const handleRunBgRemoval = useCallback(
    async (desiredBgPatch?: Partial<EditState['background']>, qualityOverride?: BgQualityMode) => {
      if (!activeImage || isRunningBgRef.current) return;
      const requestImageId = activeImage.id;
      const controller = new AbortController();
      bgAbortRef.current = controller;
      isRunningBgRef.current = true;
      setBgError(null);
      const selectedQuality = qualityOverride ?? bgQuality;
      const activeRouting: RoutingMode = qualityOverride
        ? qualityOverride === 'hd'
          ? 'quality'
          : 'fast'
        : routingMode;
      setBgProgress({
        stage: activeRouting === 'quality' ? 'Starting Quality AI cutout...' : 'Starting AI cutout...',
        progress: 5,
      });
      try {
        const mask = await runLocalAiBackgroundRemoval(
          activeImage.imageElement,
          (p) => {
            if (isMountedRef.current && activeImageIdRef.current === requestImageId) {
              setBgProgress(p);
            }
          },
          selectedQuality,
          {
            focusMode: subjectFocus,
            routingMode: activeRouting,
            manualModelId,
            signal: controller.signal,
            onVisionAnalysis: (res) => {
              if (isMountedRef.current && activeImageIdRef.current === requestImageId) {
                setVisionAnalysis(res);
              }
            },
            onMetadata: (meta) => {
              if (isMountedRef.current && activeImageIdRef.current === requestImageId) {
                setBgMetadata(meta);
              }
            },
          }
        );
        if (!isMountedRef.current || activeImageIdRef.current !== requestImageId) {
          mask.width = 0;
          mask.height = 0;
          return;
        }
        if (maskCanvasRef.current && maskCanvasRef.current !== mask) {
          maskCanvasRef.current.width = 0;
          maskCanvasRef.current.height = 0;
        }
        maskCanvasRef.current = mask;
        setMaskVersion((v) => v + 1);
        updateState((p) => ({
          ...p,
          background: {
            ...p.background,
            hasMask: true,
            mode:
              desiredBgPatch?.mode ??
              (p.background.mode === 'original' ? 'transparent' : p.background.mode),
            ...desiredBgPatch,
          },
        }));
        setExportSettings((p) => ({
          ...p,
          format: p.format === 'image/jpeg' ? 'image/png' : p.format,
        }));
      } catch (err) {
        if (err instanceof BgRemovalAbortedError || controller.signal.aborted) {
          return;
        }
        if (isMountedRef.current) {
          setBgError(
            err instanceof Error
              ? err.message
              : 'Background removal failed. Initial model download requires an active internet connection.'
          );
        }
      } finally {
        if (bgAbortRef.current === controller) bgAbortRef.current = null;
        if (activeImageIdRef.current === requestImageId) {
          isRunningBgRef.current = false;
          if (isMountedRef.current) setBgProgress(null);
        }
      }
    },
    [activeImage, bgQuality, manualModelId, routingMode, subjectFocus, updateState]
  );

  const handleConfirmRemoteGpu = useCallback(async () => {
    setShowRemoteGpuModal(false);
    if (!activeImage || isRunningBgRef.current) return;
    const requestImageId = activeImage.id;
    const controller = new AbortController();
    bgAbortRef.current = controller;
    isRunningBgRef.current = true;
    setBgError(null);
    setBgProgress({stage: 'Uploading temporarily to optional remote GPU...', progress: 20});
    try {
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = activeImage.width;
      tempCanvas.height = activeImage.height;
      const tctx = tempCanvas.getContext('2d');
      if (!tctx) throw new Error('Canvas unavailable.');
      tctx.drawImage(activeImage.imageElement, 0, 0);
      const inputBlob = await new Promise<Blob>((resolve, reject) => {
        tempCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Could not encode image for remote GPU.'))),
          'image/png'
        );
      });
      tempCanvas.width = 0;
      tempCanvas.height = 0;

      const res = await runRemoteGpuSegmentation(inputBlob, {
        model: manualModelId === 'birefnet-lite-512' ? 'birefnet' : 'modnet',
        consentConfirmed: true,
        signal: controller.signal,
      });

      setBgProgress({stage: 'Applying returned alpha mask...', progress: 90});
      const bmp = await createImageBitmap(res.alphaBlob);
      const mask = document.createElement('canvas');
      mask.width = bmp.width;
      mask.height = bmp.height;
      const mctx = mask.getContext('2d');
      if (!mctx) throw new Error('Mask canvas unavailable.');
      mctx.drawImage(bmp, 0, 0);
      bmp.close();

      const mData = mctx.getImageData(0, 0, mask.width, mask.height).data;
      const alphaFloat = new Float32Array(mask.width * mask.height);
      for (let i = 0; i < alphaFloat.length; i++) {
        alphaFloat[i] = mData[i * 4 + 3] / 255;
      }
      const {evaluateAlphaMask} = await import('../engine/matteRefinement');
      const remoteMetrics = evaluateAlphaMask(alphaFloat, mask.width, mask.height);
      if (remoteMetrics.isEmptyMask || remoteMetrics.isFullMask) {
        mask.width = 0;
        mask.height = 0;
        throw new Error('Remote GPU returned an empty or unseparated mask.');
      }

      if (!isMountedRef.current || activeImageIdRef.current !== requestImageId) {
        mask.width = 0;
        mask.height = 0;
        return;
      }
      if (maskCanvasRef.current && maskCanvasRef.current !== mask) {
        maskCanvasRef.current.width = 0;
        maskCanvasRef.current.height = 0;
      }
      maskCanvasRef.current = mask;
      setMaskVersion((v) => v + 1);
      updateState((p) => ({
        ...p,
        background: {
          ...p.background,
          hasMask: true,
          mode: p.background.mode === 'original' ? 'transparent' : p.background.mode,
        },
      }));
      setBgMetadata({
        modelUsed: manualModelId,
        modelDisplayName: `${res.engineUsed} (Remote GPU)`,
        license: 'Verified',
        backendUsed: 'remote-gpu',
        elapsedMs: res.executionMs,
        metrics: remoteMetrics,
        disclosureNote: 'Processed on optional remote GPU after explicit consent. Image was not stored.',
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      if (isMountedRef.current) {
        setBgError(err instanceof Error ? err.message : 'Remote GPU processing failed.');
      }
    } finally {
      if (bgAbortRef.current === controller) bgAbortRef.current = null;
      if (activeImageIdRef.current === requestImageId) {
        isRunningBgRef.current = false;
        if (isMountedRef.current) setBgProgress(null);
      }
    }
  }, [activeImage, manualModelId, updateState]);

  // Instant zero-click auto background removal when user opens /tools/background-remover
  useEffect(() => {
    if (
      activeImage &&
      (route === '/tools/background-remover' || route === '/tools/background-changer') &&
      !editState.background.hasMask &&
      !isRunningBgRef.current &&
      autoBgTriggeredForIdRef.current !== activeImage.id
    ) {
      autoBgTriggeredForIdRef.current = activeImage.id;
      handleRunBgRemoval();
    }
  }, [activeImage, route, editState.background.hasMask, handleRunBgRemoval]);

  const handleQuickApplyBackground = useCallback(
    async (bgMode: BackgroundMode, patch?: Partial<EditState['background']>) => {
      updateState(
        (p) => ({
          ...p,
          background: {...p.background, mode: bgMode, ...patch},
        }),
        editState.background.hasMask
      );
      if (!editState.background.hasMask && !isRunningBgRef.current) {
        await handleRunBgRemoval({mode: bgMode, ...patch});
      }
    },
    [editState.background.hasMask, handleRunBgRemoval, updateState]
  );

  const handleUploadCustomBg = useCallback(
    async (file: File) => {
      const url = URL.createObjectURL(file);
      customBgBlobUrlsRef.current.push(url);
      const img = new Image();
      img.onload = async () => {
        customBgImageRef.current = img;
        updateState((p) => ({...p, background: {...p.background, mode: 'image', customBgUrl: url}}));
        setMaskVersion((v) => v + 1);
        if (!editState.background.hasMask && !isRunningBgRef.current) {
          await handleRunBgRemoval({mode: 'image', customBgUrl: url});
        }
      };
      img.onerror = () => {
        setBgError('Could not load the selected background image.');
      };
      img.src = url;
    },
    [editState.background.hasMask, handleRunBgRemoval, updateState]
  );

  const handleSelectPresetBgUrl = useCallback(
    async (url: string) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = async () => {
        customBgImageRef.current = img;
        updateState((p) => ({...p, background: {...p.background, mode: 'image', customBgUrl: url}}));
        setMaskVersion((v) => v + 1);
        if (!editState.background.hasMask && !isRunningBgRef.current) {
          await handleRunBgRemoval({mode: 'image', customBgUrl: url});
        }
      };
      img.onerror = () => {
        setBgError('Could not load preset background image.');
      };
      img.src = url;
    },
    [editState.background.hasMask, handleRunBgRemoval, updateState]
  );

  const handleDownload = useCallback(async () => {
    if (!activeImage) return;
    setIsExporting(true);
    setExportStage('Rendering full-resolution image...');
    setBgError(null);
    let fullCanvas: HTMLCanvasElement | null = null;
    try {
      fullCanvas = await renderEditedCanvas(activeImage, editState, {
        maskCanvas: maskCanvasRef.current,
        customBgImage: customBgImageRef.current,
        applyUpscale: editState.enhance.upscaleFactor > 1,
        opaqueBackgroundColor:
          exportSettings.format === 'image/jpeg' || exportSettings.format === 'image/bmp'
            ? exportSettings.backgroundColorForOpaque
            : undefined,
      });

      let blob: Blob;
      let outputFormat = exportSettings.format;
      if (exportSettings.compressionMode === 'lossless' && outputFormat === 'image/jpeg') {
        outputFormat = 'image/png';
      }
      if (activeTab === 'compress' || exportSettings.compressionMode !== 'quality') {
        setExportStage('Optimizing file size...');
        const safeTargetKb = Math.max(5, exportSettings.targetSizeKB || 100);
        const comp = await compressByMode(
          fullCanvas,
          outputFormat,
          exportSettings.compressionMode,
          exportSettings.quality,
          safeTargetKb,
          editState.dpi
        );
        blob = comp.blob;
        setCompressionResult(comp);
      } else {
        setExportStage('Encoding download file...');
        blob = await encodeCanvasByFormat(fullCanvas, outputFormat, exportSettings.quality, editState.dpi);
      }

      setExportStage('Starting download...');
      const ext = getExtensionForFormat(outputFormat);
      const safeName = `${sanitizeFilename(exportSettings.filename)}.${ext}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = safeName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);

      await saveHistoryRecord(
        {
          tool: activeTab,
          originalName: activeImage.fileName,
          originalSize: activeImage.originalSize,
          outputSize: blob.size,
          width: fullCanvas.width,
          height: fullCanvas.height,
          format: outputFormat,
          previewCanvas: previewCanvasRef.current || fullCanvas,
          outputBlob: blob,
        },
        privacyMode
      );
    } catch (err) {
      setBgError(err instanceof Error ? err.message : 'Could not export this image. Please try again.');
    } finally {
      if (fullCanvas) {
        fullCanvas.width = 0;
        fullCanvas.height = 0;
      }
      setIsExporting(false);
    }
  }, [activeImage, activeTab, editState, exportSettings, privacyMode]);

  const handleCopyImage = useCallback(async () => {
    if (!activeImage) return;
    let fullCanvas: HTMLCanvasElement | null = null;
    try {
      fullCanvas = await renderEditedCanvas(activeImage, editState, {
        maskCanvas: maskCanvasRef.current,
        customBgImage: customBgImageRef.current,
        applyUpscale: editState.enhance.upscaleFactor > 1,
      });
      const blob = await encodeCanvasByFormat(fullCanvas, 'image/png', 100);
      await navigator.clipboard.write([new ClipboardItem({'image/png': blob})]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setBgError('Could not copy image to clipboard. Please use Download instead.');
    } finally {
      if (fullCanvas) {
        fullCanvas.width = 0;
        fullCanvas.height = 0;
      }
    }
  }, [activeImage, editState]);

  // Canvas pointer drawing for Mask Erase/Restore & Draw Brush
  const paintInterpolatedMask = (fromX: number, fromY: number, toX: number, toY: number) => {
    const mask = maskCanvasRef.current;
    if (!mask) return;
    const radius = (brushSize / 400) * Math.max(mask.width, mask.height);
    const mode = brushMode === 'mask-erase' ? 'erase' : 'restore';
    const dx = (toX - fromX) * mask.width;
    const dy = (toY - fromY) * mask.height;
    const dist = Math.hypot(dx, dy);
    const stepPx = Math.max(2, radius * 0.35);
    const steps = Math.max(1, Math.ceil(dist / stepPx));
    for (let i = 1; i <= steps; i++) {
      const tStep = i / steps;
      paintMaskBrush(
        mask,
        fromX + (toX - fromX) * tStep,
        fromY + (toY - fromY) * tStep,
        radius,
        mode,
        {hardness: brushHardness, opacity: brushOpacity}
      );
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (brushMode === 'none' || !previewCanvasRef.current) return;
    const rect = previewCanvasRef.current.getBoundingClientRect();
    const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
    isDrawingRef.current = true;

    if ((brushMode === 'mask-erase' || brushMode === 'mask-restore') && maskCanvasRef.current) {
      lastMaskPosRef.current = {x: nx, y: ny};
      paintMaskBrush(
        maskCanvasRef.current,
        nx,
        ny,
        (brushSize / 400) * Math.max(maskCanvasRef.current.width, maskCanvasRef.current.height),
        brushMode === 'mask-erase' ? 'erase' : 'restore',
        {hardness: brushHardness, opacity: brushOpacity}
      );
      setMaskVersion((v) => v + 1);
    } else if (brushMode === 'draw') {
      const id = crypto.randomUUID();
      activeStrokeIdRef.current = id;
      updateState(
        (p) => ({
          ...p,
          creative: {
            ...p.creative,
            strokes: [
              ...p.creative.strokes,
              {id, points: [{x: nx, y: ny}], color: drawColor, size: brushSize, isEraser: false},
            ],
          },
        }),
        true
      );
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || brushMode === 'none' || !previewCanvasRef.current) return;
    const rect = previewCanvasRef.current.getBoundingClientRect();
    const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));

    if ((brushMode === 'mask-erase' || brushMode === 'mask-restore') && maskCanvasRef.current) {
      const prev = lastMaskPosRef.current || {x: nx, y: ny};
      paintInterpolatedMask(prev.x, prev.y, nx, ny);
      lastMaskPosRef.current = {x: nx, y: ny};
      setMaskVersion((v) => v + 1);
    } else if (brushMode === 'draw' && activeStrokeIdRef.current) {
      const sid = activeStrokeIdRef.current;
      updateState(
        (p) => ({
          ...p,
          creative: {
            ...p.creative,
            strokes: p.creative.strokes.map((s) =>
              s.id === sid ? {...s, points: [...s.points, {x: nx, y: ny}]} : s
            ),
          },
        }),
        false
      );
    }
  };

  const handleCanvasPointerUp = () => {
    isDrawingRef.current = false;
    activeStrokeIdRef.current = null;
    lastMaskPosRef.current = null;
  };

  const tabs: Array<{id: EditorTab; label: string; icon: React.FC<{className?: string}>}> = [
    {id: 'background', label: t.editor.tabs.background, icon: Eraser},
    {id: 'crop', label: t.editor.tabs.crop, icon: Crop},
    {id: 'resize', label: t.editor.tabs.resize, icon: Maximize2},
    {id: 'compress', label: t.editor.tabs.compress, icon: Gauge},
    {id: 'enhance', label: t.editor.tabs.enhance, icon: Sparkles},
    {id: 'adjust', label: t.editor.tabs.adjust, icon: Sliders},
    {id: 'filters', label: t.editor.tabs.filters, icon: Palette},
    {id: 'creative', label: t.editor.tabs.creative, icon: PenTool},
    {id: 'export', label: t.editor.tabs.export, icon: Download},
  ];

  if (!activeImage) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {titleOverride || 'Photo Editor'}
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Upload an image or pick a sample below to begin.
        </p>
        <div className="mt-5">
          <UploadDropzone targetRoute={window.location.pathname || '/tools/photo-editor'} initialTab={activeTab} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-105px)] flex-col bg-slate-100 dark:bg-slate-950">
      <h1 className="sr-only">{titleOverride || 'Photo Editor'}</h1>
      {/* Editor Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/tools')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.editor.back}
          </button>
          <span className="truncate max-w-[140px] sm:max-w-xs text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
            {activeImage.fileName}
          </span>
          <button
            type="button"
            onClick={clearActiveImage}
            className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap dark:text-blue-400"
          >
            Replace
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Undo (Ctrl+Z)"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.editor.undo}</span>
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Redo (Ctrl+Y)"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
          >
            <Redo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.editor.redo}</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.editor.reset}</span>
          </button>

          <button
            type="button"
            onPointerDown={() => setCompareOriginal(true)}
            onPointerUp={() => setCompareOriginal(false)}
            onPointerLeave={() => setCompareOriginal(false)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setCompareOriginal(true);
              }
            }}
            onKeyUp={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setCompareOriginal(false);
              }
            }}
            onBlur={() => setCompareOriginal(false)}
            aria-label="Press and hold to compare with the original image"
            aria-pressed={compareOriginal}
            className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              compareOriginal
                ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t.editor.compare}</span>
          </button>

          <button
            type="button"
            onClick={() => setCompareSplit((v) => !v)}
            aria-pressed={compareSplit}
            title="Toggle Before / After split slider"
            className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              compareSplit
                ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
            }`}
          >
            <SplitSquareHorizontal className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Split</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={isExporting}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-65 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            {isExporting ? 'Saving...' : t.editor.exportBtn}
          </button>
        </div>
      </div>

      {activeImage.isAnimatedGif && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
          Animated GIF: primary frame will be exported.
        </div>
      )}

      {/* Main 3-Pane Workspace */}
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[176px_1fr_324px]">
        {/* Tool Selector */}
        <aside className="flex overflow-x-auto gap-1 border-b border-slate-200 bg-white p-2 lg:flex-col lg:border-r lg:border-b-0 dark:border-slate-800 dark:bg-slate-900">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  if (item.id === 'crop') setIsAdjustingCrop(true);
                  if (item.id !== 'background' && item.id !== 'creative') setBrushMode('none');
                }}
                className={`flex min-h-[38px] items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Center Preview Canvas */}
        <main className="relative flex min-h-[280px] sm:min-h-[400px] flex-col items-center justify-center overflow-auto bg-slate-100 p-4 sm:p-8 dark:bg-slate-950">
          <div
            className="checkerboard-bg relative overflow-hidden rounded-lg border border-slate-300 shadow-sm dark:border-slate-700"
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'center center',
            }}
          >
            <canvas
              ref={previewCanvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className={`block h-auto w-auto max-h-[62vh] max-w-full ${
                brushMode !== 'none' ? 'cursor-crosshair touch-none' : ''
              }`}
            />

            {compareSplit && !compareOriginal && !bgProgress && brushMode === 'none' && (
              <div className="absolute inset-0 z-10 overflow-hidden">
                <img
                  src={activeImage.objectUrl}
                  alt="Original image before editing"
                  className="pointer-events-none absolute inset-0 h-full w-full object-contain select-none"
                  style={{clipPath: `inset(0 ${100 - splitPos}% 0 0)`}}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_6px_rgba(15,23,42,0.65)]"
                  style={{left: `${splitPos}%`}}
                >
                  <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-800 shadow">
                    ⇄
                  </span>
                </div>
                <span className="pointer-events-none absolute top-2 left-2 rounded bg-slate-900/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                  Before
                </span>
                <span className="pointer-events-none absolute top-2 right-2 rounded bg-blue-700/85 px-2 py-0.5 text-[10px] font-semibold text-white">
                  After
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={splitPos}
                  onChange={(e) => setSplitPos(Number(e.target.value))}
                  aria-label="Before and after comparison split position"
                  className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                />
              </div>
            )}

            {bgProgress && <MagicBgRemovalOverlay progress={bgProgress} />}

            {showDetectionBoxes &&
              visionAnalysis &&
              !bgProgress &&
              !compareOriginal &&
              !(activeTab === 'crop' && isAdjustingCrop) && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
                >
                  {[...visionAnalysis.objects, ...visionAnalysis.faces].map((box, idx) => {
                    const mapped = sourceToVisualCrop(
                      {x: box.x, y: box.y, width: box.width, height: box.height},
                      editState.rotate90,
                      editState.flipH,
                      editState.flipV
                    );
                    const c = editState.crop;
                    const visCrop = sourceToVisualCrop(
                      c,
                      editState.rotate90,
                      editState.flipH,
                      editState.flipV
                    );
                    const left = (mapped.x - visCrop.x) / Math.max(0.05, visCrop.width);
                    const top = (mapped.y - visCrop.y) / Math.max(0.05, visCrop.height);
                    const width = mapped.width / Math.max(0.05, visCrop.width);
                    const height = mapped.height / Math.max(0.05, visCrop.height);
                    if (left + width <= 0 || left >= 1 || top + height <= 0 || top >= 1) {
                      return null;
                    }
                    const isFace = box.kind === 'face';
                    return (
                      <div
                        key={`${box.kind}-${idx}-${box.label}`}
                        className={`absolute rounded border-2 ${
                          isFace
                            ? 'border-emerald-400 bg-emerald-400/10'
                            : 'border-sky-400 bg-sky-400/10'
                        }`}
                        style={{
                          left: `${Math.max(0, left) * 100}%`,
                          top: `${Math.max(0, top) * 100}%`,
                          width: `${Math.min(1 - Math.max(0, left), width) * 100}%`,
                          height: `${Math.min(1 - Math.max(0, top), height) * 100}%`,
                        }}
                      >
                        <span
                          className={`inline-block rounded-br px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white ${
                            isFace ? 'bg-emerald-600' : 'bg-sky-600'
                          }`}
                        >
                          {box.label} {Math.round(box.score * 100)}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

            {!bgProgress && (isCompressing || isExporting) && (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex justify-center"
              >
                <div className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-slate-900/90 px-3.5 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-md">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                  <span>{isExporting ? exportStage : 'Optimizing output size...'}</span>
                </div>
              </div>
            )}

            {activeTab === 'crop' && isAdjustingCrop && !compareOriginal && !bgProgress && (
              <FreeCropOverlay
                crop={sourceToVisualCrop(
                  editState.crop,
                  editState.rotate90,
                  editState.flipH,
                  editState.flipV
                )}
                aspectRatio={cropAspect}
                imageWidth={
                  editState.rotate90 === 90 || editState.rotate90 === 270
                    ? activeImage.height
                    : activeImage.width
                }
                imageHeight={
                  editState.rotate90 === 90 || editState.rotate90 === 270
                    ? activeImage.width
                    : activeImage.height
                }
                onChange={(nextVisualCrop) => {
                  updateState(
                    (p) => {
                      const isRot90 = p.rotate90 === 90 || p.rotate90 === 270;
                      const visW = isRot90 ? activeImage.height : activeImage.width;
                      const visH = isRot90 ? activeImage.width : activeImage.height;
                      const nextSourceCrop = visualToSourceCrop(
                        nextVisualCrop,
                        p.rotate90,
                        p.flipH,
                        p.flipV
                      );
                      return {
                        ...p,
                        crop: nextSourceCrop,
                        targetWidth: Math.max(1, Math.round(nextVisualCrop.width * visW)),
                        targetHeight: Math.max(1, Math.round(nextVisualCrop.height * visH)),
                      };
                    },
                    false
                  );
                }}
              />
            )}
          </div>

          {activeTab === 'crop' && (
            <div className="mt-3 flex items-center gap-2">
              {isAdjustingCrop ? (
                <button
                  type="button"
                  onClick={() => setIsAdjustingCrop(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-800 dark:bg-blue-600"
                >
                  <Check className="h-3.5 w-3.5" />
                  Apply Crop Preview
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsAdjustingCrop(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <Crop className="h-3.5 w-3.5" />
                  Adjust Free Crop
                </button>
              )}
            </div>
          )}

          {compareOriginal && (
            <div className="mt-3 rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white">
              Showing Original Unedited Image
            </div>
          )}
        </main>

        {/* Right Sidebar (Active Tool Controls) */}
        <aside className="border-t border-slate-200 bg-white p-4 lg:border-t-0 lg:border-l lg:overflow-y-auto dark:border-slate-800 dark:bg-slate-900">
          <EditorToolPanels
            tab={activeTab}
            doc={activeImage}
            state={editState}
            updateState={updateState}
            exportSettings={exportSettings}
            setExportSettings={setExportSettings}
            compressionResult={compressionResult}
            isCompressing={isCompressing}
            onRunCompression={handleRunCompression}
            onRunBgRemoval={() => handleRunBgRemoval()}
            onQuickApplyBackground={handleQuickApplyBackground}
            onSelectPresetBgUrl={handleSelectPresetBgUrl}
            bgQuality={bgQuality}
            setBgQuality={setBgQuality}
            routingMode={routingMode}
            setRoutingMode={setRoutingMode}
            manualModelId={manualModelId}
            setManualModelId={setManualModelId}
            bgMetadata={bgMetadata}
            onCancelBgRemoval={handleCancelBgRemoval}
            remoteGpuAvailable={remoteGpuAvailable}
            onRequestRemoteGpu={() => setShowRemoteGpuModal(true)}
            subjectFocus={subjectFocus}
            setSubjectFocus={setSubjectFocus}
            visionAnalysis={visionAnalysis}
            showDetectionBoxes={showDetectionBoxes}
            setShowDetectionBoxes={setShowDetectionBoxes}
            bgProgress={bgProgress}
            bgError={bgError}
            brushMode={brushMode}
            setBrushMode={setBrushMode}
            brushSize={brushSize}
            setBrushSize={setBrushSize}
            brushHardness={brushHardness}
            setBrushHardness={setBrushHardness}
            brushOpacity={brushOpacity}
            setBrushOpacity={setBrushOpacity}
            drawColor={drawColor}
            setDrawColor={setDrawColor}
            onUploadCustomBg={handleUploadCustomBg}
            cropAspect={cropAspect}
            setCropAspect={setCropAspect}
            isAdjustingCrop={isAdjustingCrop}
            setIsAdjustingCrop={setIsAdjustingCrop}
            onDownload={handleDownload}
            onCopyImage={handleCopyImage}
            copied={copied}
            isExporting={isExporting}
          />
        </aside>
      </div>

      {/* Bottom Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4 font-mono-tabular">
          <span>
            {t.editor.originalSize}: {activeImage.width}×{activeImage.height} ({formatBytes(activeImage.originalSize)})
          </span>
          <span>
            {t.editor.currentDimensions}: {editState.targetWidth * editState.enhance.upscaleFactor}×
            {editState.targetHeight * editState.enhance.upscaleFactor} · {editState.dpi} DPI
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out"
            className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="font-mono-tabular text-xs font-medium hover:text-slate-900 dark:hover:text-white"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in"
            className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Optional Consent-Gated Remote GPU Disclosure Modal */}
      {showRemoteGpuModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="remote-gpu-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <h2 id="remote-gpu-title" className="text-sm font-bold text-slate-900 dark:text-white">
                  Remote GPU Processing Consent
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowRemoteGpuModal(false)}
                aria-label="Close consent dialog"
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Normally, all editing and AI background removal run privately inside your browser. By continuing, this image will be uploaded temporarily to the configured GPU inference server for processing and deleted immediately after the mask is returned.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRemoteGpuModal(false)}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel (Stay On-Device)
              </button>
              <button
                type="button"
                onClick={handleConfirmRemoteGpu}
                className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
              >
                Consent &amp; Process
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Policy-compliant AdSense placement below workspace (away from upload, edit, and download controls) */}
      <div className="border-t border-slate-200 bg-slate-50 px-4 py-6 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto max-w-5xl">
          <AdUnit slotKey="tool" minHeight={100} />
        </div>
      </div>
    </div>
  );
};
