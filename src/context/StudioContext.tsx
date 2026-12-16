import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import {TOOL_CATALOGUE} from '../data/presets';
import {decodeImageFile, decodeImageFromUrl, releaseDecodedImage} from '../engine/imageDecoder';
import {purgeExpiredHistory} from '../engine/historyDb';
import {TRANSLATIONS} from '../i18n/translations';
import {DecodedImage, EditorTab, Language, ThemeMode} from '../types/studio';

interface StudioContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (typeof TRANSLATIONS)['en'];
  theme: ThemeMode;
  toggleTheme: () => void;
  privacyMode: boolean;
  setPrivacyMode: (v: boolean) => void;
  route: string;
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

const STATIC_ROUTE_META: Record<string, {title: string; description: string}> = {
  '/': {
    title: 'Pixel Studio – Free All-in-One Online Image Editor',
    description:
      'Remove backgrounds, compress to exact KB, resize, enhance, convert formats, and create passport photos locally in your browser.',
  },
  '/tools': {
    title: 'All Image Editing Tools – Pixel Studio',
    description: 'Browse all free local image processing tools: compression, resizing, background removal, OCR, PDF, and more.',
  },
  '/history': {
    title: 'Temporary Browser History – Pixel Studio',
    description: 'View and re-download your recent local edits stored temporarily for 24 hours in IndexedDB.',
  },
  '/about': {
    title: 'About Pixel Studio – Privacy-First Image Platform',
    description: 'Learn how Pixel Studio processes images locally in your browser without accounts, subscriptions, or server uploads.',
  },
  '/privacy': {
    title: 'Privacy Policy – Pixel Studio',
    description: 'Zero permanent image storage, zero user accounts, and 100% browser-first local image processing.',
  },
  '/terms': {
    title: 'Terms of Use – Pixel Studio',
    description: 'Terms and acceptable use guidelines for Pixel Studio free image editing tools.',
  },
  '/faq': {
    title: 'FAQ – Pixel Studio',
    description: 'Answers about local image compression, AI background removal, passport dimensions, and temporary history.',
  },
  '/contact': {
    title: 'Contact & Support – Pixel Studio',
    description: 'Get help, report format issues, or review technical documentation for Pixel Studio.',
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
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
      return 'dark';
    }
    return 'light';
  });

  const [privacyMode, setPrivacyModeState] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pixel_studio_privacy') === '1';
    } catch {
      return false;
    }
  });

  const [route, setRoute] = useState<string>(() => {
    return typeof window !== 'undefined' ? window.location.pathname || '/' : '/';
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
      setRoute(window.location.pathname || '/');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Update SEO document title & description dynamically per route
  useEffect(() => {
    const toolMatch = TOOL_CATALOGUE.find((item) => item.route === route);
    const meta = toolMatch
      ? {
          title: `${toolMatch.title} – Free Online Tool | Pixel Studio`,
          description: toolMatch.description,
        }
      : STATIC_ROUTE_META[route] || STATIC_ROUTE_META['/'];

    document.title = meta.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', meta.description);
  }, [route]);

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
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(path);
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
