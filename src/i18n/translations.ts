import {Language} from '../types/studio';

export const TRANSLATIONS: Record<
  Language,
  {
    brand: string;
    nav: {
      home: string;
      tools: string;
      passport: string;
      history: string;
      about: string;
      openEditor: string;
    };
    hero: {
      eyebrow: string;
      title: string;
      subtitle: string;
      uploadCta: string;
      exploreCta: string;
      dropHeading: string;
      dropSub: string;
      formatsLine: string;
      pasteHint: string;
      cameraBtn: string;
      trySample: string;
    };
    utility: {
      lightMode: string;
      darkMode: string;
      privacyOn: string;
      privacyOff: string;
      langSwitch: string;
      offline: string;
    };
    sections: {
      popularTools: string;
      popularSub: string;
      allTools: string;
      allToolsSub: string;
      searchPlaceholder: string;
      howItWorks: string;
      privacyTitle: string;
      privacyDesc: string;
      faqTitle: string;
    };
    editor: {
      back: string;
      undo: string;
      redo: string;
      reset: string;
      compare: string;
      exportBtn: string;
      originalSize: string;
      currentDimensions: string;
      tabs: {
        background: string;
        resize: string;
        crop: string;
        compress: string;
        enhance: string;
        adjust: string;
        filters: string;
        creative: string;
        export: string;
      };
      downloadNow: string;
      copyImage: string;
      copied: string;
    };
    history: {
      title: string;
      subtitle: string;
      empty: string;
      clearAll: string;
      privacyBanner: string;
      downloadAgain: string;
      deleteItem: string;
      expiresIn: string;
    };
    footer: {
      tagline: string;
      privacy: string;
      terms: string;
      faq: string;
      about: string;
      contact: string;
      localNotice: string;
    };
  }
> = {
  en: {
    brand: 'Pixel Studio',
    nav: {
      home: 'Home',
      tools: 'Tools',
      passport: 'Passport',
      history: 'History',
      about: 'About',
      openEditor: 'Open Editor',
    },
    hero: {
      eyebrow: 'Free · No Login · Private',
      title: 'Fast, Clean Image Studio.',
      subtitle: 'Remove backgrounds, crop, resize, compress, and convert right in your browser.',
      uploadCta: 'Choose Image',
      exploreCta: 'View All Tools',
      dropHeading: 'Drop image here or click to upload',
      dropSub: 'JPG, PNG, WebP, AVIF, PDF · Paste with Ctrl+V',
      formatsLine: 'JPG · PNG · WebP · AVIF',
      pasteHint: 'Ctrl+V ready',
      cameraBtn: 'Camera',
      trySample: 'Try sample',
    },
    utility: {
      lightMode: 'Light',
      darkMode: 'Dark',
      privacyOn: 'Private: On',
      privacyOff: 'Private: Off',
      langSwitch: 'বাংলা',
      offline: 'Offline mode active — local tools ready.',
    },
    sections: {
      popularTools: 'Essential Tools',
      popularSub: 'Pick a tool to start immediately.',
      allTools: 'All Tools',
      allToolsSub: 'Organized by task — 100% browser-based.',
      searchPlaceholder: 'Search tools...',
      howItWorks: 'How It Works',
      privacyTitle: 'Private by Default',
      privacyDesc: 'Everything runs on your device. No sign-up, no watermarks.',
      faqTitle: 'Quick Answers',
    },
    editor: {
      back: 'Tools',
      undo: 'Undo',
      redo: 'Redo',
      reset: 'Reset',
      compare: 'Compare',
      exportBtn: 'Download',
      originalSize: 'Original',
      currentDimensions: 'Output',
      tabs: {
        background: 'Background',
        resize: 'Resize',
        crop: 'Crop',
        compress: 'Compress',
        enhance: 'Enhance',
        adjust: 'Adjust',
        filters: 'Filters',
        creative: 'Text & Draw',
        export: 'Export',
      },
      downloadNow: 'Download File',
      copyImage: 'Copy',
      copied: 'Copied!',
    },
    history: {
      title: 'Recent History',
      subtitle: 'Saved locally for 24 hours.',
      empty: 'No recent edits yet.',
      clearAll: 'Clear All',
      privacyBanner: 'Private Mode is on — history is paused.',
      downloadAgain: 'Download',
      deleteItem: 'Delete',
      expiresIn: 'Expires in',
    },
    footer: {
      tagline: 'Free browser image editor.',
      privacy: 'Privacy',
      terms: 'Terms',
      faq: 'FAQ',
      about: 'About',
      contact: 'Contact',
      localNotice: 'Processed locally on your device.',
    },
  },
  bn: {
    brand: 'Pixel Studio',
    nav: {
      home: 'হোম',
      tools: 'টুলস',
      passport: 'পাসপোর্ট',
      history: 'হিস্ট্রি',
      about: 'সম্পর্কে',
      openEditor: 'এডিটর',
    },
    hero: {
      eyebrow: 'সম্পূর্ণ ফ্রি · লগইন নেই · প্রাইভেট',
      title: 'সহজ ও দ্রুত ইমেজ এডিটর।',
      subtitle: 'ব্যাকগ্রাউন্ড রিমুভ, ফ্রি ক্রপ, রিসাইজ ও কমপ্রেস করুন সরাসরি ব্রাউজারে।',
      uploadCta: 'ছবি বাছাই করুন',
      exploreCta: 'সব টুলস',
      dropHeading: 'ছবি এখানে ছাড়ুন বা আপলোড করুন',
      dropSub: 'JPG, PNG, WebP, AVIF · Ctrl+V পেস্ট',
      formatsLine: 'JPG · PNG · WebP · AVIF',
      pasteHint: 'Ctrl+V সচল',
      cameraBtn: 'ক্যামেরা',
      trySample: 'নমুনা ছবি',
    },
    utility: {
      lightMode: 'লাইট',
      darkMode: 'ডার্ক',
      privacyOn: 'প্রাইভেট: চালু',
      privacyOff: 'প্রাইভেট: বন্ধ',
      langSwitch: 'English',
      offline: 'অফলাইন মোড চালু — লোকাল টুলস সচল।',
    },
    sections: {
      popularTools: 'জনপ্রিয় টুলস',
      popularSub: 'প্রয়োজনীয় টুল বেছে নিয়ে কাজ শুরু করুন।',
      allTools: 'সকল টুলস',
      allToolsSub: 'কাজ অনুযায়ী সাজানো — সম্পূর্ণ ব্রাউজার-ভিত্তিক।',
      searchPlaceholder: 'টুল খুঁজুন...',
      howItWorks: 'কাজের ধাপ',
      privacyTitle: 'সম্পূর্ণ প্রাইভেট',
      privacyDesc: 'সব কাজ আপনার ডিভাইসেই হয়। কোনো লগইন বা ওয়াটারমার্ক নেই।',
      faqTitle: 'সাধারণ প্রশ্ন',
    },
    editor: {
      back: 'টুলস',
      undo: 'আনডু',
      redo: 'রিডু',
      reset: 'রিসেট',
      compare: 'তুলনা',
      exportBtn: 'ডাউনলোড',
      originalSize: 'আসল',
      currentDimensions: 'আউটপুট',
      tabs: {
        background: 'ব্যাকগ্রাউন্ড',
        resize: 'রিসাইজ',
        crop: 'ক্রপ',
        compress: 'কমপ্রেস',
        enhance: 'এনহ্যান্স',
        adjust: 'অ্যাডজাস্ট',
        filters: 'ফিল্টার',
        creative: 'টেক্সট ও ড্র',
        export: 'এক্সপোর্ট',
      },
      downloadNow: 'ডাউনলোড করুন',
      copyImage: 'কপি',
      copied: 'কপি হয়েছে!',
    },
    history: {
      title: 'সাম্প্রতিক হিস্ট্রি',
      subtitle: 'লোকাল ডিভাইসে ২৪ ঘণ্টা সংরক্ষিত থাকে।',
      empty: 'এখনো কোনো এডিট সংরক্ষিত নেই।',
      clearAll: 'সব মুছুন',
      privacyBanner: 'প্রাইভেট মোড চালু — হিস্ট্রি সংরক্ষণ বন্ধ।',
      downloadAgain: 'ডাউনলোড',
      deleteItem: 'মুছুন',
      expiresIn: 'বাকি',
    },
    footer: {
      tagline: 'সবার জন্য ফ্রি ব্রাউজার ইমেজ স্টুডিও।',
      privacy: 'প্রাইভেসি',
      terms: 'শর্তাবলী',
      faq: 'প্রশ্নোত্তর',
      about: 'সম্পর্কে',
      contact: 'যোগাযোগ',
      localNotice: 'সব প্রসেসিং আপনার ডিভাইসেই সম্পন্ন হয়।',
    },
  },
};
