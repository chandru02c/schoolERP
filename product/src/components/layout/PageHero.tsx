import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { Badge } from '@/components/common/Badge';

interface PageHeroProps {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
  children?: ReactNode;
}

export function PageHero({ eyebrow, title, description, actions, children }: PageHeroProps) {
  return (
    <section className="bg-hero-mesh bg-grid-light relative overflow-hidden border-b border-slate-200/70 dark:border-slate-800/70">
      <div className="pointer-events-none absolute -top-32 right-0 h-80 w-80 rounded-full bg-cyan-400/15 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 left-0 h-64 w-64 rounded-full bg-blue-600/10 blur-3xl" />
      <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-3xl text-center"
        >
          <Badge tone="blue" className="mb-4 uppercase">
            {eyebrow}
          </Badge>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.1] dark:text-white">
            {title}
          </h1>
          <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
            {description}
          </p>
          {actions && (
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">{actions}</div>
          )}
        </motion.div>
        {children && <div className="mt-10">{children}</div>}
      </div>
    </section>
  );
}
