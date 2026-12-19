const prefetched = new Set<string>();

function loadRouteChunk(path: string): Promise<unknown> | null {
  switch (path) {
    case '/tools':
      return import('../pages/ToolsDirectoryPage');
    case '/tools/background-remover':
    case '/tools/background-changer':
    case '/tools/image-resizer':
    case '/tools/image-compressor':
    case '/tools/image-converter':
    case '/tools/ai-photo-enhancer':
    case '/tools/photo-editor':
      return import('../components/UniversalEditor');
    case '/tools/passport-photo-maker':
      return import('../pages/PassportMakerPage');
    case '/tools/bulk-image-editor':
      return import('../pages/BulkProcessorPage');
    case '/tools/social-media-image-maker':
      return import('../pages/SocialMediaPage');
    case '/tools/image-to-pdf':
    case '/tools/pdf-to-jpg':
      return import('../pages/PdfToolsPage');
    case '/tools/image-to-text':
    case '/tools/image-metadata-viewer':
    case '/tools/image-color-tools':
      return import('../pages/OcrMetadataUtilitiesPage');
    case '/history':
    case '/about':
    case '/privacy':
    case '/terms':
    case '/faq':
    case '/contact':
      return import('../pages/HistoryAndInfoPages');
    default:
      return null;
  }
}

export function prefetchRoute(path: string): void {
  const normalized = path.replace(/\/{2,}/g, '/').replace(/\/+$/, '') || '/';
  const key =
    normalized.startsWith('/tools/') &&
    [
      '/tools/background-remover',
      '/tools/background-changer',
      '/tools/image-resizer',
      '/tools/image-compressor',
      '/tools/image-converter',
      '/tools/ai-photo-enhancer',
      '/tools/photo-editor',
    ].includes(normalized)
      ? 'editor'
      : normalized;

  if (prefetched.has(key)) return;
  prefetched.add(key);
  loadRouteChunk(normalized)?.catch(() => {
    prefetched.delete(key);
  });
}

export function scheduleIdlePrefetch(): () => void {
  if (typeof window === 'undefined') return () => {};
  const conn = (navigator as unknown as {connection?: {saveData?: boolean; effectiveType?: string}}).connection;
  if (conn?.saveData || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') {
    return () => {};
  }

  const run = () => {
    prefetchRoute('/tools/photo-editor');
    prefetchRoute('/tools');
  };

  type IdleWindow = Window & {
    requestIdleCallback?: (cb: () => void, opts?: {timeout: number}) => number;
    cancelIdleCallback?: (handle: number) => void;
  };
  const win = window as IdleWindow;

  if (typeof win.requestIdleCallback === 'function') {
    const id = win.requestIdleCallback(run, {timeout: 2500});
    return () => {
      win.cancelIdleCallback?.(id);
    };
  }

  const timer = globalThis.setTimeout(run, 1500);
  return () => globalThis.clearTimeout(timer);
}
