import React, {createContext, useContext, useEffect, useMemo} from 'react';
import {
  ADSENSE_CONFIG,
  isAdSenseAutoAdsReady,
  isAdSenseManualAdsEnabled,
  isRouteEligibleForAds,
} from '../../config/adsense';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

interface AdSenseContextValue {
  clientId: string;
  isAutoAdsReady: boolean;
  isManualAdsEnabled: boolean;
  isRouteEligible: boolean;
  showDevPlaceholders: boolean;
}

const AdSenseContext = createContext<AdSenseContextValue>({
  clientId: ADSENSE_CONFIG.GOOGLE_ADSENSE_CLIENT_ID,
  isAutoAdsReady: false,
  isManualAdsEnabled: false,
  isRouteEligible: false,
  showDevPlaceholders: false,
});

interface AdSenseProviderProps {
  route: string;
  isKnownRoute: boolean;
  children: React.ReactNode;
}

const ADSENSE_SCRIPT_ID = 'google-adsense-script';

/**
 * Coordinates Google AdSense verification, Auto Ads head script loading,
 * and route-level eligibility across the SPA without duplicate script tags.
 */
export const AdSenseProvider: React.FC<AdSenseProviderProps> = ({
  route,
  isKnownRoute,
  children,
}) => {
  const clientId = ADSENSE_CONFIG.GOOGLE_ADSENSE_CLIENT_ID;
  const isAutoAdsReady = isAdSenseAutoAdsReady();
  const isManualAdsEnabled = isAdSenseManualAdsEnabled();
  const isRouteEligible = isRouteEligibleForAds(route, isKnownRoute);

  useEffect(() => {
    if (!isAutoAdsReady || !isRouteEligible) return;

    const existingScript =
      document.getElementById(ADSENSE_SCRIPT_ID) ||
      document.querySelector<HTMLScriptElement>(
        'script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]'
      );

    if (!existingScript) {
      const script = document.createElement('script');
      script.id = ADSENSE_SCRIPT_ID;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
      document.head.appendChild(script);
    }

    if (!document.querySelector('meta[name="google-adsense-account"]')) {
      const meta = document.createElement('meta');
      meta.name = 'google-adsense-account';
      meta.content = clientId;
      document.head.appendChild(meta);
    }
  }, [clientId, isAutoAdsReady, isRouteEligible]);

  const value = useMemo<AdSenseContextValue>(
    () => ({
      clientId,
      isAutoAdsReady,
      isManualAdsEnabled,
      isRouteEligible,
      showDevPlaceholders: ADSENSE_CONFIG.showDevPlaceholders,
    }),
    [clientId, isAutoAdsReady, isManualAdsEnabled, isRouteEligible]
  );

  return <AdSenseContext.Provider value={value}>{children}</AdSenseContext.Provider>;
};

export function useAdSense(): AdSenseContextValue {
  return useContext(AdSenseContext);
}
