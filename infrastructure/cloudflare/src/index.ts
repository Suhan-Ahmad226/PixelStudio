/**
 * PixelStudio Lightweight Cloudflare Worker Edge Gateway
 *
 * Responsibilities:
 * - Strict CORS allowlist (never wildcard '*')
 * - Bounded per-IP sliding-window rate limiting
 * - Upload size enforcement & PNG/JPEG/WebP magic-byte verification
 * - Optional HTTPS proxy forwarding to self-hosted FastAPI GPU server (when GPU_INFERENCE_ORIGIN is set)
 * - ZERO PyTorch / heavy model weights inside Cloudflare Workers
 */

export interface Env {
  ALLOWED_ORIGINS?: string;
  MAX_UPLOAD_BYTES?: string;
  RATE_LIMIT_PER_MINUTE?: string;
  GPU_INFERENCE_ORIGIN?: string;
}

const DEFAULT_MAX_BYTES = 15 * 1024 * 1024;
const DEFAULT_RATE_LIMIT = 30;
const rateBuckets = new Map<string, number[]>();

function getAllowedOrigins(env: Env): string[] {
  return (env.ALLOWED_ORIGINS || 'http://localhost:3000')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter((s) => s && s !== '*');
}

function corsHeadersFor(request: Request, env: Env): Headers {
  const headers = new Headers({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  });
  const origin = request.headers.get('Origin') || '';
  const allowed = getAllowedOrigins(env);
  if (origin && allowed.includes(origin.replace(/\/+$/, ''))) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type');
  }
  return headers;
}

function isRateLimited(ip: string, limit: number): boolean {
  const now = Date.now();
  const windowStart = now - 60_000;
  if (rateBuckets.size > 5000) {
    for (const [k, list] of rateBuckets.entries()) {
      const fresh = list.filter((t) => t > windowStart);
      if (fresh.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, fresh);
    }
  }
  const bucket = (rateBuckets.get(ip) || []).filter((t) => t > windowStart);
  if (bucket.length >= limit) {
    rateBuckets.set(ip, bucket);
    return true;
  }
  bucket.push(now);
  rateBuckets.set(ip, bucket);
  return false;
}

function hasValidImageMagic(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  const isPng =
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isWebp =
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;
  return isPng || isJpeg || isWebp;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const headers = corsHeadersFor(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, {status: 204, headers});
    }

    if (url.pathname === '/health' && request.method === 'GET') {
      headers.set('Content-Type', 'application/json');
      return new Response(
        JSON.stringify({
          status: 'ok',
          layer: 'cloudflare-edge-gateway',
          permanentStorage: false,
          remoteGpuConfigured: Boolean((env.GPU_INFERENCE_ORIGIN || '').trim()),
        }),
        {status: 200, headers}
      );
    }

    if (url.pathname === '/capabilities' && request.method === 'GET') {
      headers.set('Content-Type', 'application/json');
      return new Response(
        JSON.stringify({
          primaryProcessing: 'browser-on-device-webgpu-wasm',
          remoteGpuConfigured: Boolean((env.GPU_INFERENCE_ORIGIN || '').trim()),
          licensedModels: ['birefnet', 'modnet', 'sam2'],
          restrictedModels: ['rmbg-3'],
        }),
        {status: 200, headers}
      );
    }

    if (url.pathname === '/v1/segment' && request.method === 'POST') {
      const origin = (env.GPU_INFERENCE_ORIGIN || '').trim().replace(/\/+$/, '');
      if (!origin || !origin.startsWith('https://')) {
        headers.set('Content-Type', 'application/json');
        return new Response(
          JSON.stringify({
            error: 'Optional remote GPU backend is not configured. Use on-device browser processing.',
          }),
          {status: 503, headers}
        );
      }

      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const limit = Number(env.RATE_LIMIT_PER_MINUTE || DEFAULT_RATE_LIMIT);
      if (isRateLimited(ip, Number.isFinite(limit) && limit > 0 ? limit : DEFAULT_RATE_LIMIT)) {
        headers.set('Content-Type', 'application/json');
        return new Response(JSON.stringify({error: 'Rate limit exceeded.'}), {status: 429, headers});
      }

      const maxBytes = Number(env.MAX_UPLOAD_BYTES || DEFAULT_MAX_BYTES);
      const contentLength = Number(request.headers.get('Content-Length') || '0');
      if (contentLength > maxBytes) {
        headers.set('Content-Type', 'application/json');
        return new Response(JSON.stringify({error: 'Image exceeds size limit.'}), {status: 413, headers});
      }

      const form = await request.formData();
      const file = form.get('file');
      if (!(file instanceof File)) {
        headers.set('Content-Type', 'application/json');
        return new Response(JSON.stringify({error: 'Missing image file.'}), {status: 400, headers});
      }
      if (file.size === 0 || file.size > maxBytes) {
        headers.set('Content-Type', 'application/json');
        return new Response(JSON.stringify({error: 'Invalid image file size.'}), {status: 413, headers});
      }

      const sample = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      if (!hasValidImageMagic(sample)) {
        headers.set('Content-Type', 'application/json');
        return new Response(JSON.stringify({error: 'Only valid PNG, JPEG, or WebP images are accepted.'}), {
          status: 415,
          headers,
        });
      }

      const upstream = await fetch(`${origin}/v1/segment`, {
        method: 'POST',
        body: form,
      });
      const outHeaders = new Headers(headers);
      const ct = upstream.headers.get('Content-Type');
      if (ct) outHeaders.set('Content-Type', ct);
      return new Response(upstream.body, {status: upstream.status, headers: outHeaders});
    }

    headers.set('Content-Type', 'application/json');
    return new Response(JSON.stringify({error: 'Not found'}), {status: 404, headers});
  },
};
