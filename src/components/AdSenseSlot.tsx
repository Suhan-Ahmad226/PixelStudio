import React from 'react';
import {AdSlotKey} from '../config/adsense';
import {AdUnit} from './ads/AdUnit';

interface AdSenseSlotProps {
  slot?: string;
  slotKey?: AdSlotKey;
  label?: string;
  className?: string;
}

/**
 * Compatibility wrapper around the centralized AdUnit architecture.
 */
export const AdSenseSlot: React.FC<AdSenseSlotProps> = ({
  slot,
  slotKey = 'content',
  label = 'Advertisement',
  className,
}) => {
  return <AdUnit slot={slot} slotKey={slotKey} label={label} className={className} />;
};
