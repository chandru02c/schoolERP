import { ArrowRight, Calendar } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Reveal } from '@/components/animations/Reveal';

interface CtaBannerProps {
  title?: string;
  description?: string;
  primaryLabel?: string;
  primaryTo?: string;
  secondaryLabel?: string;
  secondaryTo?: string;
}

export function CtaBanner({
  title = 'See how One-organization fits your school',
  description = 'Schedule a guided walkthrough of the Admin Web Portal, Teacher Web Portal, Academic Year workflow, and unified Teacher & Parent mobile app.',
  primaryLabel = 'Book a Live Demo',
  primaryTo = '/live-demo',
  secondaryLabel = 'Contact Sales',
  secondaryTo = '/contact?type=sales',
}: CtaBannerProps) {
  return (
    <section className="px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
      <Reveal>
        <div className="bg-navy-mesh relative mx-auto max-w-7xl overflow-hidden rounded-3xl px-6 py-14 text-center shadow-2xl shadow-blue-950/30 sm:px-12 lg:py-20">
          <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-blue-500/25 blur-3xl" />
          <div className="relative mx-auto max-w-3xl">
            <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-[2.6rem]">
              {title}
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-200 sm:text-lg">
              {description}
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <Button to={primaryTo} variant="cyan" size="lg">
                <Calendar className="h-4 w-4" aria-hidden="true" />
                {primaryLabel}
              </Button>
              <Button
                to={secondaryTo}
                variant="outline"
                size="lg"
                className="border-white/25 bg-white/10 text-white hover:border-cyan-300 hover:bg-white/15 hover:text-white dark:border-white/25 dark:bg-white/10 dark:text-white"
              >
                {secondaryLabel}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
