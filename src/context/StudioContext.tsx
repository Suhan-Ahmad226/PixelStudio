import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import {TOOL_CATALOGUE} from '../data/presets';
import {decodeImageFile, decodeImageFromUrl, releaseDecodedImage} from '../engine/imageDecoder';
import {purgeExpiredHistory} from '../engine/historyDb';
import {TRANSLATIONS} from '../i18n/translations';
import {DecodedImage, EditorTab, Language, ThemeMode} from '../types/studio';
import {trackGoogleAnalyticsPageView} from '../utils/googleAnalytics';

interface StudioContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (typeof TRANSLATIONS)['en'];
  theme: ThemeMode;
  toggleTheme: () => void;
  privacyMode: boolean;
  setPrivacyMode: (v: boolean) => void;
  route: string;
  isKnownRoute: boolean;
  navigate: (path: string, initialTab?: EditorTab) => void;
  activeImage: DecodedImage | null;
  setActiveImageFile: (file: File, targetRoute?: string, initialTab?: EditorTab) => Promise<void>;
  loadSampleImage: (url: string, fileName: string, targetRoute?: string, initialTab?: EditorTab) => Promise<void>;
  clearActiveImage: () => void;
  initialEditorTab: EditorTab;
  setInitialEditorTab: (tab: EditorTab) => void;
  globalError: string | null;
  clearGlobalError: () => void;
  isDecoding: boolean;
}

const StudioContext = createContext<StudioContextValue | null>(null);

const SITE_URL = 'https://bgpic.vercel.app';

const normalizeRoutePath = (pathname: string): string => {
  const normalized = pathname.replace(/\/{2,}/g, '/').replace(/\/+$/, '');
  return normalized || '/';
};

const ROUTE_META: Record<string, {title: string; description: string; robots?: string}> = {
  '/': {
    title: 'Free Online Image Tools: Edit, Resize & Compress | BGPic',
    description: 'Free online image tools to remove backgrounds, resize and compress photos to exact KB, convert JPG and PNG, enhance images, and create passport photos. No sign-up.',
  },
  '/tools': {
    title: 'Free Online Image Editing Tools Directory | BGPic',
    description: 'Explore free online image tools for background removal, photo editing, image compression, resizing, conversion, PDF, OCR, and passport photos.',
  },
  '/tools/background-remover': {
    title: 'Free Background Remover Online | BGPic',
    description: 'Remove image backgrounds online and create transparent PNG cutouts with a free browser-based background remover. No account or watermark.',
  },
  '/tools/background-changer': {
    title: 'Change Photo Background Online Free | BGPic',
    description: 'Change a photo background online with solid colors, gradients, or a custom image. Edit portraits and product photos for free.',
  },
  '/tools/image-resizer': {
    title: 'Image Resizer Online Free: Resize Photos by Pixels | BGPic',
    description: 'Resize images online by pixels, percentage, centimeters, or inches. Set dimensions and DPI, then export your photo for free.',
  },
  '/tools/image-compressor': {
    title: 'Compress Image to 50KB or 100KB Online | BGPic',
    description: 'Compress JPG, PNG, and WebP images online to a target file size such as 20KB, 50KB, or 100KB. Free image size reducer.',
  },
  '/tools/image-converter': {
    title: 'Free Image Converter: JPG, PNG, WebP & AVIF | BGPic',
    description: 'Convert images between JPG, PNG, WebP, AVIF, and other supported formats online. Free image format conversion in your browser.',
  },
  '/tools/ai-photo-enhancer': {
    title: 'AI Photo Enhancer & Image Upscaler Online | BGPic',
    description: 'Enhance photos, sharpen details, reduce blur, and upscale images up to 4x with a free online photo enhancement tool.',
  },
  '/tools/photo-editor': {
    title: 'Free Online Photo Editor: Crop, Rotate & Adjust | BGPic',
    description: 'Edit photos online for free. Crop, rotate, apply filters, add text, adjust colors, and export without watermarks or sign-up.',
  },
  '/tools/passport-photo-maker': {
    title: 'Passport Size Photo Maker Online Free | BGPic',
    description: 'Create passport and visa photos online with country-specific sizes, background options, and printable photo sheets. Free passport photo maker.',
  },
  '/tools/bulk-image-editor': {
    title: 'Bulk Image Resizer & Compressor Online | BGPic',
    description: 'Resize and compress multiple images in one batch, then download your processed files together as a ZIP. Free bulk image tools.',
  },
  '/tools/social-media-image-maker': {
    title: 'Social Media Image Maker: Post & Cover Sizes | BGPic',
    description: 'Create correctly sized images for Instagram, Facebook, YouTube, TikTok, LinkedIn, Pinterest, and other social platforms.',
  },
  '/tools/image-to-pdf': {
    title: 'JPG to PDF Converter Online Free | BGPic',
    description: 'Convert JPG, PNG, and other images into a PDF online. Combine multiple photos into one document for free.',
  },
  '/tools/pdf-to-jpg': {
    title: 'PDF to JPG Converter Online Free | BGPic',
    description: 'Convert PDF pages into JPG or PNG images online. Extract clear images from PDF documents with a free browser-based tool.',
  },
  '/tools/image-to-text': {
    title: 'Image to Text Converter (OCR) Online Free | BGPic',
    description: 'Extract editable text from photos, screenshots, and scanned images with an online OCR text reader. Free and easy to use.',
  },
  '/tools/image-metadata-viewer': {
    title: 'Image Metadata Viewer & EXIF Remover | BGPic',
    description: 'View image metadata and EXIF camera details, inspect GPS information, and remove private location metadata from photos.',
  },
  '/tools/image-color-tools': {
    title: 'Image Color Tools, QR & Barcode Utilities | BGPic',
    description: 'Use free image utilities including color tools, QR code and barcode helpers, Base64 tools, and favicon utilities.',
  },
  '/history': {
    title: 'Temporary Image Editing History | BGPic',
    description: 'View recent image edits stored temporarily in your browser. Your local history is private and is not a public gallery.',
    robots: 'noindex, nofollow',
  },
  '/about': {
    title: 'About BGPic: Free Privacy-First Image Tools',
    description: 'Learn about BGPic, a free online image editing workspace for private, browser-based photo processing without sign-up.',
  },
  '/privacy': {
    title: 'Privacy Policy | BGPic',
    description: 'Read the BGPic privacy policy and learn how browser-based image processing, analytics, cookies, and AdSense disclosures work.',
  },
  '/terms': {
    title: 'Terms of Use | BGPic',
    description: 'Read the terms and acceptable-use guidelines for BGPic free online image editing and conversion tools.',
  },
  '/faq': {
    title: 'Image Editing Tools FAQ | BGPic',
    description: 'Find answers about image compression, target KB sizes, background removal, photo resizing, passport photos, and PDF tools.',
  },
  '/contact': {
    title: 'Contact & Support | BGPic',
    description: 'Get help with BGPic image editing tools, report a problem, and find support for supported image and document formats.',
  },
};

export const StudioProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('pixel_studio_lang');
      return saved === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('pixel_studio_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Storage may be unavailable in private browsing contexts.
    }
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
      return 'dark';
    }
    return 'light';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const [privacyMode, setPrivacyModeState] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pixel_studio_privacy') === '1';
    } catch {
      return false;
    }
  });

  const [route, setRoute] = useState<string>(() => {
    return typeof window !== 'undefined' ? normalizeRoutePath(window.location.pathname || '/') : '/';
  });

  const [activeImage, setActiveImage] = useState<DecodedImage | null>(null);
  const [initialEditorTab, setInitialEditorTab] = useState<EditorTab>('adjust');
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [isDecoding, setIsDecoding] = useState(false);

  useEffect(() => {
    purgeExpiredHistory();
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizeRoutePath(window.location.pathname || '/'));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const isKnownRoute = Boolean(ROUTE_META[route]);

  // Keep search and social metadata aligned with the current route and dispatch SPA GA4 page views.
  useEffect(() => {
    const routeMeta = ROUTE_META[route];
    const meta = routeMeta || {
      title: 'Page Not Found | BGPic',
      description: 'The page you are looking for could not be found.',
      robots: 'noindex, nofollow',
    };
    const canonicalUrl = `${SITE_URL}${route === '/' ? '/' : route}`;
    const setMeta = (selector: string, attribute: string, value: string) => {
      let element = document.head.querySelector<HTMLMetaElement>(selector);
      if (!element) {
        element = document.createElement('meta');
        const [key, name] = selector.match(/\[(name|property)="([^"]+)"\]/)?.slice(1) || [];
        if (key && name) element.setAttribute(key, name);
        document.head.appendChild(element);
      }
      element.setAttribute(attribute, value);
    };

    document.title = meta.title;
    document.documentElement.lang = language === 'bn' ? 'bn' : 'en';
    setMeta('meta[name="description"]', 'content', meta.description);
    setMeta('meta[name="robots"]', 'content', meta.robots || (isKnownRoute ? 'index, follow' : 'noindex, nofollow'));
    setMeta('meta[property="og:title"]', 'content', meta.title);
    setMeta('meta[property="og:description"]', 'content', meta.description);
    setMeta('meta[property="og:type"]', 'content', 'website');
    setMeta('meta[property="og:site_name"]', 'content', 'BGPic');
    setMeta('meta[property="og:image"]', 'content', `${SITE_URL}/src/assets/images/hero_studio_showcase_1797271890584.jpg`);
    setMeta('meta[property="og:image:alt"]', 'content', 'BGPic online image editing tools');
    setMeta('meta[property="og:url"]', 'content', canonicalUrl);
    setMeta('meta[name="twitter:card"]', 'content', 'summary_large_image');
    setMeta('meta[name="twitter:image"]', 'content', `${SITE_URL}/src/assets/images/hero_studio_showcase_1797271890584.jpg`);
    setMeta('meta[name="twitter:title"]', 'content', meta.title);
    setMeta('meta[name="twitter:description"]', 'content', meta.description);

    trackGoogleAnalyticsPageView(route, meta.title);

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const existingSchema = document.querySelector<HTMLScriptElement>('#route-structured-data');

    if (!isKnownRoute) {
      canonical?.remove();
      existingSchema?.remove();
      return;
    }

    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    const segments = route.split('/').filter(Boolean);
    const breadcrumbItems =
      route === '/'
        ? [{name: 'Home', item: `${SITE_URL}/`}]
        : [
            {name: 'Home', item: `${SITE_URL}/`},
            ...segments.map((seg, idx) => ({
              name: seg.replace(/-/g, ' '),
              item: `${SITE_URL}/${segments.slice(0, idx + 1).join('/')}`,
            })),
          ];

    const structuredGraph: Array<Record<string, unknown>> = [
      {
        '@type': 'WebPage',
        name: meta.title,
        description: meta.description,
        url: canonicalUrl,
        inLanguage: language === 'bn' ? 'bn' : 'en',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbItems.map((entry, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: entry.name,
          item: entry.item,
        })),
      },
    ];

    if (route === '/' || route.startsWith('/tools/')) {
      structuredGraph.push({
        '@type': 'SoftwareApplication',
        name: route === '/' ? 'BGPic' : meta.title.replace(/\s*\|\s*BGPic$/, ''),
        url: canonicalUrl,
        applicationCategory: 'MultimediaApplication',
        operatingSystem: 'Any',
        description: meta.description,
        isAccessibleForFree: true,
        offers: {'@type': 'Offer', price: '0', priceCurrency: 'USD'},
      });
    }

    const structuredData = {
      '@context': 'https://schema.org',
      '@graph': structuredGraph,
    };

    let schema = document.querySelector<HTMLScriptElement>('#route-structured-data');
    if (!schema) {
      schema = document.createElement('script');
      schema.id = 'route-structured-data';
      schema.type = 'application/ld+json';
      document.head.appendChild(schema);
    }
    schema.textContent = JSON.stringify(structuredData);
  }, [route, isKnownRoute, language]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('pixel_studio_lang', lang);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      if (next === 'dark') document.documentElement.classList.add('dark');
      else document.documentElement.classList.remove('dark');
      try {
        localStorage.setItem('pixel_studio_theme', next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const setPrivacyMode = useCallback((v: boolean) => {
    setPrivacyModeState(v);
    try {
      localStorage.setItem('pixel_studio_privacy', v ? '1' : '0');
    } catch {
      // ignore
    }
  }, []);

  const navigate = useCallback((path: string, tab?: EditorTab) => {
    if (tab) setInitialEditorTab(tab);
    const toolMatch = TOOL_CATALOGUE.find((item) => item.route === path);
    if (!tab && toolMatch?.editorTab) {
      setInitialEditorTab(toolMatch.editorTab);
    }
    const normalizedPath = normalizeRoutePath(path);
    if (window.location.pathname !== normalizedPath) {
      window.history.pushState({}, '', normalizedPath);
    }
    setRoute(normalizedPath);
    window.scrollTo(0, 0);
  }, []);

  const setActiveImageFile = useCallback(
    async (file: File, targetRoute?: string, tab?: EditorTab) => {
      setGlobalError(null);
      setIsDecoding(true);
      try {
        const decoded = await decodeImageFile(file);
        setActiveImage((prev) => {
          releaseDecodedImage(prev);
          return decoded;
        });
        if (targetRoute) {
          navigate(targetRoute, tab);
        }
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : 'Unable to decode the selected image.');
      } finally {
        setIsDecoding(false);
      }
    },
    [navigate]
  );

  const loadSampleImage = useCallback(
    async (url: string, fileName: string, targetRoute?: string, tab?: EditorTab) => {
      setGlobalError(null);
      setIsDecoding(true);
      try {
        const decoded = await decodeImageFromUrl(url, fileName);
        setActiveImage((prev) => {
          releaseDecodedImage(prev);
          return decoded;
        });
        if (targetRoute) {
          navigate(targetRoute, tab);
        }
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : 'Unable to load sample image.');
      } finally {
        setIsDecoding(false);
      }
    },
    [navigate]
  );

  const clearActiveImage = useCallback(() => {
    setActiveImage((prev) => {
      releaseDecodedImage(prev);
      return null;
    });
  }, []);

  const clearGlobalError = useCallback(() => setGlobalError(null), []);

  return (
    <StudioContext.Provider
      value={{
        language,
        setLanguage,
        t: TRANSLATIONS[language],
        theme,
        toggleTheme,
        privacyMode,
        setPrivacyMode,
        route,
        isKnownRoute,
        navigate,
        activeImage,
        setActiveImageFile,
        loadSampleImage,
        clearActiveImage,
        initialEditorTab,
        setInitialEditorTab,
        globalError,
        clearGlobalError,
        isDecoding,
      }}
    >
      {children}
    </StudioContext.Provider>
  );
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used within StudioProvider');
  return ctx;
}
