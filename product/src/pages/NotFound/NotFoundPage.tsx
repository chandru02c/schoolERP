import { ArrowLeft, Compass } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { usePageSeo } from '@/hooks/useDocumentTitle';

export default function NotFoundPage() {
  usePageSeo({
    title: 'Page Not Found (404)',
    description: 'The requested page could not be found on the One-organization School ERP website.',
  });

  return (
    <section className="flex min-h-[65vh] items-center justify-center px-4 py-20 text-center">
      <div className="max-w-lg">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-cyan-300">
          <Compass className="h-8 w-8" aria-hidden="true" />
        </div>
        <p className="text-xs font-bold tracking-widest text-blue-700 uppercase dark:text-cyan-400">
          Error 404
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900 sm:text-4xl dark:text-white">
          Page not found
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
          The page you are looking for does not exist or may have moved. Explore the main sections
          below to continue.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button to="/" variant="primary" size="md">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Home
          </Button>
          <Button to="/modules" variant="outline" size="md">
            View Modules
          </Button>
          <Button to="/live-demo" variant="ghost" size="md">
            Live Demo
          </Button>
        </div>
      </div>
    </section>
  );
}
