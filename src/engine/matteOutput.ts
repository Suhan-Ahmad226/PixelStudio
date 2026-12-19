export type MatteOutputPostprocess = 'min-max' | 'sigmoid' | 'auto';

function float16ToFloat32(value: number): number {
  const sign = (value & 0x8000) ? -1 : 1;
  const exponent = (value >> 10) & 0x1f;
  const fraction = value & 0x03ff;
  if (exponent === 0) return sign * Math.pow(2, -14) * (fraction / 1024);
  if (exponent === 0x1f) return fraction ? Number.NaN : sign * Number.POSITIVE_INFINITY;
  return sign * Math.pow(2, exponent - 15) * (1 + fraction / 1024);
}

function sigmoid(value: number): number {
  if (value >= 16) return 1;
  if (value <= -16) return 0;
  return 1 / (1 + Math.exp(-value));
}

/**
 * Convert a model's raw alpha output to 8-bit coverage.
 * ORMBG's reference implementation uses per-image min/max normalization;
 * BiRefNet exports logits and requires sigmoid; MODNet is probability-like.
 */
export function postprocessAlphaOutput(
  raw: ArrayLike<number>,
  isFloat16: boolean,
  mode: MatteOutputPostprocess
): Uint8Array {
  if (raw.length === 0) return new Uint8Array();
  const values = new Float32Array(raw.length);
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let applySigmoid = mode === 'sigmoid';

  if (mode === 'auto') {
    const sampleStep = Math.max(1, Math.floor(raw.length / 64));
    for (let i = 0; i < raw.length; i += sampleStep) {
      const value = isFloat16 ? float16ToFloat32(raw[i]) : raw[i];
      if (value < -0.15 || value > 1.15) {
        applySigmoid = true;
        break;
      }
    }
  }

  for (let i = 0; i < raw.length; i++) {
    const value = isFloat16 ? float16ToFloat32(raw[i]) : raw[i];
    values[i] = Number.isFinite(value) ? value : Number.NaN;
    if (Number.isFinite(value)) {
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }

  const result = new Uint8Array(raw.length);
  const range = max - min;
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    if (!Number.isFinite(value)) {
      result[i] = 0;
      continue;
    }
    let probability: number;
    if (mode === 'min-max') {
      probability = range > 1e-8 ? (value - min) / range : 0;
    } else if (applySigmoid) {
      probability = sigmoid(value);
    } else {
      probability = value;
    }
    result[i] = Math.round(Math.min(1, Math.max(0, probability)) * 255);
  }
  return result;
}
