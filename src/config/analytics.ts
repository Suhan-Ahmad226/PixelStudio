export const GA_PLACEHOLDER_MEASUREMENT_ID = 'G-XXXXXXXXXX';

export const ANALYTICS_CONFIG = {
  /**
   * Google Analytics 4 Measurement ID from VITE_GA_MEASUREMENT_ID.
   * Inactive while set to empty or placeholder G-XXXXXXXXXX.
   */
  measurementId: String(
    import.meta.env.VITE_GA_MEASUREMENT_ID ?? GA_PLACEHOLDER_MEASUREMENT_ID
  ).trim(),
} as const;

export function isValidGaMeasurementId(id?: string | null): id is string {
  if (!id) return false;
  const trimmed = id.trim();
  if (trimmed === GA_PLACEHOLDER_MEASUREMENT_ID || /^G-X+$/i.test(trimmed)) return false;
  return /^G-[A-Z0-9]{6,16}$/i.test(trimmed);
}
