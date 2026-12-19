import {ANALYTICS_CONFIG, isValidGaMeasurementId} from '../config/analytics';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __BGPIC_GA_INITIALIZED__?: boolean;
    __BGPIC_LAST_TRACKED_PATH__?: string;
  }
}

const GA_SCRIPT_ID = 'google-analytics-gtag-script';

/**
 * Loads Google Analytics 4 (gtag.js) asynchronously at most once when a valid
 * Measurement ID is configured. Uses send_page_view: false so React SPA route
 * transitions dispatch clean, deduplicated page_view events.
 */
export function ensureGoogleAnalyticsInitialized(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const id = ANALYTICS_CONFIG.measurementId;
  if (!isValidGaMeasurementId(id)) return false;

  if (!window.__BGPIC_GA_INITIALIZED__) {
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer!.push(arguments);
      };
      window.gtag('js', new Date());
    }
    window.gtag('config', id, {
      send_page_view: false,
      anonymize_ip: true,
    });
    window.__BGPIC_GA_INITIALIZED__ = true;
  }

  const existing =
    document.getElementById(GA_SCRIPT_ID) ||
    document.querySelector<HTMLScriptElement>(
      `script[src*="googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}"]`
    ) ||
    document.querySelector<HTMLScriptElement>('script[src*="googletagmanager.com/gtag/js"]');

  if (!existing) {
    const script = document.createElement('script');
    script.id = GA_SCRIPT_ID;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
    document.head.appendChild(script);
  }

  return true;
}

export function trackGoogleAnalyticsPageView(routePath: string, pageTitle: string): void {
  if (!ensureGoogleAnalyticsInitialized()) return;
  if (typeof window === 'undefined' || !window.gtag) return;

  const normalized = routePath || '/';
  if (window.__BGPIC_LAST_TRACKED_PATH__ === normalized) return;
  window.__BGPIC_LAST_TRACKED_PATH__ = normalized;

  window.gtag('event', 'page_view', {
    page_title: pageTitle,
    page_path: normalized,
    page_location: window.location.origin + normalized,
  });
}

/** Records a tool-page view separately so the most-used tools can be compared. */
export function trackGoogleAnalyticsToolView(routePath: string): void {
  if (!routePath.startsWith('/tools/')) return;
  if (!ensureGoogleAnalyticsInitialized() || typeof window === 'undefined' || !window.gtag) return;
  window.gtag('event', 'tool_page_view', {tool_path: routePath});
}
