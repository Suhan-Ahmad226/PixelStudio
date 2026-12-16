import React from 'react';
import {useStudio} from '../context/StudioContext';

export const Footer: React.FC = () => {
  const {t, navigate} = useStudio();

  const links = [
    {label: t.footer.about, path: '/about'},
    {label: t.footer.privacy, path: '/privacy'},
    {label: t.footer.terms, path: '/terms'},
    {label: t.footer.faq, path: '/faq'},
    {label: t.footer.contact, path: '/contact'},
  ];

  return (
    <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-4 py-6 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-display text-sm font-bold text-slate-900 dark:text-white">{t.brand}</span>
          <span aria-hidden="true">·</span>
          <span>{t.footer.localNotice}</span>
        </div>

        <nav className="flex flex-wrap items-center gap-5" aria-label="Footer navigation">
          {links.map((l) => (
            <a
              key={l.path}
              href={l.path}
              onClick={(e) => {
                e.preventDefault();
                navigate(l.path);
              }}
              className="text-xs font-medium text-slate-600 transition-colors hover:text-slate-900 whitespace-nowrap dark:text-slate-400 dark:hover:text-white"
            >
              {l.label}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
};
