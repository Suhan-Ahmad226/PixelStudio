import React, {useEffect, useRef} from 'react';
import {ADSENSE_CONFIG, AdSlotKey, isValidAdSenseSlotId} from '../../config/adsense';
import {AdContainer} from './AdContainer';
import {AdPlaceholder} from './AdPlaceholder';
import {useAdSense} from './AdSenseProvider';

interface AdUnitProps {
  slot?: string;
  slotKey?: AdSlotKey;
  label?: string;
  format?: 'auto' | 'rectangle' | 'horizontal' | 'vertical';
  fullWidthResponsive?: boolean;
  minHeight?: number;
  className?: string;
}

/**
 * Renders a manual responsive Google AdSense unit only when:
 * 1. The current route is eligible for ads (never /history or 404),
 * 2. VITE_ADSENSE_ENABLED === 'true',
 * 3. Real publisher (ca-pub-...) and numeric slot IDs are configured.
 */
export const AdUnit: React.FC<AdUnitProps> = ({
  slot,
  slotKey = 'content',
  label = 'Advertisement',
  format = 'auto',
  fullWidthResponsive = true,
  minHeight = 100,
  className,
}) => {
  const {clientId, isManualAdsEnabled, isRouteEligible, showDevPlaceholders} = useAdSense();
  const resolvedSlot = (slot ?? ADSENSE_CONFIG.slots[slotKey] ?? '').trim();
  const hasValidSlot = isValidAdSenseSlotId(resolvedSlot);
  const canRenderRealAd = isManualAdsEnabled && isRouteEligible && hasValidSlot;
  const pushedSlotRef = useRef<string | null>(null);

  useEffect(() => {
    if (!canRenderRealAd) return;
    if (pushedSlotRef.current === resolvedSlot) return;

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      pushedSlotRef.current = resolvedSlot;
    } catch {
      // AdSense may be blocked by user privacy extensions or awaiting consent.
    }
  }, [canRenderRealAd, resolvedSlot]);

  if (!isRouteEligible) return null;

  if (!canRenderRealAd) {
    if (showDevPlaceholders) {
      return (
        <AdContainer label={label} minHeight={minHeight} className={className}>
          <AdPlaceholder slotName={slotKey} minHeight={minHeight} />
        </AdContainer>
      );
    }
    return null;
  }

  return (
    <AdContainer label={label} minHeight={minHeight} className={className}>
      <ins
        className="adsbygoogle"
        style={{display: 'block', minHeight: `${Math.max(90, minHeight - 20)}px`}}
        data-ad-client={clientId}
        data-ad-slot={resolvedSlot}
        data-ad-format={format}
        data-full-width-responsive={fullWidthResponsive ? 'true' : 'false'}
      />
    </AdContainer>
  );
};
