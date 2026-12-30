import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { SubmissionResult } from '@/types';

interface FormStatusAlertProps {
  result: SubmissionResult | null;
}

export function FormStatusAlert({ result }: FormStatusAlertProps) {
  if (!result) return null;

  if (result.status === 'delivered') {
    return (
      <div
        role="status"
        className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200"
      >
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <p>{result.message}</p>
      </div>
    );
  }

  if (result.status === 'not-configured') {
    return (
      <div
        role="status"
        className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950 dark:border-cyan-400/30 dark:bg-blue-500/15 dark:text-cyan-100"
      >
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-600 dark:text-cyan-400" />
        <div>
          <p className="font-semibold">Form Validated — Backend Delivery Not Configured</p>
          <p className="mt-1 text-xs leading-relaxed opacity-90">{result.message}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-200"
    >
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
      <p>{result.message}</p>
    </div>
  );
}

export const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-900/70 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-cyan-400 dark:focus:ring-cyan-400/20';

export const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200';

export const errorClass = 'mt-1 text-xs font-medium text-red-600 dark:text-red-400';

export const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
