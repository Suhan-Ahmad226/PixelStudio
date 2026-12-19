import {createHash} from 'node:crypto';

const artifacts = {
  'ormbg-int8': {
    url: 'https://huggingface.co/onnx-community/ormbg-ONNX/resolve/c491647edeccbd2729873e962c5af52aadeb8ffc/onnx/model_quantized.onnx',
    expectedSha256: 'ffbcae62a7b675d616e64cb392ee028786c4cf74f83596590fba13733ef00171',
    minBytes: 10_000_000,
  },
  'ormbg-fp16': {
    url: 'https://huggingface.co/onnx-community/ormbg-ONNX/resolve/c491647edeccbd2729873e962c5af52aadeb8ffc/onnx/model_fp16.onnx',
    expectedSha256: '06e4236d2c2fae771f56b6e4723b6ed870a554b661ea4da4a74f650bbd53cf57',
    minBytes: 10_000_000,
  },
  'birefnet-lite-512-fp16': {
    url: 'https://huggingface.co/studioludens/birefnet-lite-512/resolve/962e67969ec6acec9c19fab76acee4f5e22e990c/onnx/model_fp16.onnx',
    expectedSha256: 'eff9216bb2f9d3f023d9c2b7196845a7485739ab1f231593633e4d2344ffc516',
    minBytes: 10_000_000,
  },
  'modnet-int8': {
    url: 'https://huggingface.co/Xenova/modnet/resolve/c61fb909bcae504ff5af27da3d1b41ef50f0416b/onnx/model_quantized.onnx',
    expectedSha256: '92e49898c3e05a6d7a944fc67a8cb87c4aad754ffb6ebd949528c7d1105fee3a',
    minBytes: 1_000_000,
  },
};

const requested = process.argv[2] || 'all';
const selected = requested === 'all' ? Object.keys(artifacts) : [requested];
if (selected.some((id) => !artifacts[id])) {
  console.error(`Unknown model "${requested}". Choose: all, ${Object.keys(artifacts).join(', ')}`);
  process.exit(2);
}

let failed = false;
for (const id of selected) {
  const spec = artifacts[id];
  console.log(`Downloading pinned artifact: ${id}`);
  const response = await fetch(spec.url, {
    headers: { 'user-agent': 'PixelStudio-model-integrity-audit/1.0' },
    redirect: 'follow',
    signal: AbortSignal.timeout(15 * 60 * 1000),
  });
  if (!response.ok || !response.body) {
    throw new Error(`${id}: download failed with HTTP ${response.status}`);
  }
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    throw new Error(`${id}: upstream returned HTML instead of model bytes`);
  }

  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of response.body) {
    hash.update(chunk);
    bytes += chunk.byteLength;
  }
  if (bytes < spec.minBytes) {
    throw new Error(`${id}: suspicious artifact size ${bytes} bytes`);
  }
  const sha256 = hash.digest('hex');
  const matches = spec.expectedSha256 === null || sha256 === spec.expectedSha256;
  console.log(JSON.stringify({
    model: id,
    revisionPinnedInUrl: true,
    bytes,
    sha256,
    expectedSha256: spec.expectedSha256,
    matchesPublishedHash: spec.expectedSha256 === null ? 'not-published-in-registry' : matches,
  }, null, 2));
  if (!matches) failed = true;
}
if (failed) process.exit(1);
