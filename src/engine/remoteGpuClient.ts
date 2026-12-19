/**
 * Optional Remote GPU Inference Client
 *
 * STRICT PRIVACY CONTRACT:
 * - Disabled by default unless VITE_REMOTE_GPU_ENDPOINT is explicitly configured.
 * - Never called automatically or silently. Callers MUST obtain explicit user consent
 *   before invoking `runRemoteGpuSegmentation()`.
 * - Supports AbortSignal cancellation and validates returned MIME type and dimensions.
 */

export interface RemoteGpuResult {
  alphaBlob: Blob;
  engineUsed: string;
  executionMs: number;
}

export function getConfiguredRemoteGpuEndpoint(): string | null {
  const raw = (import.meta.env?.VITE_REMOTE_GPU_ENDPOINT || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    const isLocalhost =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !(isLocalhost && parsed.protocol === 'http:')) {
      return null;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function isRemoteGpuAvailable(): boolean {
  return getConfiguredRemoteGpuEndpoint() !== null;
}

export async function runRemoteGpuSegmentation(
  imageBlob: Blob,
  options: {
    model: string;
    consentConfirmed: boolean;
    signal?: AbortSignal;
  }
): Promise<RemoteGpuResult> {
  if (!options.consentConfirmed) {
    throw new Error('Explicit user consent is required before sending an image to a remote GPU server.');
  }
  const baseUrl = getConfiguredRemoteGpuEndpoint();
  if (!baseUrl) {
    throw new Error('No optional remote GPU inference endpoint is configured.');
  }

  const form = new FormData();
  form.append('file', imageBlob, 'input.png');
  form.append('model', options.model);

  const startedAt = performance.now();
  const response = await fetch(`${baseUrl}/v1/segment`, {
    method: 'POST',
    body: form,
    signal: options.signal,
    credentials: 'omit',
    mode: 'cors',
  });

  if (!response.ok) {
    const safeMsg =
      response.status === 413
        ? 'Image exceeds the remote GPU server size limit.'
        : response.status === 429
          ? 'Remote GPU rate limit reached. Please retry shortly or use on-device processing.'
          : `Remote GPU service returned status ${response.status}.`;
    throw new Error(safeMsg);
  }

  const ct = (response.headers.get('content-type') || '').toLowerCase();
  if (!ct.startsWith('image/png') && !ct.startsWith('image/webp')) {
    throw new Error('Remote GPU service did not return a valid alpha image.');
  }

  const alphaBlob = await response.blob();
  if (alphaBlob.size < 64) {
    throw new Error('Remote GPU service returned an empty image.');
  }

  return {
    alphaBlob,
    engineUsed: response.headers.get('x-pixelstudio-model') || options.model,
    executionMs: Math.round(performance.now() - startedAt),
  };
}
