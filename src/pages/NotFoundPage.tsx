import React from 'react';
import {ArrowLeft, Home, SearchX} from 'lucide-react';
import {useStudio} from '../context/StudioContext';

export const NotFoundPage: React.FC = () => {
  const {navigate} = useStudio();

  return (
    <main className="mx-auto flex min-h-[55vh] max-w-3xl flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
        <SearchX className="h-8 w-8" aria-hidden="true" />
      </div>
      <p className="mt-6 text-sm font-semibold uppercase tracking-[0.18em] text-blue-700 dark:text-blue-400">Error 404</p>
      <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
        Page not found
      </h1>
      <p className="mt-3 max-w-lg text-sm leading-6 text-slate-600 dark:text-slate-400">
        The page you are looking for may have moved or the address may be incorrect. You can return home or explore our image tools.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate('/');
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <Home className="h-4 w-4" aria-hidden="true" />
          Go to homepage
        </a>
        <a
          href="/tools"
          onClick={(e) => {
            e.preventDefault();
            navigate('/tools');
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Explore image tools
        </a>
      </div>
    </main>
  );
};
