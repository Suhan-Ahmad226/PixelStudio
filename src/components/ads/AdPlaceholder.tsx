import React from 'react';

interface AdPlaceholderProps {
  slotName: string;
  minHeight?: number;
}

/**
 * Development-only layout preview box for planned manual ad slots.
 * Never rendered in production builds and never generates fake ad impressions or copy.
 */
export const AdPlaceholder: React.FC<AdPlaceholderProps> = ({slotName, minHeight = 100}) => {
  if (!import.meta.env.DEV) return null;

  return (
    <div
      style={{minHeight: `${minHeight}px`}}
      className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-100/70 px-4 py-3 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400"
    >
      <span className="font-semibold">Dev Ad Layout Reserve ({slotName})</span>
      <span className="mt-0.5 text-[11px]">
        Hidden in production until AdSense is approved and enabled.
      </span>
    </div>
  );
};
