import React, {useCallback, useEffect, useState} from 'react';
import {Clock, Download, Shield, Trash2} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import {formatBytes} from '../engine/compressionEngine';
import {getExtensionForFormat} from '../engine/encoders';
import {clearAllTemporaryHistory, deleteHistoryRecord, getTemporaryHistory} from '../engine/historyDb';
import {HistoryRecord, OutputFormat} from '../types/studio';
import {LazyImage} from '../components/LoadingPrimitives';
import {Breadcrumbs} from '../components/Breadcrumbs';
import {AdUnit} from '../components/ads/AdUnit';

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
  const {language, navigate, t} = useStudio();
  const isBn = language === 'bn';

  type Section = {title: string; paragraphs?: string[]; bullets?: string[]};
  type PageContent = {title: string; intro: string; sections: Section[]};
  const content: Record<typeof page, PageContent> = {
    about: isBn ? {
      title: 'BGPic সম্পর্কে',
      intro: 'BGPic হলো বাংলাদেশ ও বিশ্বের ব্যবহারকারীদের জন্য তৈরি ব্রাউজারভিত্তিক ফ্রি অনলাইন ইমেজ ও ডকুমেন্ট টুলের একটি ওয়ার্কস্পেস। সাধারণ ছবি সম্পাদনা, ব্যাকগ্রাউন্ড রিমুভ, রিসাইজ, নির্দিষ্ট KB-তে কমপ্রেস, ফরম্যাট পরিবর্তন, পাসপোর্ট সাইজ ছবি এবং PDF রূপান্তর সহজে করার জন্য এটি তৈরি করা হয়েছে।',
      sections: [
        {title:'আমাদের উদ্দেশ্য ও মিশন', paragraphs:['দৈনন্দিন ছবি ও ডকুমেন্ট সম্পাদনার কাজ যেন কোনো ডেস্কটপ সফটওয়্যার ইনস্টল, অ্যাকাউন্ট তৈরি বা পেইড সাবস্ক্রিপশন ছাড়াই করা যায়, সেটিই BGPic-এর মূল মিশন। ইন্টারফেসটি বাংলা ও ইংরেজি দুই ভাষাতেই সহজ রাখা হয়েছে, যাতে নতুন ব্যবহারকারী থেকে শুরু করে পেশাদার সবাই দ্রুত কাজ শেষ করতে পারেন।']},
        {title:'কারা ব্যবহার করতে পারেন', bullets:['শিক্ষার্থী ও চাকরির আবেদনকারী: অনলাইন ফর্মের জন্য নির্দিষ্ট KB সাইজে ছবি কমপ্রেস ও পাসপোর্ট/ভিসা ছবির মাপ তৈরি করতে।','ই-কমার্স বিক্রেতা ও ডিজাইনার: প্রোডাক্টের ব্যাকগ্রাউন্ড সরাতে, সাদা বা কাস্টম ব্যাকগ্রাউন্ড যোগ করতে এবং একসাথে অনেক ছবি ব্যাচে প্রসেস করতে।','সাধারণ ব্যবহারকারী ও ডেভেলপার: ছবি থেকে PDF তৈরি, PDF থেকে JPG, ছবি থেকে লেখা (OCR), EXIF লোকেশন তথ্য মোছা ও QR/Favicon ইউটিলিটি ব্যবহার করতে।']},
        {title:'মূল টুলস ও ফিচার', bullets:['ছবির ব্যাকগ্রাউন্ড রিমুভ ও ব্যাকগ্রাউন্ড পরিবর্তন।','পিক্সেল, শতাংশ, সেমি বা ইঞ্চি অনুযায়ী রিসাইজ এবং নির্দিষ্ট KB লক্ষ্যে কমপ্রেশন।','JPG, PNG, WebP ও AVIF ফরম্যাটে কনভার্ট ও কোয়ালিটি এনহ্যান্সমেন্ট।','দেশভিত্তিক পাসপোর্ট/ভিসা ছবির মাপ এবং A4 প্রিন্ট শিট তৈরি।','ছবি থেকে PDF, PDF পৃষ্ঠা থেকে ছবি, OCR টেক্সট রিডার ও EXIF প্রাইভেসি ক্লিনার।']},
        {title:'সবার জন্য ফ্রি ব্যবহারের অঙ্গীকার', paragraphs:['BGPic-এর সব মূল ইমেজ এডিটিং টুল কোনো লগইন বা ওয়াটারমার্ক ছাড়াই বিনামূল্যে ব্যবহারের জন্য উন্মুক্ত। ডিভাইসের RAM, ব্রাউজার ও ফাইলের আকার অনুযায়ী প্রসেসিংয়ের গতি ভিন্ন হতে পারে।']},
        {title:'বিশ্বাসযোগ্যতা ও দায়িত্ব', paragraphs:['সরকারি আবেদন, পাসপোর্ট, ভিসা বা চাকরির ফর্মে ছবি জমা দেওয়ার আগে সংশ্লিষ্ট কর্তৃপক্ষের সর্বশেষ নির্দেশনা যাচাই করুন। Export করা ফাইল ব্যবহারের অধিকার এবং তাতে থাকা তথ্যের দায়িত্ব ব্যবহারকারীর।']},
      ],
    } : {
      title: 'About BGPic',
      intro: 'BGPic is a free browser-based workspace for everyday image and document tasks, built for users in Bangladesh and worldwide. It brings background removal, resizing, target-KB compression, format conversion, passport photo preparation, PDF utilities, and OCR into one accessible studio.',
      sections: [
        {title:'Our purpose and mission', paragraphs:['BGPic’s mission is to make essential image editing fast, privacy-conscious, and accessible without requiring desktop software installations, user accounts, or paid subscriptions. Bilingual English and Bengali support helps both first-time visitors and experienced creators finish tasks quickly.']},
        {title:'Who can use BGPic', bullets:['Students and job applicants preparing exact-KB photos, signatures, and passport or visa photo layouts for online forms.','E-commerce sellers and content creators removing backgrounds, preparing social media dimensions, and optimizing product photos in batches.','Everyday users and developers converting images and PDFs, extracting text with OCR, stripping EXIF location metadata, and generating QR or favicon packs.']},
        {title:'Main tools and features', bullets:['AI background removal and solid, gradient, or custom image background replacement.','Image resizing by pixels, percentage, or print units and compression toward target KB sizes.','Format conversion across JPG, PNG, WebP, and AVIF alongside photo adjustments and upscaling.','Country-specific passport photo presets with printable A4 sheets and bulk ZIP processing.','Image-to-PDF, PDF-to-JPG, OCR text extraction, EXIF metadata cleaner, and color/QR utilities.']},
        {title:'Free usage commitment', paragraphs:['All core BGPic editing tools are free to use without sign-up or watermarks. Processing runs locally in supported browsers; speed and results vary by device memory, browser capability, and source file size.']},
        {title:'Accuracy and user responsibility', paragraphs:['Before submitting an image for a passport, visa, government, or employment application, verify the latest requirements with the issuing authority. You remain responsible for having legal rights to edit and share your files.']},
      ],
    },
    privacy: isBn ? {
      title: 'প্রাইভেসি নীতি',
      intro: 'এই প্রাইভেসি নীতিতে BGPic ব্যবহার করার সময় অস্থায়ী ছবি প্রসেসিং, ব্রাউজার স্টোরেজ, কুকিজ, IP ও ডিভাইস তথ্য, Google Analytics এবং Google AdSense বিজ্ঞাপন কীভাবে পরিচালিত হয় তা স্পষ্টভাবে ব্যাখ্যা করা হয়েছে।',
      sections: [
        {title:'১. অস্থায়ী ছবি ও ডকুমেন্ট প্রসেসিং', paragraphs:['BGPic-এর অধিকাংশ ইমেজ এডিটিং, ক্রপ, রিসাইজ, কমপ্রেশন এবং ব্যাকগ্রাউন্ড রিমুভাল কাজ সরাসরি আপনার ব্রাউজার মেমোরিতে অস্থায়ীভাবে সম্পন্ন হয়। সাধারণ এডিটিংয়ের জন্য আপনার ছবি স্থায়ীভাবে BGPic-এর কোনো সার্ভারে আপলোড বা সংরক্ষণ করা হয় না।','কিছু ঐচ্ছিক ফিচার (যেমন প্রথমবার OCR ভাষার ডেটা বা AI মডেল অ্যাসেট লোড করা) প্রয়োজনীয় রিসোর্স ডাউনলোড করতে পারে। কোনো ফিচার যদি তৃতীয় পক্ষের সেবা ব্যবহার করে, তবে সেই প্রদানকারীর নিজস্ব নীতি প্রযোজ্য হবে।']},
        {title:'২. অস্থায়ী ব্রাউজার হিস্ট্রি ও তথ্য সংরক্ষণ (Data Retention)', paragraphs:['সাম্প্রতিক কাজের হিস্ট্রি কেবল আপনার নিজের ডিভাইসের IndexedDB-তে অস্থায়ীভাবে সংরক্ষিত হতে পারে। এই লোকাল হিস্ট্রি সর্বোচ্চ ২৪ ঘণ্টা বা সর্বোচ্চ ২০টি রেকর্ড পর্যন্ত থাকে এবং এরপর স্বয়ংক্রিয়ভাবে মুছে যায়।','Private Mode চালু করলে কোনো নতুন হিস্ট্রি সংরক্ষিত হয় না। আপনি যেকোনো সময় History পেজ থেকে অথবা ব্রাউজারের সাইট ডেটা ক্লিয়ার করে সব রেকর্ড মুছে ফেলতে পারবেন।']},
        {title:'৩. কুকিজ, Local Storage, IP ঠিকানা ও ডিভাইস তথ্য', paragraphs:['থিম, ভাষা এবং প্রাইভেসি মোডের মতো পছন্দ আপনার ব্রাউজারের local storage-এ রাখা হয়। সাইটের প্রয়োজনীয় কার্যকারিতা, নিরাপত্তা, পারফরম্যান্স পরিমাপ এবং বিজ্ঞাপনের জন্য কুকিজ বা অনুরূপ প্রযুক্তি ব্যবহৃত হতে পারে।','ওয়েব হোস্টিং (Vercel), পারফরম্যান্স অ্যানালিটিক্স এবং বিজ্ঞাপন প্রদানকারী নেটওয়ার্ক অনুরোধ প্রক্রিয়া করার সময় স্ট্যান্ডার্ড প্রযুক্তিগত লগ—যেমন IP ঠিকানা, ব্রাউজারের ধরন, ডিভাইস, স্ক্রিন মাপ এবং ভিজিট করা পৃষ্ঠা—সংগ্রহ করতে পারে।']},
        {title:'৪. Google Analytics ও পারফরম্যান্স পরিমাপ', paragraphs:['সাইটে Vercel Analytics, Speed Insights এবং কনফিগার করা থাকলে Google Analytics 4 (GA4) ব্যবহার করে পেজ ভিজিট ও ওয়েব পারফরম্যান্স পরিমাপ করা হয়। Google Analytics ব্যবহারকারীর ভিজিট প্যাটার্ন বুঝতে কুকিজ বা অ্যানালিটিক্স আইডেন্টিফায়ার ব্যবহার করতে পারে। আপনি ব্রাউজার কুকি সেটিংস বা Google Analytics Opt-out অ্যাড-অনের মাধ্যমে এটি নিয়ন্ত্রণ করতে পারেন।']},
        {title:'৫. Google AdSense, বিজ্ঞাপন কুকিজ ও তৃতীয় পক্ষের অংশীদার', paragraphs:['সাইটে Google AdSense অনুমোদিত ও সক্রিয় হলে, Google এবং তার তৃতীয় পক্ষের বিজ্ঞাপন অংশীদাররা এই ওয়েবসাইট বা অন্য ওয়েবসাইটে আপনার পূর্ববর্তী ভিজিটের ওপর ভিত্তি করে বিজ্ঞাপন দেখানোর জন্য কুকিজ ও অনুরূপ প্রযুক্তি ব্যবহার করতে পারে।','বিজ্ঞাপন কুকিজ ব্যবহার করে Google ও তার অংশীদাররা ব্যক্তিগতকৃত বা অ-ব্যক্তিগতকৃত বিজ্ঞাপন প্রদর্শন, ফ্রিকোয়েন্সি সীমাবদ্ধতা এবং পারফরম্যান্স পরিমাপ করতে পারে। EEA, UK এবং Switzerland-এর দর্শকদের কাছে ব্যক্তিগতকৃত বিজ্ঞাপন দেখানোর আগে IAB TCF সমন্বিত Google-certified Consent Management Platform (CMP) সক্রিয় থাকা প্রয়োজন এবং ব্যক্তিগতকৃত বিজ্ঞাপন চালুর আগে সেটি কনফিগার করতে হবে।','Google কীভাবে অংশীদার সাইট ও অ্যাপ থেকে পাওয়া তথ্য ব্যবহার করে, তা নিচের Google-এর অফিসিয়াল লিংকে বিস্তারিত পড়তে পারেন। BGPic বিজ্ঞাপনদাতাদের কাছে আপনার ব্যক্তিগত তথ্য বিক্রি করে না।']},
        {title:'৬. ব্যবহারকারীর অধিকার ও পছন্দ নিয়ন্ত্রণ', bullets:['আপনি Google Ads Settings ভিজিট করে ব্যক্তিগতকৃত বিজ্ঞাপন বন্ধ বা নিয়ন্ত্রণ করতে পারেন।','AboutAds Choices ও আপনার ব্রাউজারের কুকি সেটিংসের মাধ্যমে তৃতীয় পক্ষের বিজ্ঞাপন কুকিজ পরিচালনা করতে পারেন।','প্রযোজ্য গোপনীয়তা আইন (যেমন GDPR/UK GDPR) অনুযায়ী প্রাসঙ্গিক ক্ষেত্রে সম্মতি প্রত্যাহার, ডেটা অ্যাক্সেস বা মুছে ফেলার অধিকার প্রয়োগ করতে পারেন।']},
        {title:'৭. শিশুদের গোপনীয়তা ও নিরাপত্তা', paragraphs:['BGPic সাধারণ দর্শকদের জন্য তৈরি। অভিভাবকের সম্মতি ছাড়া শিশুদের কোনো ব্যক্তিগত তথ্য প্রদান করা উচিত নয়। কোনো অনলাইন সেবাই শতভাগ নিরাপত্তা নিশ্চিত করতে পারে না; সংবেদনশীল নথি প্রক্রিয়ার সময় নিজের ডিভাইস ও ব্রাউজার এক্সটেনশন নিরাপদ রাখুন।']},
        {title:'৮. যোগাযোগ ও নীতির পরিবর্তন', paragraphs:['ফিচার, আইন বা বিজ্ঞাপন ও অ্যানালিটিক্স সেবার পরিবর্তনের সাথে এই নীতি হালনাগাদ হতে পারে। গোপনীয়তা-সংক্রান্ত যেকোনো প্রশ্নের জন্য আমাদের Contact পেজে দেওয়া যোগাযোগপথে যোগাযোগ করুন।']},
      ],
    } : {
      title: 'Privacy Policy',
      intro: 'This Privacy Policy explains how BGPic handles temporary image processing, browser storage, cookies, IP addresses and device information, analytics, and Google AdSense advertising.',
      sections: [
        {title:'1. Temporary image processing and upload behavior', paragraphs:['Most image editing, background removal, cropping, resizing, and compression tasks in BGPic run temporarily inside your browser memory on your own device. Standard editing does not permanently upload or store your personal photos on BGPic servers.','Some tools may fetch required open-source model weights or OCR language files into your browser cache. If an optional feature interacts with a third-party service, that provider’s own privacy terms apply.']},
        {title:'2. Data retention and temporary browser history', paragraphs:['Recent edit summaries may be stored locally on your device using IndexedDB for convenience. Local history automatically expires after 24 hours and is capped at 20 records.','Enabling Private Mode stops new history records from being saved. You can delete individual items or clear all records anytime from the History page or via browser site settings.']},
        {title:'3. Cookies, local storage, IP addresses, and device data', paragraphs:['Interface preferences such as theme, language, and Private Mode are saved in browser local storage. Cookies or similar technologies may be used by hosting, security, analytics, and advertising providers.','When you access the website, standard network and server logs—such as IP addresses, browser user-agent, device type, approximate region, and requested URLs—may be processed by Vercel hosting infrastructure and enabled third-party providers for delivery, security, and abuse prevention.']},
        {title:'4. Google Analytics and performance measurement', paragraphs:['BGPic uses Vercel Analytics and Speed Insights to monitor technical reliability and Core Web Vitals, and supports Google Analytics 4 (GA4) when configured with a Measurement ID. When GA4 is active, it uses cookies or similar identifiers to measure aggregate page views and navigation trends on the site.']},
        {title:'5. Google AdSense, advertising cookies, and third-party partners', paragraphs:['When Google AdSense is enabled and approved, third-party vendors, including Google, use cookies to serve ads based on a user’s prior visits to this website or other websites on the internet.','Google’s use of advertising cookies enables it and its partners to serve ads to users based on their visit to BGPic and/or other sites on the internet, including personalized or non-personalized ads depending on region and consent choices. For visitors in the EEA, UK, and Switzerland, personalized ads require consent collected through a Google-certified Consent Management Platform (CMP) integrated with the IAB Transparency and Consent Framework (TCF).','BGPic does not sell personal information to advertisers. Review Google’s official documentation below on how Google uses information from sites or apps that use its services.']},
        {title:'6. Your privacy rights and ad choices', bullets:['Opt out of personalized advertising by visiting Google Ads Settings (adssettings.google.com).','Manage participating third-party advertising cookies at aboutads.info/choices or through your browser cookie controls.','Where applicable under regional data protection laws (such as GDPR/UK GDPR), withdraw consent or request information via our Contact page.']},
        {title:'7. Children and security', paragraphs:['BGPic is intended for general audiences and does not knowingly collect personal information from children. While local browser processing reduces server-side exposure, no internet transmission or device environment can be guaranteed 100% secure.']},
        {title:'8. Policy updates and contact information', paragraphs:['We may update this Privacy Policy as features, regulations, or third-party integrations change. For privacy questions or support requests, please reach out through the Contact page.']},
      ],
    },
    terms: isBn ? {
      title: 'ব্যবহারের শর্তাবলী',
      intro: 'BGPic ব্যবহার করার মাধ্যমে আপনি নিচের শর্তগুলো মেনে চলতে সম্মত হচ্ছেন। কোনো শর্তে সম্মত না হলে সংশ্লিষ্ট সেবা ব্যবহার বন্ধ রাখুন।',
      sections: [
        {title:'১. গ্রহণযোগ্য ব্যবহার ও নিষিদ্ধ কার্যক্রম', paragraphs:['BGPic ব্যক্তিগত, শিক্ষামূলক এবং বৈধ বাণিজ্যিক কাজে বিনামূল্যে ব্যবহার করা যায়। অবৈধ কনটেন্ট প্রক্রিয়াকরণ, স্বয়ংক্রিয় স্ক্র্যাপিং, স্প্যাম, বিজ্ঞাপনে কৃত্রিম ক্লিক বা ইম্প্রেশন তৈরি, ক্ষতিকর কোড ছড়ানো এবং সাইটের অবকাঠামো ব্যাহত করা সম্পূর্ণ নিষিদ্ধ।']},
        {title:'২. ছবির মালিকানা ও কপিরাইট', paragraphs:['আপনি যে ছবি, PDF, লেখা বা অন্য ফাইল প্রক্রিয়া করেন তার সম্পূর্ণ মালিকানা আপনার বা বৈধ অধিকারধারীর কাছেই থাকে। BGPic আপনার ছবির কোনো মালিকানা দাবি করে না। অন্যের কপিরাইট, ট্রেডমার্ক বা গোপনীয়তা লঙ্ঘন করে এমন কনটেন্ট ব্যবহার করবেন না।']},
        {title:'৩. ব্যবহারকারীর দায়িত্ব', bullets:['ফাইল ব্যবহারের প্রয়োজনীয় অনুমতি ও অধিকার নিশ্চিত করা।','ডাউনলোড করা ফাইলের গুণমান, মাত্রা, ফরম্যাট ও বিষয়বস্তু যাচাই করা।','পাসপোর্ট, ভিসা, সরকারি বা চাকরির আবেদনের ক্ষেত্রে সংশ্লিষ্ট কর্তৃপক্ষের সর্বশেষ নিয়ম যাচাই করা।','গুরুত্বপূর্ণ মূল ছবির একটি ব্যাকআপ সংরক্ষণ করা।']},
        {title:'৪. সেবার প্রাপ্যতা ও ফলাফলের নিশ্চয়তা নেই', paragraphs:['ইমেজ প্রসেসিং, OCR, ব্যাকগ্রাউন্ড রিমুভাল, কমপ্রেশন ও এনহ্যান্সমেন্ট ফলাফল ফাইলের মান এবং ডিভাইসের সক্ষমতার ওপর নির্ভর করে। সেবা বা ফিচার যেকোনো সময় রক্ষণাবেক্ষণ বা প্রযুক্তিগত কারণে পরিবর্তিত বা সাময়িকভাবে বন্ধ হতে পারে।']},
        {title:'৫. তৃতীয় পক্ষের সেবা, বিজ্ঞাপন ও দায়ের সীমা', paragraphs:['তৃতীয় পক্ষের সেবা, অ্যানালিটিক্স ও বিজ্ঞাপন তাদের নিজস্ব নীতি দ্বারা পরিচালিত। প্রযোজ্য আইনের অনুমোদিত সীমার মধ্যে BGPic কোনো পরোক্ষ, আকস্মিক বা ফলস্বরূপ ক্ষতির দায় গ্রহণ করে না।']},
      ],
    } : {
      title: 'Terms and Conditions',
      intro: 'By accessing or using BGPic, you agree to these Terms and Conditions. If you do not agree, please discontinue using the website.',
      sections: [
        {title:'1. Acceptable use and prohibited activities', paragraphs:['BGPic is provided free of charge for lawful personal, educational, and commercial workflows. You must not misuse the service, violate applicable laws, automate abusive traffic, distribute malware, bypass security limits, or generate artificial ad clicks or impressions.']},
        {title:'2. Image ownership and intellectual property', paragraphs:['You or the respective rights holder retain full ownership of all images, PDFs, and text you process in BGPic. BGPic claims no ownership over your files. You must not process material that infringes copyright, trademarks, privacy, or publicity rights.']},
        {title:'3. User responsibilities', bullets:['Ensure you have legal rights and permission to edit and export every file you open.','Inspect the quality, pixel dimensions, file format, and accuracy of every exported result before use.','Verify official requirements directly with passport offices, embassies, or portals before submitting ID photos.','Maintain backups of important original files.']},
        {title:'4. Service availability and no guarantees', paragraphs:['Tools are provided on an "as is" and "as available" basis. Output quality for OCR, compression, upscaling, and background removal depends on source media and device resources. Features or file limits may change or experience downtime without prior notice.']},
        {title:'5. Third-party services and limitation of liability', paragraphs:['Third-party analytics, libraries, and advertising partners operate under their own terms and policies. To the fullest extent permitted by law, BGPic is not liable for indirect, incidental, special, or consequential damages arising from use of the site.']},
      ],
    },
    faq: isBn ? {
      title: 'সাধারণ জিজ্ঞাসা',
      intro: 'BGPic-এর টুল, ফাইল প্রসেসিং, প্রাইভেসি, কুকিজ এবং সাধারণ সমস্যার উত্তর এখানে দেওয়া হয়েছে।',
      sections: [
        {title:'BGPic ব্যবহার করতে কি অ্যাকাউন্ট লাগে?', paragraphs:['না। কোনো অ্যাকাউন্ট বা সাবস্ক্রিপশন ছাড়াই Tools পেজ থেকে টুল খুলে ফাইল যোগ করে কাজ শুরু করতে পারবেন।']},
        {title:'আমার ছবি কি সার্ভারে সংরক্ষিত হয়?', paragraphs:['না। সাধারণ এডিটিং, ব্যাকগ্রাউন্ড রিমুভ, ক্রপ, রিসাইজ এবং কমপ্রেশন সরাসরি আপনার ব্রাউজারে সম্পন্ন হয়। কেবল আপনার ব্রাউজারে ২৪ ঘণ্টার জন্য অস্থায়ী হিস্ট্রি থাকতে পারে, যা Private Mode চালু করে বন্ধ রাখা যায়।']},
        {title:'সাধারণ ইমেজ ফাইলের সীমা কত?', paragraphs:['সাধারণ সীমা প্রতি ফাইলে ৫০ MB, প্রতিটি মাত্রায় সর্বোচ্চ ১২,০০০ পিক্সেল এবং মোট ৩২ মেগাপিক্সেল। নির্দিষ্ট টুলে আরও কম সীমা থাকতে পারে।']},
        {title:'Bulk ও PDF টুলের সীমা কত?', paragraphs:['Bulk processing-এ সর্বোচ্চ ৫০টি ফাইল এবং মোট ১০০ MB। PDF-to-image-এ সর্বোচ্চ ৩০ পৃষ্ঠা এবং ১০০ MB ইনপুট/আউটপুট সীমা প্রযোজ্য।']},
        {title:'ছবি নির্দিষ্ট KB-তে কমপ্রেস না হওয়ার কারণ কী?', paragraphs:['ফাইল সাইজ ছবির মাত্রা, ফরম্যাট ও জটিলতার ওপর নির্ভর করে। JPG বা WebP চেষ্টা করুন, অথবা ছবির মাত্রা কমিয়ে আবার প্রসেস করুন।']},
        {title:'EXIF ও GPS লোকেশন তথ্য কীভাবে মুছব?', paragraphs:['Image Metadata Viewer টুলে ছবি আপলোড করে "Strip All EXIF & Download Clean Image" বাটনে ক্লিক করলে ক্যামেরা ও GPS তথ্য ছাড়া নতুন ছবি ডাউনলোড হবে।']},
      ],
    } : {
      title: 'Frequently Asked Questions',
      intro: 'Find practical answers about using BGPic tools, local browser processing, privacy, limits, and troubleshooting.',
      sections: [
        {title:'Do I need an account to use BGPic?', paragraphs:['No account, login, or paid subscription is required. Open any tool from the Tools directory, select your file, and export your image without watermarks.']},
        {title:'Are my photos uploaded or stored on a server?', paragraphs:['Ordinary image editing, background removal, resizing, compression, and PDF/OCR tools run temporarily inside your browser. Local editing history stays only on your device for up to 24 hours and can be disabled with Private Mode.']},
        {title:'What are the general image processing limits?', paragraphs:['The general image validation limit is 50 MB per file, 12,000 pixels per dimension, and 32 megapixels total. Individual tools may enforce stricter limits for browser stability.']},
        {title:'What are the bulk processing and PDF limits?', paragraphs:['Bulk processing supports up to 50 files and 100 MB total per batch. PDF-to-image processing supports up to 30 pages and 100 MB input/output.']},
        {title:'Why might an image not reach the exact target KB size?', paragraphs:['Achievable size depends on pixel dimensions, format, and image detail. Try JPG or WebP for photographs, or reduce width and height before targeting strict sizes like 20 KB or 50 KB.']},
        {title:'How do I remove GPS location and camera EXIF data?', paragraphs:['Open the Image Metadata Viewer tool, upload your photo to inspect embedded tags, and click Strip All EXIF & Download Clean Image to save a clean copy.']},
      ],
    },
    contact: isBn ? {
      title: 'যোগাযোগ ও সহায়তা',
      intro: 'কোনো টুলে সমস্যা, ভুল ফলাফল, প্রাইভেসি প্রশ্ন বা মতামত থাকলে নিচের যোগাযোগ মাধ্যম এবং ধাপগুলো অনুসরণ করুন।',
      sections: [
        {title:'ইমেইল যোগাযোগ (প্লেসহোল্ডার — আসল ইমেইল যোগ করুন)', paragraphs:['সহায়তা, বিজ্ঞাপন-সংক্রান্ত প্রশ্ন বা প্রাইভেসি অনুরোধের জন্য নিচের সাপোর্ট ইমেইল ঠিকানা ব্যবহার করুন (AdSense রিভিউয়ের আগে আপনার আসল ডোমেইন/সাপোর্ট ইমেইল দিয়ে পরিবর্তন করুন):']},
        {title:'সমস্যা রিপোর্ট করার আগে', bullets:['কোন টুল ও কোন ব্রাউজার ব্যবহার করেছেন তা লিখুন।','সমস্যাটি ঘটানোর ধাপগুলো ক্রমানুসারে লিখুন এবং কোনো error message থাকলে হুবহু কপি করুন।','ফাইলের ধরন ও আনুমানিক সাইজ উল্লেখ করুন। ব্যক্তিগত বা গোপন ছবি/ডকুমেন্ট পাঠাবেন না।']},
        {title:'GitHub-এ বাগ রিপোর্ট ও ফিডব্যাক', paragraphs:['BGPic-এর পাবলিক GitHub issue tracker-এ বাগ রিপোর্ট বা ফিচার অনুরোধ জমা দিতে পারেন। রিপোর্টে সংবেদনশীল তথ্য, ব্যক্তিগত ছবি, পাসওয়ার্ড বা অ্যাক্সেস টোকেন দেবেন না।']},
        {title:'সাধারণ সমাধান', bullets:['ফাইল ৫০ MB-এর নিচে এবং সাধারণ সীমার মধ্যে আছে কি না পরীক্ষা করুন।','পেজ রিফ্রেশ করে আবার চেষ্টা করুন এবং আধুনিক ব্রাউজার ব্যবহার করুন।','প্রয়োজনে FAQ পেজ দেখুন।']},
      ],
    } : {
      title: 'Contact and Support',
      intro: 'For technical support, bug reports, privacy inquiries, or feature feedback regarding BGPic tools, use the contact options and instructions below.',
      sections: [
        {title:'Email Contact (Placeholder — Replace Before Submission)', paragraphs:['For direct inquiries, privacy requests, or site support, use our support email placeholder below (site owner: replace this placeholder with your verified support email before AdSense review):']},
        {title:'Before reporting a problem', bullets:['Tell us which BGPic tool and browser you were using.','List the steps that reproduce the issue and copy any exact error message.','Include the file format and approximate size. Never attach private or confidential images or documents.']},
        {title:'Feedback & Bug Reports on GitHub', paragraphs:['You can also submit public bug reports and feature suggestions through the project GitHub issue tracker. Do not include sensitive files, passwords, or private data in public issues.']},
        {title:'Quick troubleshooting', bullets:['Verify the file is under 50 MB and within supported pixel dimensions.','Refresh the page, retry in an up-to-date Chrome, Edge, Safari, or Firefox browser.','Check the FAQ page for compression, PDF, and OCR tips.']},
      ],
    },
  };

  const active = content[page];
  const issueUrl = 'https://github.com/Suhan-Ahmad226/PixelStudio/issues';
  const placeholderEmail = 'support@example.com';
  const linkClass = 'font-medium text-blue-700 underline underline-offset-4 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300';

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <Breadcrumbs items={[{label: t.nav.home, href: '/'}, {label: active.title}]} className="mb-4" />
      <header className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-400">BGPic · {isBn ? 'তথ্য ও সহায়তা' : 'Information & Support'}</p>
        <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">{active.title}</h1>
        <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300 sm:text-base">{active.intro}</p>
      </header>

      <div className="mt-8 space-y-5">
        {active.sections.map((section, index) => (
          <section key={section.title} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">{section.title}</h2>
            {section.paragraphs?.map((paragraph) => (
              <p key={paragraph} className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-300">{paragraph}</p>
            ))}
            {section.bullets && (
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-7 text-slate-600 dark:text-slate-300">
                {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
              </ul>
            )}
            {page === 'contact' && index === 0 && (
              <p className="mt-3 text-sm">
                <span className="text-slate-600 dark:text-slate-300">{isBn ? 'সাপোর্ট ইমেইল (প্লেসহোল্ডার): ' : 'Support email (placeholder): '}</span>
                <a className={linkClass} href={`mailto:${placeholderEmail}`}>{placeholderEmail}</a>
              </p>
            )}
            {page === 'contact' && index === 2 && (
              <p className="mt-4 text-sm">
                <a className={linkClass} href={issueUrl} target="_blank" rel="noreferrer">Open BGPic GitHub issue tracker</a>
              </p>
            )}
            {page === 'faq' && index === 0 && (
              <p className="mt-3 text-sm">
                <a
                  className={linkClass}
                  href="/tools"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/tools');
                  }}
                >
                  {isBn ? 'সব ইমেজ টুল দেখুন' : 'Browse all image tools'}
                </a>
              </p>
            )}
          </section>
        ))}
      </div>

      {page === 'privacy' && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
          <p>{isBn ? 'এই প্রাইভেসি নীতি সাধারণ তথ্যের জন্য, আইনি পরামর্শ নয়।' : 'This policy is provided for general information and is not legal advice.'}</p>
          <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
            <a className={linkClass} href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noreferrer">
              {isBn ? 'পার্টনার সাইটে Google যেভাবে ডেটা ব্যবহার করে' : 'How Google uses data on partner sites'}
            </a>
            <span aria-hidden="true">·</span>
            <a className={linkClass} href="https://adssettings.google.com/" target="_blank" rel="noreferrer">
              {isBn ? 'Google Ads Settings' : 'Google Ads Settings'}
            </a>
            <span aria-hidden="true">·</span>
            <a className={linkClass} href="https://www.aboutads.info/choices/" target="_blank" rel="noreferrer">
              {isBn ? 'AboutAds পছন্দসমূহ' : 'About Ads choices'}
            </a>
            <span aria-hidden="true">·</span>
            <a className={linkClass} href="https://support.google.com/adsense/answer/13554116" target="_blank" rel="noreferrer">
              {isBn ? 'Google CMP নির্দেশিকা' : 'Google CMP requirements'}
            </a>
          </p>
        </div>
      )}

      <AdUnit slotKey="content" minHeight={100} />

      <nav className="mt-8 flex flex-wrap gap-x-5 gap-y-3 border-t border-slate-200 pt-5 text-sm dark:border-slate-800" aria-label="Related pages">
        {[
          ['/tools', isBn ? 'সব টুল' : 'All tools'],
          ['/about', isBn ? 'আমাদের সম্পর্কে' : 'About'],
          ['/faq', 'FAQ'],
          ['/privacy', isBn ? 'প্রাইভেসি' : 'Privacy'],
          ['/terms', isBn ? 'শর্তাবলী' : 'Terms'],
          ['/contact', isBn ? 'যোগাযোগ' : 'Contact'],
        ].map(([href, label]) => (
          <a
            key={href}
            href={href}
            onClick={(e) => {
              e.preventDefault();
              navigate(href);
            }}
            className={linkClass}
          >
            {label}
          </a>
        ))}
      </nav>
    </main>
  );
};
