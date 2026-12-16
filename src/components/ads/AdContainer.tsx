import React from 'react';

interface AdContainerProps {
  label?: string;
  minHeight?: number;
  className?: string;
  children: React.ReactNode;
}

/**
 * Accessible container that reserves predictable height to minimize CLS
 * and keeps ad units clearly separated from interactive tool controls.
 */
export const AdContainer: React.FC<AdContainerProps> = ({
  label = 'Advertisement',
  minHeight = 100,
  className = '',
  children,
}) => {
  return (
    <aside
      aria-label={label}
      style={{minHeight: `${minHeight}px`}}
      className={`my-6 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950 ${className}`.trim()}
    >
      <p className="mb-2 text-center text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
        {label}
      </p>
      {children}
    </aside>
  );
};
