# One-organization School ERP — Product Website

Official product marketing website for **One-organization School ERP**, built independently inside `product/` without modifying the existing `web/`, `mobile/`, or `backend/` School ERP applications.

## Tech Stack
- React 19 + TypeScript + Vite
- Tailwind CSS v4
- React Router v7 (route-based lazy code splitting)
- Framer Motion (with `reducedMotion="user"` accessibility)
- Lucide React icons

## Local Development

```bash
cd product
npm install
npm run dev
```

## Build & Checks

```bash
npm run typecheck   # TypeScript strict check
npm run lint        # ESLint
npm run build       # TypeScript project build + Vite production bundle
npm run preview     # Preview production build locally
```

## Publishing Configuration

Copy `.env.example` to `.env.local` and set verified values before publishing:
- `VITE_SITE_URL` — Final production domain (enables canonical tags)
- `VITE_INQUIRY_ENDPOINT` — Public backend endpoint accepting demo, contact, and partner form POST requests (when unset, forms validate client-side and clearly report that delivery is not configured instead of simulating success)
- `VITE_SALES_EMAIL`, `VITE_SUPPORT_EMAIL`, `VITE_CONTACT_PHONE`, `VITE_BUSINESS_ADDRESS` — Verified business contact info

Also update:
- `public/robots.txt` and `public/sitemap.xml` with the final production domain
- `src/config/siteConfig.ts` with verified Google Play / App Store links once published
