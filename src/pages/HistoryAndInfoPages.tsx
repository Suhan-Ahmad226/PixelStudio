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

  type Section = {title: string; paragraphs?: string[]; bullets?: string[]};
  type PageContent = {title: string; intro: string; sections: Section[]};
  const content: Record<typeof page, PageContent> = {
    about: isBn ? {
      title: 'Pixel Studio সম্পর্কে',
      intro: 'Pixel Studio হলো ব্রাউজারভিত্তিক অনলাইন ইমেজ ও ডকুমেন্ট টুলের একটি ওয়ার্কস্পেস। সাধারণ ছবি সম্পাদনা, রিসাইজ, কমপ্রেস, ফরম্যাট পরিবর্তন, PDF তৈরি এবং অন্যান্য কাজ সহজে করার জন্য এটি তৈরি করা হয়েছে।',
      sections: [
        {title:'আমাদের উদ্দেশ্য', paragraphs:['দৈনন্দিন ছবি সম্পাদনার কাজ যেন আলাদা সফটওয়্যার ইনস্টল, অ্যাকাউন্ট তৈরি বা সাবস্ক্রিপশন ছাড়াই করা যায়, সেটিই Pixel Studio-এর মূল লক্ষ্য। ইন্টারফেসটি সহজ রাখা হয়েছে, যাতে নতুন ব্যবহারকারীও ধাপে ধাপে কাজ শেষ করতে পারেন।']},
        {title:'যে কাজগুলো করতে পারবেন', bullets:['ছবির ব্যাকগ্রাউন্ড সরানো বা পরিবর্তন করা।','ছবি নির্দিষ্ট পিক্সেল মাপে রিসাইজ এবং নির্দিষ্ট KB লক্ষ্যে কমপ্রেস করা।','JPG, PNG, WebP-সহ সমর্থিত ফরম্যাটে কনভার্ট করা।','ছবি সম্পাদনা, পাসপোর্ট/ভিসা ছবির মাপ তৈরি এবং একাধিক ছবি ব্যাচে প্রসেস করা।','ছবি থেকে PDF, PDF পৃষ্ঠা থেকে ছবি এবং OCR দিয়ে টেক্সট বের করা।','ছবির মেটাডেটা দেখা এবং প্রয়োজন হলে পরিষ্কার এক্সপোর্ট তৈরি করা।']},
        {title:'কীভাবে কাজ করে', paragraphs:['বেশিরভাগ সম্পাদনা আপনার ব্রাউজার ও ডিভাইসেই সম্পন্ন হয়। কিছু ফিচারের জন্য মডেল বা ভাষার ডেটা ডাউনলোড হতে পারে এবং নির্দিষ্ট ঐচ্ছিক ফিচার তৃতীয় পক্ষের সেবা ব্যবহার করতে পারে। কোনো ফিচার ব্যবহারের আগে তার স্ক্রিনে দেখানো নির্দেশনা ও Privacy Policy পড়ুন।']},
        {title:'ফ্রি ব্যবহার ও সীমাবদ্ধতা', paragraphs:['সাইটের টুলগুলো বিনামূল্যে ব্যবহারের জন্য দেওয়া হয়। ডিভাইসের RAM, ব্রাউজার, ফাইলের ধরন ও আকার অনুযায়ী প্রসেসিংয়ের গতি এবং ফলাফল ভিন্ন হতে পারে। বিনামূল্যে ব্যবহারের অর্থ নিরবচ্ছিন্ন প্রাপ্যতা বা প্রতিটি ফাইলের জন্য একই ফলাফলের নিশ্চয়তা নয়।']},
        {title:'বিশ্বাসযোগ্যতা ও দায়িত্ব', paragraphs:['সরকারি আবেদন, পাসপোর্ট, ভিসা বা চাকরির ফর্মে ছবি জমা দেওয়ার আগে সংশ্লিষ্ট কর্তৃপক্ষের সর্বশেষ নির্দেশনা যাচাই করুন। Export করা ফাইল ব্যবহারের অধিকার এবং তাতে থাকা ব্যক্তিগত তথ্যের দায়িত্ব ব্যবহারকারীর।']},
      ],
    } : {
      title: 'About Pixel Studio',
      intro: 'Pixel Studio is a browser-based workspace for everyday image and document tasks. It brings image editing, resizing, compression, format conversion, PDF utilities and related tools into one accessible place.',
      sections: [
        {title:'Our purpose', paragraphs:['Pixel Studio aims to make common image tasks easier without requiring desktop software, an account or a paid subscription. The interface is designed to guide both new and experienced users through practical workflows.']},
        {title:'What you can do', bullets:['Remove or replace image backgrounds.','Resize images to specific dimensions and compress them toward a target KB size.','Convert between supported formats such as JPG, PNG and WebP.','Edit photos, prepare passport or visa photo dimensions, and process batches of images.','Create PDFs from images, export PDF pages as images, and extract text with OCR.','Inspect image metadata and create a clean export where supported.']},
        {title:'How the service works', paragraphs:['Most editing is performed in your browser and on your device. Some features may download model or language data, and selected optional features may use third-party services. Read the on-screen notice and Privacy Policy before using a feature.']},
        {title:'Free access and limitations', paragraphs:['The tools are offered for free. Processing speed and results can vary with your device, available memory, browser, file format and file size. Free access does not guarantee uninterrupted availability or identical results for every file.']},
        {title:'Accuracy and user responsibility', paragraphs:['Before submitting an image for a passport, visa, government or employment application, verify the latest requirements with the relevant authority. You are responsible for having the rights to use your files and for checking personal information in exported content.']},
      ],
    },
    privacy: isBn ? {
      title: 'Privacy Policy',
      intro: 'এই নীতিতে Pixel Studio ব্যবহার করার সময় ফাইল, ব্রাউজার স্টোরেজ, অ্যানালিটিক্স এবং বিজ্ঞাপন-সংক্রান্ত তথ্য কীভাবে বিবেচিত হয় তা ব্যাখ্যা করা হয়েছে।',
      sections: [
        {title:'১. ছবি ও ডকুমেন্ট প্রসেসিং', paragraphs:['Pixel Studio-এর অধিকাংশ সাধারণ এডিটিং কাজ ব্রাউজারেই সম্পন্ন হয়। তবে সব ফিচারের ডেটা প্রবাহ এক নয়: কিছু ফিচার মডেল বা ভাষার ডেটা ডাউনলোড করতে পারে এবং নির্বাচিত ঐচ্ছিক ফিচার তৃতীয় পক্ষের API বা সেবা ব্যবহার করতে পারে। কোনো ফিচার ব্যবহারের আগে তার নিজস্ব নির্দেশনা দেখুন।','Pixel Studio-তে ফাইল আপলোড বা প্রসেসিংয়ের কোনো নির্দিষ্ট ফিচার যদি তৃতীয় পক্ষের সেবা ব্যবহার করে, সেই সেবার নিজস্ব নীতি প্রযোজ্য হতে পারে। সংবেদনশীল বা গোপনীয় ফাইল ব্যবহারের আগে এ বিষয়টি বিবেচনা করুন।']},
        {title:'২. অস্থায়ী ব্রাউজার হিস্ট্রি', paragraphs:['সাম্প্রতিক কাজের হিস্ট্রি আপনার ডিভাইসের IndexedDB-তে সংরক্ষিত হতে পারে। হিস্ট্রি সর্বোচ্চ ২৪ ঘণ্টা রাখা হয় এবং সর্বোচ্চ ২০টি রেকর্ড রাখা হয়। বড় আউটপুট ফাইলের সবসময় কপি সংরক্ষণ করা হয় না। ব্রাউজারের ডেটা মুছে ফেললে হিস্ট্রিও মুছে যেতে পারে।','Private Mode চালু করলে নতুন কাজের হিস্ট্রি সংরক্ষণ বন্ধ থাকে। History পেজ থেকে নির্দিষ্ট রেকর্ড বা সব রেকর্ড মুছে ফেলতে পারবেন।']},
        {title:'৩. Local storage, cookies ও পছন্দ', paragraphs:['থিম, ভাষা এবং প্রাইভেসি মোডের মতো পছন্দ আপনার ব্রাউজারের local storage-এ রাখা হতে পারে। প্রয়োজনীয় সাইট ফাংশন, নিরাপত্তা, পারফরম্যান্স এবং তৃতীয় পক্ষের সেবার জন্য cookies বা অনুরূপ প্রযুক্তি ব্যবহৃত হতে পারে। ব্রাউজারের সেটিংস থেকে কুকি নিয়ন্ত্রণ করা যায়; কিছু সেটিংস বন্ধ করলে সাইটের কিছু অংশ ঠিকমতো কাজ নাও করতে পারে।']},
        {title:'৪. অ্যানালিটিক্স ও পারফরম্যান্স', paragraphs:['সাইটে Vercel Analytics এবং Speed Insights-এর মতো পারফরম্যান্স পরিমাপের উপাদান থাকতে পারে। এগুলো সাইটের ব্যবহার ও গতি বোঝার জন্য প্রযুক্তিগত তথ্য প্রক্রিয়া করতে পারে। সংশ্লিষ্ট প্রদানকারীর নিজস্ব গোপনীয়তা নীতি ও সেটিংস প্রযোজ্য হবে।']},
        {title:'৫. বিজ্ঞাপন ও Google AdSense', paragraphs:['AdSense বা অন্য বিজ্ঞাপন সেবা চালু ও অনুমোদিত হলে বিজ্ঞাপন প্রদানকারী কুকি, বিজ্ঞাপন শনাক্তকারী, IP-সংক্রান্ত তথ্য, ব্রাউজার/ডিভাইস তথ্য বা অনুরূপ প্রযুক্তি ব্যবহার করে বিজ্ঞাপন পরিবেশন, সীমাবদ্ধতা, পরিমাপ এবং প্রযোজ্য ক্ষেত্রে ব্যক্তিগতকরণ করতে পারে। Google-এর বিজ্ঞাপন ও গোপনীয়তা সংক্রান্ত তথ্য Google-এর নিজস্ব নীতিতে ব্যাখ্যা করা আছে।','ব্যক্তিগতকৃত বিজ্ঞাপন, কুকি এবং বিজ্ঞাপন পছন্দ নিয়ন্ত্রণের সুযোগ আপনার অঞ্চল ও Google-এর সেটিংস অনুযায়ী ভিন্ন হতে পারে। বিজ্ঞাপন দেখানো হলে বিজ্ঞাপনটি Google বা সংশ্লিষ্ট বিজ্ঞাপন প্রদানকারীর মাধ্যমে পরিবেশিত হয়; Pixel Studio বিজ্ঞাপনদাতার কাছে আপনার ব্যক্তিগত তথ্য বিক্রি করে না।']},
        {title:'৬. শিশু ও অপ্রাপ্তবয়স্ক', paragraphs:['এই সেবা সাধারণ ব্যবহারকারীদের জন্য। অভিভাবকের অনুমতি ছাড়া শিশুদের ব্যক্তিগত তথ্য জমা দেওয়া উচিত নয়। কোনো শিশু ব্যক্তিগত তথ্য পাঠিয়েছে বলে মনে হলে Contact পেজের মাধ্যমে জানান।']},
        {title:'৭. নিরাপত্তা ও তথ্য সংরক্ষণ', paragraphs:['ব্রাউজারভিত্তিক প্রসেসিং আপনার ফাইলকে Pixel Studio-এর স্থায়ী ফাইল স্টোরেজে না পাঠানোর সুযোগ দেয়, তবে আপনার ডিভাইস, ব্রাউজার এক্সটেনশন, নেটওয়ার্ক, তৃতীয় পক্ষের সেবা বা স্ক্রিনশটের ঝুঁকি দূর করে না। কোনো অনলাইন সেবাই সম্পূর্ণ নিরাপত্তার নিশ্চয়তা দিতে পারে না।']},
        {title:'৮. নীতির পরিবর্তন ও যোগাযোগ', paragraphs:['ফিচার, আইন বা সেবার পরিবর্তনের কারণে এই নীতি হালনাগাদ হতে পারে। গুরুত্বপূর্ণ পরিবর্তন হলে এই পেজে সংশোধিত তথ্য প্রকাশ করা হবে। প্রশ্ন বা গোপনীয়তা-সংক্রান্ত অনুরোধের জন্য Contact পেজের প্রকাশিত যোগাযোগপথ ব্যবহার করুন।']},
      ],
    } : {
      title: 'Privacy Policy',
      intro: 'This policy explains how files, browser storage, analytics and advertising-related information are handled when you use Pixel Studio.',
      sections: [
        {title:'1. Image and document processing', paragraphs:['Most ordinary editing tasks in Pixel Studio run in your browser. Data flows are not identical for every feature: some tools may download model or language data, and selected optional features may use third-party APIs or services. Review the notice shown by a feature before using it.','If a Pixel Studio feature sends data to a third-party service, that provider’s own privacy terms may also apply. Consider this before using confidential or sensitive files.']},
        {title:'2. Temporary browser history', paragraphs:['Recent editing history may be stored in IndexedDB on your device. History is retained for up to 24 hours and is limited to 20 records. A copy of every large output file is not necessarily retained. Clearing browser site data may also clear this history.','When Private Mode is enabled, new editing history is not saved. You can delete individual records or clear all records from the History page.']},
        {title:'3. Local storage, cookies and preferences', paragraphs:['Preferences such as theme, language and Private Mode may be stored in your browser local storage. Cookies or similar technologies may be used for essential site functions, security, performance measurement and third-party services. You can manage cookies through your browser; disabling some storage may affect site functionality.']},
        {title:'4. Analytics and performance', paragraphs:['The site may use performance measurement tools such as Vercel Analytics and Speed Insights. These tools may process technical usage and performance information to help understand and improve the service. The providers’ own privacy terms and controls also apply.']},
        {title:'5. Advertising and Google AdSense', paragraphs:['If AdSense or another advertising service is enabled and approved, third-party vendors including Google may use cookies to serve ads based on a user’s previous visits to this site or other sites. Advertising providers may also use browser or device information and related identifiers to serve, limit, measure and, where permitted, personalize ads. Users can manage Google personalized advertising through Google Ads Settings. For users in the EEA, UK and Switzerland, personalized ads require a Google-certified CMP integrated with the IAB Transparency and Consent Framework (TCF). This site must have the appropriate consent setup before serving personalized ads in those regions.','Controls for personalized advertising, cookies and ad preferences vary by region and by Google settings. If ads are displayed, they are served by Google or the relevant advertising provider. Pixel Studio does not sell users’ personal information to advertisers.']},
        {title:'6. Children', paragraphs:['This service is intended for general audiences. Children should not submit personal information without a parent or guardian’s permission. If you believe a child has submitted personal information, use the contact route published on the Contact page.']},
        {title:'7. Security and retention', paragraphs:['Browser-based processing can avoid sending a file to Pixel Studio permanent file storage, but it cannot remove risks from your device, browser extensions, network, third-party services or screenshots. No online service can guarantee absolute security.']},
        {title:'8. Changes and contact', paragraphs:['This policy may change as features, laws or service providers change. Updated information will be published on this page. For questions or privacy requests, use the contact method published on the Contact page.']},
      ],
    },
    terms: isBn ? {
      title: 'Terms of Use',
      intro: 'Pixel Studio ব্যবহার করার মাধ্যমে আপনি নিচের শর্তগুলো মেনে চলতে সম্মত হচ্ছেন। কোনো শর্তে সম্মত না হলে সংশ্লিষ্ট সেবা ব্যবহার বন্ধ রাখুন।',
      sections: [
        {title:'১. সেবার ব্যবহার', paragraphs:['Pixel Studio ব্যক্তিগত, শিক্ষামূলক এবং বৈধ বাণিজ্যিক কাজে বিনামূল্যে ব্যবহার করা যায়। সেবা অপব্যবহার, আইন ভঙ্গ, অন্যের অধিকার লঙ্ঘন, ক্ষতিকর কোড ছড়ানো বা সাইটের নিরাপত্তা বিঘ্নিত করার জন্য ব্যবহার করা যাবে না।']},
        {title:'২. ফাইল ও কনটেন্টের অধিকার', paragraphs:['আপনি যে ছবি, PDF, লেখা বা অন্য ফাইল আপলোড বা সম্পাদনা করেন তার মালিকানা আপনার বা আপনার অনুমোদিত অধিকারধারীর কাছেই থাকে। অন্যের কপিরাইট, ট্রেডমার্ক, গোপনীয়তা বা ব্যক্তিগত অধিকার লঙ্ঘন করে এমন কনটেন্ট ব্যবহার করবেন না।']},
        {title:'৩. ব্যবহারকারীর দায়িত্ব', bullets:['ফাইল ব্যবহারের প্রয়োজনীয় অনুমতি ও অধিকার নিশ্চিত করা।','ডাউনলোড করা ফাইলের গুণমান, মাত্রা, ফরম্যাট ও বিষয়বস্তু যাচাই করা।','পাসপোর্ট, ভিসা, সরকারি বা চাকরির আবেদনের ক্ষেত্রে সংশ্লিষ্ট কর্তৃপক্ষের সর্বশেষ নিয়ম যাচাই করা।','সংবেদনশীল তথ্য বা গোপন নথি ব্যবহারের আগে তৃতীয় পক্ষের সেবা-সংক্রান্ত নোটিশ পড়া।']},
        {title:'৪. ফলাফলের নিশ্চয়তা নেই', paragraphs:['ইমেজ প্রসেসিং, OCR, ব্যাকগ্রাউন্ড রিমুভাল, কমপ্রেশন ও AI-সহায়ক ফলাফল ফাইলের গুণমান এবং ডিভাইসের ওপর নির্ভর করে। OCR-এ ভুল হতে পারে, কমপ্রেশনে মান কমতে পারে এবং কোনো পাসপোর্ট/ভিসা ছবি কর্তৃপক্ষ গ্রহণ করবে এমন নিশ্চয়তা দেওয়া হয় না।']},
        {title:'৫. প্রাপ্যতা ও পরিবর্তন', paragraphs:['সেবা, ফিচার বা সীমা যেকোনো সময় উন্নয়ন, রক্ষণাবেক্ষণ, নিরাপত্তা বা প্রযুক্তিগত কারণে পরিবর্তিত বা সাময়িকভাবে বন্ধ হতে পারে। নিরবচ্ছিন্ন প্রাপ্যতা বা নির্দিষ্ট ফলাফলের নিশ্চয়তা দেওয়া হয় না।']},
        {title:'৬. তৃতীয় পক্ষের সেবা ও বিজ্ঞাপন', paragraphs:['কিছু ফিচার, অ্যানালিটিক্স বা বিজ্ঞাপন তৃতীয় পক্ষের সেবা ব্যবহার করতে পারে। এসব সেবার নিজস্ব শর্ত, গোপনীয়তা নীতি ও বিজ্ঞাপন নিয়ন্ত্রণ প্রযোজ্য। তৃতীয় পক্ষের সেবার কার্যক্রমের জন্য তাদের নিজস্ব নীতিই প্রযোজ্য হবে।']},
        {title:'৭. দায়ের সীমা', paragraphs:['প্রযোজ্য আইনের অনুমোদিত সীমার মধ্যে Pixel Studio কোনো পরোক্ষ, আকস্মিক, বিশেষ বা ফলস্বরূপ ক্ষতির দায় গ্রহণ করে না। গুরুত্বপূর্ণ নথি বা ছবি সম্পাদনার আগে মূল ফাইলের ব্যাকআপ রাখুন এবং চূড়ান্ত ফল নিজে যাচাই করুন।']},
        {title:'৮. শর্তের পরিবর্তন', paragraphs:['এই শর্ত সময়ের সঙ্গে হালনাগাদ হতে পারে। পরিবর্তিত শর্ত এই পেজে প্রকাশের পর সাইট ব্যবহার চালিয়ে গেলে তা নতুন শর্তের অধীনে হবে।']},
      ],
    } : {
      title: 'Terms of Use',
      intro: 'By using Pixel Studio, you agree to the terms below. If you do not agree, stop using the relevant service.',
      sections: [
        {title:'1. Use of the service', paragraphs:['Pixel Studio may be used free of charge for lawful personal, educational and commercial tasks. You must not misuse the service, break the law, infringe another person’s rights, distribute malicious code or interfere with site security.']},
        {title:'2. Your files and content', paragraphs:['You or the relevant rights holder retain ownership of images, PDFs, text and other files you edit. Do not use content in a way that infringes copyright, trademarks, privacy or other personal rights.']},
        {title:'3. Your responsibilities', bullets:['Ensure that you have permission and legal rights to use each file.','Check the quality, dimensions, format and content of every exported file.','Verify the latest requirements of the relevant authority for passport, visa, government or employment applications.','Read feature notices about third-party services before processing confidential information.']},
        {title:'4. No guarantee of results', paragraphs:['Image processing, OCR, background removal, compression and AI-assisted results depend on the file and device. OCR can make mistakes, compression can reduce quality, and no passport or visa photo acceptance is guaranteed.']},
        {title:'5. Availability and changes', paragraphs:['The service, features or limits may change or become temporarily unavailable for maintenance, security or technical reasons. Continuous availability and specific results are not guaranteed.']},
        {title:'6. Third-party services and advertising', paragraphs:['Some features, analytics or advertising may use third-party services. Their own terms, privacy policies and advertising controls apply. Third-party providers are responsible for their own services.']},
        {title:'7. Limitation of liability', paragraphs:['To the extent permitted by applicable law, Pixel Studio is not liable for indirect, incidental, special or consequential loss. Keep a backup of important source files and review final exports before relying on them.']},
        {title:'8. Changes to these terms', paragraphs:['These terms may be updated over time. Continued use of the site after updated terms are published means you use the service under the revised terms.']},
      ],
    },
    faq: isBn ? {
      title: 'সাধারণ জিজ্ঞাসা',
      intro: 'Pixel Studio-এর টুল, ফাইল প্রসেসিং, প্রাইভেসি এবং সাধারণ সমস্যার উত্তর এখানে দেওয়া হয়েছে।',
      sections: [
        {title:'শুরু করা', bullets:['কোনো অ্যাকাউন্ট বা সাবস্ক্রিপশন লাগে না। Tools পেজ থেকে প্রয়োজনীয় টুল খুলুন, ফাইল যোগ করুন, সেটিংস ঠিক করে Export বা Download চাপুন।','সমর্থিত ফাইলের ধরন টুলের ফাইল পিকার ও অন-স্ক্রিন নির্দেশনায় দেখানো হয়।']},
        {title:'ফাইল সাইজ ও প্রসেসিং', bullets:['সাধারণ ইমেজ ফাইলের সর্বোচ্চ সীমা ৫০ MB, সর্বোচ্চ মাত্রা ১২,০০০ পিক্সেল এবং মোট পিক্সেল সীমা ৩২ মেগাপিক্সেল। নির্দিষ্ট টুলে আরও কম সীমা থাকতে পারে।','Bulk processor-এ সর্বোচ্চ ৫০টি ফাইল এবং মোট ১০০ MB পর্যন্ত ব্যাচ সীমা প্রযোজ্য।','PDF-to-image টুলে সর্বোচ্চ ৩০ পৃষ্ঠা এবং ১০০ MB ইনপুট/আউটপুট সীমা প্রযোজ্য।']},
        {title:'কমপ্রেশন ও রিসাইজ', bullets:['নির্দিষ্ট KB লক্ষ্য পূরণে JPG বা WebP সাধারণত ভালো কাজ করে। PNG-তে জটিল ছবি হলে লক্ষ্য সাইজ অর্জন নাও হতে পারে।','ফাইল সাইজ কমাতে ছবির মাত্রাও কমাতে হতে পারে। কমপ্রেশনের পর লেখা, মুখ ও সূক্ষ্ম ডিটেইল পরীক্ষা করুন।']},
        {title:'প্রাইভেসি ও অফলাইন ব্যবহার', bullets:['সাম্প্রতিক হিস্ট্রি ব্রাউজারে সর্বোচ্চ ২৪ ঘণ্টা এবং ২০টি রেকর্ড পর্যন্ত থাকতে পারে। Private Mode চালু করলে নতুন হিস্ট্রি সংরক্ষণ হয় না।','কিছু টুল প্রথমবার মডেল বা ভাষার ডেটা ডাউনলোড করতে পারে। তাই সব ফিচার সবসময় অফলাইনে কাজ করবে এমন নিশ্চয়তা নেই।']},
        {title:'সমস্যা সমাধান', bullets:['ফাইল না খুললে JPG বা PNG-তে কনভার্ট করে চেষ্টা করুন, ফাইলের সাইজ কমান এবং আধুনিক ব্রাউজার ব্যবহার করুন।','প্রসেসিং ধীর হলে অন্য ট্যাব বন্ধ করুন, ছোট ছবি ব্যবহার করুন বা একবারে কম ফাইল প্রসেস করুন।','OCR-এর ফলাফল ব্যবহারের আগে নাম, নম্বর, তারিখ ও বানান নিজে যাচাই করুন।']},
      ],
    } : {
      title: 'Frequently Asked Questions',
      intro: 'Find practical answers about using Pixel Studio tools, file processing, privacy and common troubleshooting.',
      sections: [
        {title:'Getting started', bullets:['No account or subscription is required. Open a tool from the Tools page, add your file, adjust the available settings, then choose Export or Download.','Supported file types are shown in the tool’s file picker and on-screen instructions.']},
        {title:'File size and processing limits', bullets:['The general image validation limit is 50 MB per file, a maximum dimension of 12,000 pixels and a 32-megapixel total pixel limit. Individual tools may apply lower limits.','The bulk processor is limited to 50 files and 100 MB total per batch.','The PDF-to-image workflow is limited to 30 pages and 100 MB input/output.']},
        {title:'Compression and resizing', bullets:['JPG or WebP is often more suitable for reaching a small target KB size. Complex images may not reach a target size as PNG.','Reducing image dimensions may be necessary to reach a strict file-size target. Check text, faces and fine details after compression.']},
        {title:'Privacy and offline use', bullets:['Recent history may be stored in your browser for up to 24 hours and up to 20 records. Enabling Private Mode prevents new history records from being saved.','Some tools may download model or language data on first use, so not every feature is guaranteed to work offline at all times.']},
        {title:'Troubleshooting', bullets:['If a file will not open, try converting it to JPG or PNG, reducing its size, and using an up-to-date browser.','If processing is slow, close other tabs, use a smaller image or process fewer files at once.','Review OCR output manually, especially names, numbers, dates and spelling.']},
      ],
    },
    contact: isBn ? {
      title: 'যোগাযোগ ও সহায়তা',
      intro: 'কোনো টুলে সমস্যা, ভুল ফলাফল বা ব্যবহারসংক্রান্ত প্রশ্ন থাকলে নিচের ধাপ অনুসরণ করে রিপোর্ট পাঠাতে পারেন।',
      sections: [
        {title:'সমস্যা রিপোর্ট করার আগে', bullets:['কোন টুল ও কোন ব্রাউজার ব্যবহার করেছেন তা লিখুন।','সমস্যাটি ঘটানোর ধাপগুলো ক্রমানুসারে লিখুন এবং কোনো error message থাকলে হুবহু কপি করুন।','ফাইলের ধরন ও আনুমানিক সাইজ উল্লেখ করুন। ব্যক্তিগত বা গোপন ছবি/ডকুমেন্ট পাঠাবেন না।']},
        {title:'GitHub-এ বাগ রিপোর্ট', paragraphs:['Pixel Studio-এর পাবলিক GitHub issue tracker-এ বাগ রিপোর্ট বা ফিচার অনুরোধ জমা দিতে পারেন। রিপোর্টে সংবেদনশীল তথ্য, ব্যক্তিগত ছবি, পাসওয়ার্ড বা অ্যাক্সেস টোকেন দেবেন না.']},
        {title:'সাধারণ সমাধান', bullets:['ফাইল ৫০ MB-এর নিচে এবং সাধারণ সীমার মধ্যে আছে কি না পরীক্ষা করুন।','পেজ রিফ্রেশ করে আবার চেষ্টা করুন এবং আধুনিক ব্রাউজার ব্যবহার করুন।','প্রয়োজনে FAQ পেজ দেখুন।']},
      ],
    } : {
      title: 'Contact and Support',
      intro: 'If a tool fails, produces an unexpected result or you have a usage question, follow the steps below to prepare a useful report.',
      sections: [
        {title:'Before reporting a problem', bullets:['Tell us which tool and browser you were using.','List the steps that reproduce the issue and copy any error message exactly.','Include the file type and approximate size. Do not share private or confidential images or documents.']},
        {title:'Report an issue on GitHub', paragraphs:['You can submit bug reports and feature requests through the public Pixel Studio GitHub issue tracker. Do not include sensitive information, personal images, passwords or access tokens in a public report.']},
        {title:'Quick troubleshooting', bullets:['Check that the file is under 50 MB and within the general image limits.','Refresh the page, retry the operation and use an up-to-date browser.','Visit the FAQ page for common answers.']},
      ],
    },
  };

  const active = content[page];
  const issueUrl = 'https://github.com/Suhan-Ahmad226/PixelStudio/issues';
  const linkClass = 'font-medium text-blue-700 underline underline-offset-4 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300';

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-400">Pixel Studio · {isBn ? 'তথ্য ও সহায়তা' : 'Information & Support'}</p>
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
            {page === 'contact' && index === 1 && (
              <p className="mt-4">
                <a className={linkClass} href={issueUrl} target="_blank" rel="noreferrer">Open Pixel Studio issue tracker</a>
              </p>
            )}
            {page === 'faq' && index === 0 && (
              <p className="mt-3 text-sm"><a className={linkClass} href="/tools">Browse all image tools</a></p>
            )}
          </section>
        ))}
      </div>

      {page === 'privacy' && (
        <p className="mt-6 text-xs leading-6 text-slate-500 dark:text-slate-400">
          {isBn ? 'এই নীতি সাধারণ তথ্যের জন্য, আইনি পরামর্শ নয়।' : 'This policy is provided for general information and is not legal advice.'}
          {' '}
          {page === 'privacy' && !isBn && <><a className={linkClass} href="https://adssettings.google.com/" target="_blank" rel="noreferrer">Google Ads Settings</a>{' · '}<a className={linkClass} href="https://www.aboutads.info/choices/" target="_blank" rel="noreferrer">About Ads choices</a>{' · '}<a className={linkClass} href="https://support.google.com/adsense/answer/13554116" target="_blank" rel="noreferrer">Google CMP requirements</a></>}
        </p>
      )}
      <AdSenseSlot slot={import.meta.env.VITE_ADSENSE_CONTENT_SLOT_ID as string | undefined} />
      <nav className="mt-8 flex flex-wrap gap-x-5 gap-y-3 border-t border-slate-200 pt-5 text-sm dark:border-slate-800" aria-label="Related pages">
        <a className={linkClass} href="/tools">{isBn ? 'সব টুল' : 'All tools'}</a>
        <a className={linkClass} href="/faq">FAQ</a>
        <a className={linkClass} href="/privacy">{isBn ? 'প্রাইভেসি' : 'Privacy'}</a>
        <a className={linkClass} href="/terms">{isBn ? 'শর্তাবলী' : 'Terms'}</a>
        <a className={linkClass} href="/contact">{isBn ? 'যোগাযোগ' : 'Contact'}</a>
      </nav>
    </main>
  );
};
