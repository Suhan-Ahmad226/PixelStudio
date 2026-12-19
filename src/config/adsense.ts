export type AdSlotKey = 'home' | 'tool' | 'content';

export const ADSENSE_PLACEHOLDER_CLIENT_ID = 'ca-pub-XXXXXXXXXXXXXXXX';
export const ADSENSE_PLACEHOLDER_SLOT_ID = 'XXXXXXXXXX';
export const ADSENSE_DEFAULT_CLIENT_ID = 'ca-pub-5423492032142984';

const rawClientId = String(
  import.meta.env.VITE_ADSENSE_CLIENT_ID ?? ADSENSE_DEFAULT_CLIENT_ID
).trim();
const envEnabledRaw = import.meta.env.VITE_ADSENSE_ENABLED;
const rawEnabled =
  envEnabledRaw === undefined || String(envEnabledRaw).trim() === ''
    ? /^ca-pub-\d{16}$/.test(rawClientId)
    : String(envEnabledRaw).toLowerCase() === 'true';
const rawDevPlaceholders =
  String(import.meta.env.VITE_ADSENSE_DEV_PLACEHOLDERS ?? 'false').toLowerCase() === 'true';

export const ADSENSE_CONFIG = {
  /**
   * Maps directly to GOOGLE_ADSENSE_CLIENT_ID / VITE_ADSENSE_CLIENT_ID.
   * Defaults to the verified BGPic publisher ID matching public/ads.txt.
   */
  GOOGLE_ADSENSE_CLIENT_ID: rawClientId || ADSENSE_DEFAULT_CLIENT_ID,
  /**
   * Default manual slot fallback (GOOGLE_ADSENSE_SLOT_ID / VITE_ADSENSE_CONTENT_SLOT_ID).
   */
  GOOGLE_ADSENSE_SLOT_ID: String(
    import.meta.env.VITE_ADSENSE_CONTENT_SLOT_ID ?? ADSENSE_PLACEHOLDER_SLOT_ID
  ).trim(),
  enabled: rawEnabled,
  showDevPlaceholders: import.meta.env.DEV && rawDevPlaceholders,
  slots: {
    home: String(import.meta.env.VITE_ADSENSE_HOME_SLOT_ID ?? ADSENSE_PLACEHOLDER_SLOT_ID).trim(),
    tool: String(import.meta.env.VITE_ADSENSE_TOOL_SLOT_ID ?? ADSENSE_PLACEHOLDER_SLOT_ID).trim(),
    content: String(import.meta.env.VITE_ADSENSE_CONTENT_SLOT_ID ?? ADSENSE_PLACEHOLDER_SLOT_ID).trim(),
  } satisfies Record<AdSlotKey, string>,
} as const;

export const ADSENSE_EXCLUDED_ROUTES = new Set<string>(['/history', '/404', '/404.html']);

export function isValidAdSenseClientId(clientId?: string | null): clientId is string {
  return Boolean(clientId && /^ca-pub-\d{16}$/.test(clientId.trim()));
}

export function isValidAdSenseSlotId(slotId?: string | null): slotId is string {
  return Boolean(slotId && /^\d{6,20}$/.test(slotId.trim()));
}

export function isAdSenseAutoAdsReady(): boolean {
  return ADSENSE_CONFIG.enabled && isValidAdSenseClientId(ADSENSE_CONFIG.GOOGLE_ADSENSE_CLIENT_ID);
}

export function isAdSenseManualAdsEnabled(): boolean {
  return ADSENSE_CONFIG.enabled && isAdSenseAutoAdsReady();
}

export function isRouteEligibleForAds(route: string, isKnownRoute: boolean): boolean {
  if (!isKnownRoute) return false;
  return !ADSENSE_EXCLUDED_ROUTES.has(route);
}
