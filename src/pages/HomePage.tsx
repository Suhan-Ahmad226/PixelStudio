import React, {useMemo, useState} from 'react';
import {
  ArrowRight,
  Crop,
  Eraser,
  FileText,
  Gauge,
  IdCard,
  Layers,
  Maximize2,
  RefreshCw,
  ScanText,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
} from 'lucide-react';
import {HERO_SHOWCASE_IMAGE, TOOL_CATALOGUE, ToolDefinition} from '../data/presets';
import {useStudio} from '../context/StudioContext';
import {ToolId} from '../types/studio';
import {LazyImage} from '../components/LoadingPrimitives';
import {UploadDropzone} from '../components/UploadDropzone';
import {AdUnit} from '../components/ads/AdUnit';

export function getToolIcon(id: ToolId) {
  switch (id) {
    case 'background-remover':
    case 'background-changer':
      return Eraser;
    case 'image-compressor':
      return Gauge;
    case 'image-resizer':
      return Maximize2;
    case 'image-converter':
      return RefreshCw;
    case 'photo-editor':
      return Sliders;
    case 'image-enhancer':
      return Sparkles;
    case 'passport-photo-maker':
      return IdCard;
    case 'bulk-processor':
      return Layers;
    case 'social-media-maker':
      return Crop;
    case 'image-to-pdf':
    case 'pdf-to-image':
      return FileText;
    case 'ocr':
      return ScanText;
    default:
      return ShieldCheck;
  }
}

export const HomePage: React.FC = () => {
  const {t, language, navigate} = useStudio();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | ToolDefinition['category']>('all');

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return TOOL_CATALOGUE.filter((tool) => {
      const catOk = activeCategory === 'all' || tool.category === activeCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        tool.title.toLowerCase().includes(q) ||
        tool.titleBn.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.descriptionBn.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, searchQuery]);

  const categories: Array<{id: 'all' | ToolDefinition['category']; label: string; labelBn: string}> = [
    {id: 'all', label: 'All', labelBn: 'সব'},
    {id: 'background', label: 'Background', labelBn: 'ব্যাকগ্রাউন্ড'},
    {id: 'optimize', label: 'Compress & Resize', labelBn: 'কমপ্রেস ও রিসাইজ'},
    {id: 'create', label: 'Crop & Passport', labelBn: 'ক্রপ ও পাসপোর্ট'},
    {id: 'convert', label: 'Convert & PDF', labelBn: 'কনভার্ট ও PDF'},
    {id: 'utilities', label: 'Utilities', labelBn: 'ইউটিলিটি'},
  ];

  return (
    <div>
      {/* Clean Hero Section */}
      <section className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
          <div className="grid items-stretch gap-8 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-7">
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                {t.hero.eyebrow}
              </p>
              <h1
                className="mt-2.5 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-white"
                style={{textWrap: 'balance'}}
              >
                {t.hero.title}
              </h1>
              <p className="mt-3 max-w-xl text-sm sm:text-base text-slate-600 dark:text-slate-300">
                {t.hero.subtitle}
              </p>

              <div className="mt-6">
                <UploadDropzone targetRoute="/tools/photo-editor" />
              </div>
            </div>

            {/* Clean Right Showcase Column (No nested card-in-card clutter) */}
            <div className="flex flex-col justify-between gap-4 lg:col-span-5">
              <div className="relative flex-1 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900">
                <LazyImage
                  src={HERO_SHOWCASE_IMAGE}
                  alt="BGPic online image editing workspace preview"
                  wrapperClassName="h-56 w-full sm:h-64 lg:h-full"
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <a
                  href="/tools/background-remover"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/tools/background-remover', 'background');
                  }}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:border-blue-600 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500"
                >
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {language === 'bn' ? 'ব্যাকগ্রাউন্ড রিমুভ' : 'Remove Background'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
                </a>

                <a
                  href="/tools/photo-editor"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/tools/photo-editor', 'crop');
                  }}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:border-blue-600 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500"
                >
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {language === 'bn' ? 'ফ্রি ক্রপ ও এডিট' : 'Free Crop & Edit'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Single Unified, Clean Tools Directory */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t.sections.allTools}
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {t.sections.allToolsSub}
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label={t.sections.searchPlaceholder}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.sections.searchPlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Clean Segmented Filter Tabs */}
        <div className="mt-5 flex overflow-x-auto gap-1.5 rounded-xl bg-slate-100 p-1.5 dark:bg-slate-900">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeCategory === cat.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {language === 'bn' ? cat.labelBn : cat.label}
            </button>
          ))}
        </div>

        {/* Organized Responsive Tool Cards */}
        <div className="mt-6 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredTools.map((tool) => {
            const Icon = getToolIcon(tool.id);
            return (
              <a
                key={tool.id}
                href={tool.route}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(tool.route, tool.editorTab);
                }}
                className="group flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-blue-600 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-blue-700 transition-colors group-hover:bg-blue-50 dark:bg-slate-800 dark:text-blue-400">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {language === 'bn' ? tool.titleBn : tool.title}
                  </h3>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {language === 'bn' ? tool.descriptionBn : tool.description}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" />
              </a>
            );
          })}
        </div>

        {filteredTools.length === 0 && (
          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            {language === 'bn' ? 'কোনো টুল পাওয়া যায়নি।' : 'No matching tools found.'}
          </div>
        )}

        <AdUnit slotKey="home" minHeight={100} className="mt-10" />
      </section>

      {/* Clean Minimal Trust Bar */}
      <section className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:grid-cols-3 sm:px-6 lg:px-8">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {language === 'bn' ? '১০০% ফ্রি ও ওয়াটারমার্ক-মুক্ত' : '100% Free & No Watermarks'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {language === 'bn' ? 'কোনো লগইন বা সাবস্ক্রিপশন ছাড়াই সব টুল।' : 'Every tool open with zero sign-up.'}
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {language === 'bn' ? 'ডিভাইসেই সব প্রসেসিং' : 'Browser-Local Privacy'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {language === 'bn' ? 'আপনার ছবি কখনোই সার্ভারে যায় না।' : 'Images never leave your device.'}
            </p>
          </div>
          <div className="flex items-center justify-between sm:justify-end">
            <a
              href="/faq"
              onClick={(e) => {
                e.preventDefault();
                navigate('/faq');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              {t.sections.faqTitle}
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};
