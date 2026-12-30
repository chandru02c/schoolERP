import { MotionConfig } from 'framer-motion';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { MainLayout } from '@/components/layout/MainLayout';

const HomePage = lazy(() => import('@/pages/Home/HomePage'));
const ModulesPage = lazy(() => import('@/pages/Modules/ModulesPage'));
const IntegrationsPage = lazy(() => import('@/pages/Integrations/IntegrationsPage'));
const WebsitePage = lazy(() => import('@/pages/Website/WebsitePage'));
const MobileAppsPage = lazy(() => import('@/pages/MobileApps/MobileAppsPage'));
const PricingPage = lazy(() => import('@/pages/Pricing/PricingPage'));
const PartnersPage = lazy(() => import('@/pages/Partners/PartnersPage'));
const LiveDemoPage = lazy(() => import('@/pages/LiveDemo/LiveDemoPage'));
const ClientsPage = lazy(() => import('@/pages/Clients/ClientsPage'));
const ContactPage = lazy(() => import('@/pages/Contact/ContactPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFound/NotFoundPage'));

function PageLoader() {
  return (
    <div
      className="flex min-h-[55vh] flex-col items-center justify-center gap-3"
      role="status"
      aria-live="polite"
    >
      <div className="h-9 w-9 animate-spin rounded-full border-3 border-blue-200 border-t-blue-700 dark:border-slate-700 dark:border-t-cyan-400" />
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
        Loading page…
      </span>
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <BrowserRouter>
          <MainLayout>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/modules" element={<ModulesPage />} />
                <Route path="/integrations" element={<IntegrationsPage />} />
                <Route path="/website" element={<WebsitePage />} />
                <Route path="/mobile-apps" element={<MobileAppsPage />} />
                <Route path="/pricing" element={<PricingPage />} />
                <Route path="/partners" element={<PartnersPage />} />
                <Route path="/live-demo" element={<LiveDemoPage />} />
                <Route path="/clients" element={<ClientsPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </MainLayout>
        </BrowserRouter>
      </ErrorBoundary>
    </MotionConfig>
  );
}
