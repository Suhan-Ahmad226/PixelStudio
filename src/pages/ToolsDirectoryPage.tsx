import React, {useMemo, useState} from 'react';
import {ArrowRight, Search} from 'lucide-react';
import {TOOL_CATALOGUE, ToolDefinition} from '../data/presets';
import {useStudio} from '../context/StudioContext';
import {getToolIcon} from './HomePage';
import {Breadcrumbs} from '../components/Breadcrumbs';
import {prefetchRoute} from '../utils/routePrefetch';

export const ToolsDirectoryPage: React.FC = () => {
  const {t, language, navigate} = useStudio();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | ToolDefinition['category']>('all');

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOL_CATALOGUE.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.titleBn.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.descriptionBn.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Breadcrumbs items={[{label: t.nav.home, href: '/'}, {label: t.nav.tools}]} className="mb-4" />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.sections.allTools}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">{t.sections.allToolsSub}</p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            aria-label={t.sections.searchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.sections.searchPlaceholder}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>
      </div>

      <div className="mt-5 flex overflow-x-auto gap-1.5 rounded-xl bg-slate-100 p-1.5 dark:bg-slate-900">
        {(
          [
            ['all', 'All', 'সব'],
            ['background', 'Background', 'ব্যাকগ্রাউন্ড'],
            ['optimize', 'Compress & Resize', 'কমপ্রেস ও রিসাইজ'],
            ['create', 'Crop & Passport', 'ক্রপ ও পাসপোর্ট'],
            ['convert', 'Convert & PDF', 'কনভার্ট ও PDF'],
            ['utilities', 'Utilities', 'ইউটিলিটি'],
          ] as const
        ).map(([id, en, bn]) => (
          <button
            key={id}
            type="button"
            onClick={() => setCategory(id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              category === id
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            {language === 'bn' ? bn : en}
          </button>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((tool) => {
          const Icon = getToolIcon(tool.id);
          return (
            <a
              key={tool.id}
              href={tool.route}
              onMouseEnter={() => prefetchRoute(tool.route)}
              onFocus={() => prefetchRoute(tool.route)}
              onClick={(e) => {
                e.preventDefault();
                navigate(tool.route, tool.editorTab);
              }}
              className="group flex min-w-0 w-full items-center gap-3.5 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-blue-600 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-700 group-hover:bg-blue-50 dark:bg-slate-800 dark:text-blue-400">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                  {language === 'bn' ? tool.titleBn : tool.title}
                </h2>
                <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                  {language === 'bn' ? tool.descriptionBn : tool.description}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" />
            </a>
          );
        })}
      </div>
    </div>
  );
};
