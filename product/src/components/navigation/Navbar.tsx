import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Menu, Moon, Sun, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Button } from '@/components/common/Button';
import { siteConfig } from '@/config/siteConfig';
import { navItems } from '@/data/navigation';
import { getIcon } from '@/utils/iconMap';

interface NavbarProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export function Navbar({ theme, onToggleTheme }: NavbarProps) {
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileAccordion, setMobileAccordion] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setOpenDropdown(null);
    setMobileOpen(false);
  }, [location.pathname, location.hash, location.search]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenDropdown(null);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  const isActivePath = (to: string) =>
    to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);

  return (
    <header
      ref={navRef}
      className={`sticky top-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'glass-panel border-b border-slate-200/80 shadow-sm dark:border-slate-800/80'
          : 'bg-white/95 border-b border-transparent dark:bg-[#060e21]/90'
      }`}
    >
      <div className="mx-auto flex h-[70px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2.5 rounded-lg py-1 focus-visible:outline-cyan-500"
          aria-label={`${siteConfig.fullName} Home`}
        >
          <img
            src={siteConfig.logoPath}
            alt={`${siteConfig.productName} logo`}
            className="h-9 w-9 rounded-xl bg-white object-contain p-0.5 shadow-sm ring-1 ring-slate-200/80 dark:ring-slate-700"
            width={36}
            height={36}
          />
          <div className="flex flex-col leading-none">
            <span className="font-display text-[15px] font-extrabold tracking-tight text-[#0D1B3E] dark:text-white">
              {siteConfig.productName}
            </span>
            <span className="mt-0.5 text-[10px] font-semibold tracking-wider text-blue-600 uppercase dark:text-cyan-400">
              School ERP
            </span>
          </div>
        </Link>

        {/* Desktop Navigation (all 10 requested links cleanly visible on xl+) */}
        <nav className="hidden items-center gap-0.5 xl:flex" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active = isActivePath(item.to);
            if (item.children) {
              const isOpen = openDropdown === item.label;
              return (
                <div
                  key={item.label}
                  className="relative"
                  onMouseEnter={() => setOpenDropdown(item.label)}
                  onMouseLeave={() => setOpenDropdown(null)}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-haspopup="menu"
                    onClick={() => setOpenDropdown(isOpen ? null : item.label)}
                    className={`relative flex items-center gap-1 rounded-lg px-2.5 py-2 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'text-blue-700 dark:text-cyan-300'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800/70 dark:hover:text-white'
                    }`}
                  >
                    <span>{item.label}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                    {active && (
                      <motion.span
                        layoutId="nav-active-underline"
                        className="absolute right-2.5 bottom-0.5 left-2.5 h-0.5 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500"
                      />
                    )}
                  </button>

                  <AnimatePresence>
                    {isOpen && (
                      <motion.div
                        role="menu"
                        initial={{ opacity: 0, y: 8, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.98 }}
                        transition={{ duration: 0.16, ease: 'easeOut' }}
                        className="absolute top-full left-0 z-50 pt-2"
                      >
                        <div className="w-[320px] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/10 dark:border-slate-700/80 dark:bg-[#0d1b3e] dark:shadow-black/50">
                          <Link
                            to={item.to}
                            role="menuitem"
                            className="mb-1 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 dark:bg-slate-800/70 dark:text-cyan-300 dark:hover:bg-slate-800"
                          >
                            <span>View all {item.label}</span>
                            <span aria-hidden="true">→</span>
                          </Link>
                          <div className="space-y-0.5">
                            {item.children.map((child) => {
                              const ChildIcon = getIcon(child.iconName);
                              return (
                                <Link
                                  key={child.label}
                                  to={child.to}
                                  role="menuitem"
                                  className="group flex items-start gap-3 rounded-xl p-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
                                >
                                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 transition-colors group-hover:bg-blue-600 group-hover:text-white dark:bg-blue-500/15 dark:text-cyan-300 dark:group-hover:bg-cyan-500 dark:group-hover:text-slate-950">
                                    <ChildIcon className="h-4 w-4" aria-hidden="true" />
                                  </span>
                                  <span>
                                    <span className="block text-sm font-semibold text-slate-900 dark:text-white">
                                      {child.label}
                                    </span>
                                    <span className="mt-0.5 block text-xs leading-snug text-slate-500 dark:text-slate-400">
                                      {child.description}
                                    </span>
                                  </span>
                                </Link>
                              );
                            })}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            }

            return (
              <NavLink
                key={item.label}
                to={item.to}
                className={`relative rounded-lg px-2 py-2 text-[13px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'text-blue-700 dark:text-cyan-300'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800/70 dark:hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <motion.span
                    layoutId="nav-active-underline"
                    className="absolute right-2 bottom-0.5 left-2 h-0.5 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500"
                  />
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <div className="hidden items-center gap-2 sm:flex">
            <Button to="/contact?type=sales" variant="outline" size="sm">
              Contact Sales
            </Button>
            <Button to="/live-demo" variant="primary" size="sm">
              Request Demo
            </Button>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 xl:hidden dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Tablet & Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden border-t border-slate-200 bg-white xl:hidden dark:border-slate-800 dark:bg-[#060e21]"
          >
            <div className="max-h-[calc(100vh-70px)] overflow-y-auto px-4 py-4 sm:px-6">
              <nav className="space-y-1" aria-label="Mobile navigation">
                {navItems.map((item) => {
                  const active = isActivePath(item.to);
                  if (item.children) {
                    const expanded = mobileAccordion === item.label;
                    return (
                      <div key={item.label} className="rounded-xl">
                        <div className="flex items-center">
                          <Link
                            to={item.to}
                            className={`flex-1 rounded-lg px-3 py-2.5 text-sm font-semibold ${
                              active
                                ? 'text-blue-700 dark:text-cyan-300'
                                : 'text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            {item.label}
                          </Link>
                          <button
                            type="button"
                            aria-expanded={expanded}
                            aria-label={`Toggle ${item.label} submenu`}
                            onClick={() => setMobileAccordion(expanded ? null : item.label)}
                            className="rounded-lg p-2.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <ChevronDown
                              className={`h-4 w-4 transition-transform ${
                                expanded ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        </div>
                        <AnimatePresence>
                          {expanded && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              className="overflow-hidden pl-4"
                            >
                              <div className="space-y-1 border-l-2 border-blue-200 py-1 pl-3 dark:border-slate-700">
                                {item.children.map((child) => (
                                  <Link
                                    key={child.label}
                                    to={child.to}
                                    className="block rounded-lg px-2.5 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-cyan-300"
                                  >
                                    {child.label}
                                  </Link>
                                ))}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  }
                  return (
                    <Link
                      key={item.label}
                      to={item.to}
                      className={`block rounded-lg px-3 py-2.5 text-sm font-semibold ${
                        active
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-cyan-300'
                          : 'text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>

              <div className="mt-5 grid grid-cols-1 gap-2.5 border-t border-slate-200 pt-4 sm:grid-cols-2 dark:border-slate-800">
                <Button to="/contact?type=sales" variant="outline" size="md" className="w-full">
                  Contact Sales
                </Button>
                <Button to="/live-demo" variant="primary" size="md" className="w-full">
                  Request Demo
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
