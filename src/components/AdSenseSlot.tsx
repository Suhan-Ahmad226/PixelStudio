import React, {useEffect, useRef} from 'react';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

interface AdSenseSlotProps {
  slot: string | undefined;
  label?: string;
}

/**
 * Renders only after a real AdSense publisher ID and ad slot ID are configured.
 * Never put placeholder IDs here. The site must be approved by AdSense first.
 */
export const AdSenseSlot: React.FC<AdSenseSlotProps> = ({slot, label = 'Advertisement'}) => {
  const enabled = import.meta.env.VITE_ADSENSE_ENABLED === 'true';
  const clientId = import.meta.env.VITE_ADSENSE_CLIENT_ID as string | undefined;
  const pushed = useRef(false);

  useEffect(() => {
    if (!enabled || !clientId || !/^ca-pub-\d{16}$/.test(clientId) || !/^\d{6,20}$/.test(slot || '') || pushed.current) return;

    const scriptId = 'google-adsense-script';
    if (!document.getElementById(scriptId)) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
      document.head.appendChild(script);
    }

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      pushed.current = true;
    } catch {
      // AdSense can be unavailable when blocked by the browser or consent settings.
    }
  }, [enabled, clientId, slot]);

  if (!enabled || !/^ca-pub-\d{16}$/.test(clientId || '') || !/^\d{6,20}$/.test(slot || '')) return null;

  return (
    <aside className="my-6 min-h-24 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950" aria-label={label}>
      <p className="mb-2 text-center text-[10px] font-medium uppercase tracking-wider text-slate-400">{label}</p>
      <ins
        className="adsbygoogle"
        style={{display: 'block', minHeight: '90px'}}
        data-ad-client={clientId}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
};
