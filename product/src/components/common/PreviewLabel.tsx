import { Sparkles } from 'lucide-react';

interface PreviewLabelProps {
  text?: string;
  dark?: boolean;
  className?: string;
}

export function PreviewLabel({
  text = 'Conceptual UI Preview • Illustrative Demo Data',
  dark = false,
  className = '',
}: PreviewLabelProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
        dark
          ? 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200'
          : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300'
      } ${className}`}
    >
      <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
