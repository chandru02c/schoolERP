import { Badge } from '@/components/common/Badge';

interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
  dark?: boolean;
  className?: string;
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  align = 'center',
  dark = false,
  className = '',
}: SectionHeaderProps) {
  const alignment = align === 'center' ? 'text-center mx-auto max-w-3xl' : 'text-left max-w-2xl';
  return (
    <div className={`${alignment} ${className}`}>
      {eyebrow && (
        <Badge tone={dark ? 'navy' : 'blue'} className="mb-4 uppercase">
          {eyebrow}
        </Badge>
      )}
      <h2
        className={`text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12] ${
          dark ? 'text-white' : 'text-slate-900 dark:text-white'
        }`}
      >
        {title}
      </h2>
      {description && (
        <p
          className={`mt-4 text-base leading-relaxed sm:text-lg ${
            dark ? 'text-slate-300' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {description}
        </p>
      )}
    </div>
  );
}
