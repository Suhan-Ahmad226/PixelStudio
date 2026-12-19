import React, {Suspense, lazy, useEffect} from 'react';
import {AlertCircle, X} from 'lucide-react';
import {Analytics} from '@vercel/analytics/react';
import {SpeedInsights} from '@vercel/speed-insights/react';
import {Footer} from './components/Footer';
import {RouteLoadingFallback} from './components/LoadingPrimitives';
import {Navbar} from './components/Navbar';
import {OfflineIndicator, StudioPreferencesStrip} from './components/PWAComponents';
import {StudioProvider, useStudio} from './context/StudioContext';
import {HomePage} from './pages/HomePage';
import {NotFoundPage} from './pages/NotFoundPage';
import {AdSenseProvider} from './components/ads/AdSenseProvider';
import {trackGoogleAnalyticsToolView} from './utils/googleAnalytics';
import {scheduleIdlePrefetch} from './utils/routePrefetch';

const ToolSeoContent = lazy(() =>
  import('./components/ToolSeoContent').then((m) => ({default: m.ToolSeoContent}))
);

const UniversalEditor = lazy(() =>
  import('./components/UniversalEditor').then((m) => ({default: m.UniversalEditor}))
);
const ToolsDirectoryPage = lazy(() =>
  import('./pages/ToolsDirectoryPage').then((m) => ({default: m.ToolsDirectoryPage}))
);
const PassportMakerPage = lazy(() =>
  import('./pages/PassportMakerPage').then((m) => ({default: m.PassportMakerPage}))
);
const BulkProcessorPage = lazy(() =>
  import('./pages/BulkProcessorPage').then((m) => ({default: m.BulkProcessorPage}))
);
const SocialMediaPage = lazy(() =>
  import('./pages/SocialMediaPage').then((m) => ({default: m.SocialMediaPage}))
);
const PdfToolsPage = lazy(() =>
  import('./pages/PdfToolsPage').then((m) => ({default: m.PdfToolsPage}))
);
const OcrMetadataUtilitiesPage = lazy(() =>
  import('./pages/OcrMetadataUtilitiesPage').then((m) => ({default: m.OcrMetadataUtilitiesPage}))
);
const HistoryPage = lazy(() =>
  import('./pages/HistoryAndInfoPages').then((m) => ({default: m.HistoryPage}))
);
const InfoPage = lazy(() =>
  import('./pages/HistoryAndInfoPages').then((m) => ({default: m.InfoPage}))
);

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class RouteErrorBoundary extends React.Component<{children: React.ReactNode; routeKey: string}, ErrorBoundaryState> {
  state: ErrorBoundaryState = {hasError: false, message: ''};

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Something went wrong while rendering this tool.',
    };
  }

  componentDidUpdate(prevProps: {routeKey: string}) {
    if (prevProps.routeKey !== this.props.routeKey && this.state.hasError) {
      this.setState({hasError: false, message: ''});
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 dark:border-red-900 dark:bg-red-950/40">
            <AlertCircle className="mx-auto h-7 w-7 text-red-600 dark:text-red-400" />
            <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
              Something went wrong
            </h2>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({hasError: false, message: ''})}
              className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
            >
              Try Again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const AppRouter: React.FC = () => {
  const {route, isKnownRoute, globalError, clearGlobalError} = useStudio();

  useEffect(() => {
    if (isKnownRoute) {
      trackGoogleAnalyticsToolView(route);
    }
  }, [isKnownRoute, route]);

  useEffect(() => {
    return scheduleIdlePrefetch();
  }, []);

  const renderRoute = () => {
    switch (route) {
      case '/':
        return <HomePage />;
      case '/tools':
        return <ToolsDirectoryPage />;
      case '/tools/background-remover':
        return <UniversalEditor titleOverride="AI Background Remover" />;
      case '/tools/background-changer':
        return <UniversalEditor titleOverride="Background Changer & Editor" />;
      case '/tools/image-resizer':
        return <UniversalEditor titleOverride="Image Resizer" />;
      case '/tools/image-compressor':
        return <UniversalEditor titleOverride="Target KB Image Compressor" />;
      case '/tools/image-converter':
        return <UniversalEditor titleOverride="Image Format Converter" />;
      case '/tools/ai-photo-enhancer':
        return <UniversalEditor titleOverride="Image Enhancer & Upscaler" />;
      case '/tools/photo-editor':
        return <UniversalEditor titleOverride="Photo Editor" />;
      case '/tools/passport-photo-maker':
        return <PassportMakerPage />;
      case '/tools/bulk-image-editor':
        return <BulkProcessorPage />;
      case '/tools/social-media-image-maker':
        return <SocialMediaPage />;
      case '/tools/image-to-pdf':
        return <PdfToolsPage initialMode="img-to-pdf" />;
      case '/tools/pdf-to-jpg':
        return <PdfToolsPage initialMode="pdf-to-img" />;
      case '/tools/image-to-text':
        return <OcrMetadataUtilitiesPage initialTab="ocr" />;
      case '/tools/image-metadata-viewer':
        return <OcrMetadataUtilitiesPage initialTab="metadata" />;
      case '/tools/image-color-tools':
        return <OcrMetadataUtilitiesPage initialTab="color" />;
      case '/history':
        return <HistoryPage />;
      case '/about':
        return <InfoPage page="about" />;
      case '/privacy':
        return <InfoPage page="privacy" />;
      case '/terms':
        return <InfoPage page="terms" />;
      case '/faq':
        return <InfoPage page="faq" />;
      case '/contact':
        return <InfoPage page="contact" />;
      default:
        return <NotFoundPage />;
    }
  };

  return (
    <AdSenseProvider route={route} isKnownRoute={isKnownRoute}>
      <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <Navbar />
        <StudioPreferencesStrip />

        {globalError && (
          <div
            role="alert"
            className="border-b border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
          >
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{globalError}</span>
              </div>
              <button type="button" onClick={clearGlobalError} aria-label="Dismiss error">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <div className="flex-1">
          <RouteErrorBoundary routeKey={route}>
            <Suspense fallback={<RouteLoadingFallback />}>{renderRoute()}</Suspense>
            {route.startsWith('/tools/') && route !== '/tools' && (
              <Suspense fallback={null}>
                <ToolSeoContent route={route} />
              </Suspense>
            )}
          </RouteErrorBoundary>
        </div>

        <Footer />
        <OfflineIndicator />
      </div>
    </AdSenseProvider>
  );
};

export default function App() {
  return (
    <StudioProvider>
      <AppRouter />
      <Analytics />
      <SpeedInsights />
    </StudioProvider>
  );
}
