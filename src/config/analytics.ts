export const GA_DEFAULT_MEASUREMENT_ID = 'G-DWZVZG4B8S';

export const ANALYTICS_CONFIG = {
  /**
   * Google Analytics 4 Measurement ID from VITE_GA_MEASUREMENT_ID.
   * Defaults to BGPic's GA4 stream ID; remains inactive if overridden with an empty value or G-XXXXXXXXXX.
   */
  measurementId: String(
    import.meta.env.VITE_GA_MEASUREMENT_ID ?? GA_DEFAULT_MEASUREMENT_ID
  ).trim(),
} as const;

export function isValidGaMeasurementId(id?: string | null): id is string {
  if (!id) return false;
  const trimmed = id.trim();
  if (/^G-X+$/i.test(trimmed)) return false;
  return /^G-[A-Z0-9]{6,16}$/i.test(trimmed);
}
