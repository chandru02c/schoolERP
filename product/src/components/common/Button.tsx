import { Link } from 'react-router-dom';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'cyan';
type Size = 'sm' | 'md' | 'lg';

interface BaseProps {
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
}

type LinkButtonProps = BaseProps & { to: string; href?: never; onClick?: never };
type NativeButtonProps = BaseProps & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> & { to?: never; href?: never };

const variantStyles: Record<Variant, string> = {
  primary:
    'bg-gradient-to-r from-[#163B88] via-[#1D4FA3] to-[#2563EB] text-white shadow-lg shadow-blue-900/20 hover:shadow-xl hover:shadow-blue-700/25 hover:brightness-105 active:scale-[0.99]',
  cyan:
    'bg-gradient-to-r from-[#0891B2] to-[#06B6D4] text-white shadow-lg shadow-cyan-900/25 hover:brightness-110 active:scale-[0.99]',
  secondary:
    'bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100',
  outline:
    'border border-slate-300 bg-white/80 text-slate-900 hover:border-blue-500 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100 dark:hover:border-cyan-400 dark:hover:text-cyan-300',
  ghost:
    'text-slate-700 hover:bg-slate-100 hover:text-blue-700 dark:text-slate-200 dark:hover:bg-slate-800/70 dark:hover:text-cyan-300',
};

const sizeStyles: Record<Size, string> = {
  sm: 'px-3.5 py-2 text-xs sm:text-sm gap-1.5 rounded-lg',
  md: 'px-5 py-2.5 text-sm gap-2 rounded-xl',
  lg: 'px-6 py-3.5 text-sm sm:text-base gap-2 rounded-xl',
};

export function Button(props: LinkButtonProps | NativeButtonProps) {
  const { variant = 'primary', size = 'md', className = '', children } = props;
  const classes = `inline-flex items-center justify-center font-semibold transition-all duration-200 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variantStyles[variant]} ${sizeStyles[size]} ${className}`;

  if ('to' in props && props.to !== undefined) {
    return (
      <Link to={props.to} className={classes}>
        {children}
      </Link>
    );
  }

  const { variant: _v, size: _s, className: _c, children: _ch, ...rest } = props;
  void _v;
  void _s;
  void _c;
  void _ch;

  return (
    <button className={classes} {...rest}>
      {children}
    </button>
  );
}
