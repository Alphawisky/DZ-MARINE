import { useEffect } from 'react';

const env = import.meta.env as Record<string, string | undefined>;

/**
 * Canonical site origin. Set VITE_SITE_URL in .env to the production
 * origin (the Vercel deployment URL); until then the current origin is used at runtime.
 */
export const SITE_URL = (
  env.VITE_SITE_URL ||
  (typeof window !== 'undefined' ? window.location.origin : 'https://dz-marine-project-alphawisky1990-3260s-projects.vercel.app')
).replace(/\/+$/, '');

export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.png`;

type MetaType = 'website' | 'product' | 'article' | 'profile';

export type PageMeta = {
  title?: string;
  description?: string;
  image?: string | null;
  type?: MetaType;
  noindex?: boolean;
  canonical?: string;
  jsonLd?: Record<string, unknown> | null;
};

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function setJsonLd(data: Record<string, unknown> | null) {
  const id = 'dz-page-jsonld';
  document.getElementById(id)?.remove();
  if (!data) return;
  const script = document.createElement('script');
  script.type = 'application/ld+json';
  script.id = id;
  script.textContent = JSON.stringify(data);
  document.head.appendChild(script);
}

export function absoluteUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

/**
 * Keeps document title, description, canonical, Open Graph/Twitter tags,
 * robots directive and JSON-LD in sync with the current page.
 */
export function usePageMeta({
  title,
  description,
  image,
  type = 'website',
  noindex = false,
  canonical,
  jsonLd,
}: PageMeta) {
  const jsonLdKey = jsonLd ? JSON.stringify(jsonLd) : '';

  useEffect(() => {
    if (title) document.title = title;

    const desc = description?.trim();
    if (desc) {
      upsertMeta('name', 'description', desc);
      upsertMeta('property', 'og:description', desc);
      upsertMeta('name', 'twitter:description', desc);
    }

    if (title) {
      upsertMeta('property', 'og:title', title);
      upsertMeta('name', 'twitter:title', title);
    }

    const imageUrl = image ? absoluteUrl(image) : DEFAULT_OG_IMAGE;
    upsertMeta('property', 'og:image', imageUrl);
    upsertMeta('name', 'twitter:image', imageUrl);
    upsertMeta('property', 'og:type', type);

    const url = canonical
      ? absoluteUrl(canonical)
      : `${SITE_URL}${window.location.pathname}${window.location.search}`;
    upsertMeta('property', 'og:url', url);
    upsertLink('canonical', url);

    upsertMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow');

    setJsonLd(jsonLdKey ? (JSON.parse(jsonLdKey) as Record<string, unknown>) : null);

    return () => setJsonLd(null);
  }, [title, description, image, type, noindex, canonical, jsonLdKey]);
}

export function productJsonLd(input: {
  name: string;
  description: string;
  images: string[];
  url: string;
  price: number | null;
  currency?: string;
  condition?: string | null;
  sku?: string;
  sellerName?: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: input.name,
    description: input.description,
    image: input.images.length > 0 ? input.images : [DEFAULT_OG_IMAGE],
    url: input.url,
    ...(input.sku ? { sku: input.sku } : {}),
    ...(input.condition
      ? {
          itemCondition:
            input.condition === 'new'
              ? 'https://schema.org/NewCondition'
              : 'https://schema.org/UsedCondition',
        }
      : {}),
    offers: {
      '@type': 'Offer',
      price: input.price ?? 0,
      priceCurrency: input.currency ?? 'DZD',
      availability: 'https://schema.org/InStock',
      url: input.url,
      ...(input.sellerName ? { seller: { '@type': 'Organization', name: input.sellerName } } : {}),
    },
  };
}

export function storeJsonLd(input: {
  name: string;
  description?: string;
  url: string;
  logo?: string | null;
  rating?: number;
  ratingCount?: number;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: input.name,
    ...(input.description ? { description: input.description } : {}),
    url: input.url,
    ...(input.logo ? { image: absoluteUrl(input.logo) } : {}),
    ...(input.rating && input.ratingCount
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: input.rating,
            reviewCount: input.ratingCount,
          },
        }
      : {}),
  };
}
