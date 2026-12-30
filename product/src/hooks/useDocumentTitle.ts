import { useEffect } from 'react';
import { siteConfig } from '@/config/siteConfig';

interface SeoOptions {
  title: string;
  description: string;
  canonicalPath?: string;
}

export function usePageSeo({ title, description, canonicalPath }: SeoOptions): void {
  useEffect(() => {
    const fullTitle = title.includes(siteConfig.productName)
      ? title
      : `${title} | ${siteConfig.fullName}`;
    document.title = fullTitle;

    const updateMeta = (selector: string, attribute: string, value: string) => {
      let el = document.querySelector(selector);
      if (!el) {
        el = document.createElement('meta');
        if (selector.includes('property=')) {
          const prop = selector.match(/property="([^"]+)"/)?.[1];
          if (prop) el.setAttribute('property', prop);
        } else {
          const name = selector.match(/name="([^"]+)"/)?.[1];
          if (name) el.setAttribute('name', name);
        }
        document.head.appendChild(el);
      }
      el.setAttribute(attribute, value);
    };

    updateMeta('meta[name="description"]', 'content', description);
    updateMeta('meta[property="og:title"]', 'content', fullTitle);
    updateMeta('meta[property="og:description"]', 'content', description);
    updateMeta('meta[name="twitter:title"]', 'content', fullTitle);
    updateMeta('meta[name="twitter:description"]', 'content', description);

    if (siteConfig.productionUrl && canonicalPath) {
      const href = `${siteConfig.productionUrl.replace(/\/$/, '')}${canonicalPath}`;
      let canonical = document.querySelector('link[rel="canonical"]');
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.setAttribute('rel', 'canonical');
        document.head.appendChild(canonical);
      }
      canonical.setAttribute('href', href);
    }
  }, [title, description, canonicalPath]);
}
