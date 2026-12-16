import React, {useCallback, useEffect, useState} from 'react';
import {Clock, Download, Shield, Trash2} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import {formatBytes} from '../engine/compressionEngine';
import {getExtensionForFormat} from '../engine/encoders';
import {clearAllTemporaryHistory, deleteHistoryRecord, getTemporaryHistory} from '../engine/historyDb';
import {HistoryRecord, OutputFormat} from '../types/studio';
import {LazyImage} from '../components/LoadingPrimitives';

export const HistoryPage: React.FC = () => {
  const {t, privacyMode, setPrivacyMode} = useStudio();
  const [records, setRecords] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    const list = await getTemporaryHistory();
    setRecords(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const formatHoursLeft = (expiresAt: number) => {
    const mins = Math.max(0, Math.round((expiresAt - Date.now()) / 60000));
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return `${hrs}h ${rem}m`;
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.history.title}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">{t.history.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPrivacyMode(!privacyMode)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              privacyMode
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            {privacyMode ? t.utility.privacyOn : t.utility.privacyOff}
          </button>

          {records.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                await clearAllTemporaryHistory();
                setRecords([]);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-slate-900 dark:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t.history.clearAll}
            </button>
          )}
        </div>
      </div>

      {privacyMode && (
        <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          {t.history.privacyBanner}
        </div>
      )}

      {loading ? (
        <div className="mt-6 space-y-3" aria-busy="true" aria-label="Loading history">
          {[1, 2].map((i) => (
            <div key={i} className="h-16 rounded-xl border border-slate-200 bg-slate-100/80 dark:border-slate-800 dark:bg-slate-900/60" />
          ))}
        </div>
      ) : records.length === 0 ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          {t.history.empty}
        </div>
      ) : (
        <div className="mt-6 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {records.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {item.thumbnailDataUrl ? (
                  <LazyImage
                    src={item.thumbnailDataUrl}
                    alt={item.originalName}
                    wrapperClassName="h-12 w-12 shrink-0 rounded-lg border border-slate-200 dark:border-slate-700"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold uppercase text-slate-500 dark:bg-slate-800">
                    {item.format.split('/').pop()}
                  </div>
                )}

                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.originalName}</p>
                  <p className="mt-0.5 font-mono-tabular text-xs text-slate-500">
                    {item.tool} · {item.width}×{item.height} · {formatBytes(item.originalSize)} →{' '}
                    {formatBytes(item.outputSize)}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                    <Clock className="h-3 w-3" />
                    {t.history.expiresIn}: {formatHoursLeft(item.expiresAt)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {item.outputBlob && (
                  <button
                    type="button"
                    onClick={() => {
                      const ext = getExtensionForFormat(item.format as OutputFormat) || 'png';
                      const url = URL.createObjectURL(item.outputBlob!);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${item.originalName.replace(/\.[^.]+$/, '')}-export.${ext}`;
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      setTimeout(() => URL.revokeObjectURL(url), 3000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t.history.downloadAgain}
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await deleteHistoryRecord(item.id);
                    setRecords((prev) => prev.filter((x) => x.id !== item.id));
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:text-red-600 dark:border-slate-700 dark:text-slate-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.history.deleteItem}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const InfoPage: React.FC<{page: 'about' | 'privacy' | 'terms' | 'faq' | 'contact'}> = ({page}) => {
  const {language} = useStudio();
  const isBn = language === 'bn';

  const content: Record<typeof page, {title: string; points: Array<{label: string; text: string}>}> = {
    about: {
      title: isBn ? 'Pixel Studio সম্পর্কে' : 'About Pixel Studio',
      points: isBn
        ? [
            {label: '১০০% ফ্রি ও ওয়াটারমার্ক-মুক্ত', text: 'কোনো অ্যাকাউন্ট, পেমেন্ট বা সাবস্ক্রিপশন ছাড়াই সব টুল সবার জন্য উন্মুক্ত।'},
            {label: 'ডিভাইসেই সব প্রসেসিং', text: 'রিসাইজ, কমপ্রেস, ফ্রি ক্রপ, ব্যাকগ্রাউন্ড রিমুভ ও PDF কাজ সরাসরি ব্রাউজারে সম্পন্ন হয়।'},
            {label: 'অস্থায়ী হিস্ট্রি', text: 'সম্পাদিত কাজ কেবল আপনার ব্রাউজারে ২৪ ঘণ্টা পর্যন্ত সংরক্ষিত থাকে।'},
          ]
        : [
            {label: '100% Free & No Watermarks', text: 'Every tool is free to use without accounts or subscriptions.'},
            {label: 'Browser-Local Processing', text: 'Cropping, resizing, compression, PDF tools, and AI background removal run directly on your device.'},
            {label: 'Temporary Local History', text: 'Recent export history is stored in your browser's local storage for up to 24 hours unless Private Mode is on.'},
          ],
    },
    privacy: {
      title: isBn ? 'প্রাইভেসি নীতি' : 'Privacy Policy',
      points: isBn
        ? [
            {label: 'সার্ভারে ছবি আপলোড হয় না', text: 'আপনার কোনো ছবি বা ডকুমেন্ট স্থায়ীভাবে কোনো সার্ভারে সংরক্ষণ করা হয় না।'},
            {label: 'বিজ্ঞাপন ও তৃতীয় পক্ষের সেবা', text: 'ছবি সম্পাদনার জন্য অ্যাকাউন্ট প্রয়োজন হয় না এবং ফাইল স্থায়ী ক্লাউড স্টোরেজে আপলোড করা হয় না। বিজ্ঞাপন বা অ্যানালিটিক্স চালু করা হলে Google-এর মতো সেবা কুকি বা অনুরূপ প্রযুক্তি ব্যবহার করে বিজ্ঞাপন দেখাতে, পরিমাপ করতে বা প্রযোজ্য ক্ষেত্রে ব্যক্তিগতকরণ করতে পারে। সাইট ব্যবহারের আগে ব্রাউজার ও সম্মতি-সংক্রান্ত পছন্দ পর্যালোচনা করুন।'},
            {label: 'প্রাইভেট মোড', text: 'চাইলে প্রাইভেট মোড চালু করে ব্রাউজারে অস্থায়ী হিস্ট্রি সংরক্ষণ বন্ধ রাখতে পারবেন।'},
          ]
        : [
            {label: 'Zero Server Uploads', text: 'Your photos and documents are processed on your device and are not uploaded to Pixel Studio servers or stored in cloud storage.'},
            {label: 'Advertising and Third-Party Services', text: 'The image editor does not require an account and does not upload files to permanent cloud storage. If advertising or analytics services are enabled, providers such as Google may use cookies or similar technologies to deliver, measure, and personalize ads where permitted. Review your browser and consent choices before using the site.'},
            {label: 'Private Mode Switch', text: 'Turn on Private Mode anytime to pause 24-hour local browser history.'},
          ],
    },
    terms: {
      title: isBn ? 'ব্যবহারের শর্তাবলী' : 'Terms of Use',
      points: isBn
        ? [
            {label: 'ব্যক্তিগত ও ব্যবসায়িক ব্যবহার', text: 'ব্যক্তিগত, শিক্ষামূলক বা বাণিজ্যিক কাজে কোনো ওয়াটারমার্ক ছাড়াই ফাইল ব্যবহার করা যাবে।'},
            {label: 'পাসপোর্ট মাপ', text: 'দেশভিত্তিক পাসপোর্ট মাপ সরকারি নির্দেশিকা অনুযায়ী দেওয়া হলেও চূড়ান্ত অনুমোদন সংশ্লিষ্ট কর্তৃপক্ষের ওপর নির্ভরশীল।'},
          ]
        : [
            {label: 'Free Personal & Commercial Use', text: 'Exported files include no watermarks and may be used freely.'},
            {label: 'Passport Guidelines', text: 'Preset dimensions follow public agency specs; final acceptance rests with the issuing authority.'},
          ],
    },
    faq: {
      title: isBn ? 'সাধারণ প্রশ্ন' : 'FAQ',
      points: isBn
        ? [
            {label: 'ছবি ৫০ বা ১০০ KB-তে কমপ্রেস করতে কী করবো?', text: 'কমপ্রেস ট্যাব থেকে Target KB বেছে নিয়ে ফরম্যাট JPG বা WebP নির্বাচন করুন।' },
            {label: 'অফলাইনে কি কাজ করে?', text: 'অ্যাপ ও প্রয়োজনীয় ফাইল ক্যাশ হলে এডিটিং, ক্রপ, রিসাইজ, কমপ্রেস এবং PDF টুল অফলাইনে কাজ করতে পারে। AI Background Removal ও OCR-এর মডেল বা ভাষার ডেটা ডাউনলোড করতে ইন্টারনেট লাগতে পারে।'},
            {label: 'অস্থায়ী হিস্ট্রি কীভাবে মুছবো?', text: 'হিস্ট্রি পেজ থেকে "সব মুছুন" বাটনে ক্লিক করলেই সব রেকর্ড সঙ্গে সঙ্গে মুছে যাবে।'},
          ]
        : [
            {label: 'How do I compress to 50 KB or 100 KB?', text: 'Select Target KB in the Compress tab and use JPG or WebP for smallest file sizes.'},
            {label: 'Does it work offline?', text: 'Core editing, crop, resize, compression and PDF tools can work offline after the app and PDF worker have been cached. AI background removal and OCR may need an internet connection to download their models or language data.'},
            {label: 'How do I clear history?', text: 'Open History and click Clear All, or wait 24 hours for automatic removal.'},
          ],
    },
    contact: {
      title: isBn ? 'যোগাযোগ ও সহায়তা' : 'Contact & Help',
      points: isBn
        ? [
            {label: 'ছবি খুলতে সমস্যা হলে', text: 'ছবি ৫০ MB-এর কম এবং ১২,০০০ পিক্সেলের ভেতর আছে কিনা নিশ্চিত করুন।'},
            {label: 'iPhone HEIC ছবি', text: 'iPhone-এর ছবি সরাসরি না খুললে গ্যালারি থেকে JPG/PNG হিসেবে শেয়ার করে আপলোড করুন।'},
          ]
        : [
            {label: 'Image won’t load?', text: 'Verify the file is valid and under 50 MB / 12,000 px.'},
            {label: 'iPhone HEIC files', text: 'If your browser lacks HEIC decoding, export as JPG/PNG from your photo gallery first.'},
          ],
    },
  };

  const active = content[page];

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
        {active.title}
      </h1>
      <div className="mt-6 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        {active.points.map((item) => (
          <div key={item.label} className="p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{item.label}</h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">{item.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
