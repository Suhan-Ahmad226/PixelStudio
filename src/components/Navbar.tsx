import React, {useState} from 'react';
import {Menu, X} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import {prefetchRoute} from '../utils/routePrefetch';

export const Navbar: React.FC = () => {
  const {t, route, navigate} = useStudio();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    {label: t.nav.home, path: '/'},
    {label: t.nav.tools, path: '/tools'},
    {label: t.nav.passport, path: '/tools/passport-photo-maker'},
    {label: t.nav.history, path: '/history'},
    {label: t.nav.about, path: '/about'},
  ];

  const handleNav = (path: string) => {
    setMobileOpen(false);
    navigate(path);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleNav('/');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
        >
          {t.brand}
        </a>

        {/* Zone 2: 5 concise single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
          {navItems.map((item) => {
            const isActive = route === item.path;
            return (
              <a
                key={item.path}
                href={item.path}
                onMouseEnter={() => prefetchRoute(item.path)}
                onFocus={() => prefetchRoute(item.path)}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.path);
                }}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 hover:text-blue-700 dark:hover:text-blue-400 ${
                  isActive
                    ? 'text-blue-700 underline decoration-2 underline-offset-8 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Single primary CTA + Mobile Drawer Trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <a
            href="/tools/photo-editor"
            onMouseEnter={() => prefetchRoute('/tools/photo-editor')}
            onFocus={() => prefetchRoute('/tools/photo-editor')}
            onClick={(e) => {
              e.preventDefault();
              handleNav('/tools/photo-editor');
            }}
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {t.nav.openEditor}
          </a>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 md:hidden dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-900"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden dark:border-slate-800 dark:bg-slate-950">
          <nav id="mobile-navigation" className="flex flex-col gap-1" aria-label="Mobile navigation">
            {navItems.map((item) => (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.path);
                }}
                className={`rounded-lg px-3 py-2.5 text-sm font-medium ${
                  route === item.path
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900'
                }`}
              >
                {item.label}
              </a>
            ))}
            <a
              href="/tools/photo-editor"
              onClick={(e) => {
                e.preventDefault();
                handleNav('/tools/photo-editor');
              }}
              className="mt-2 block w-full rounded-lg bg-slate-900 px-4 py-2.5 text-center text-sm font-semibold text-white dark:bg-blue-600"
            >
              {t.nav.openEditor}
            </a>
          </nav>
        </div>
      )}
    </header>
  );
};
