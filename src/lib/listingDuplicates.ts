import type { Listing } from '@/lib/types';

export type ListingDuplicate = Pick<
  Listing,
  'id' | 'title' | 'listing_number' | 'wilaya' | 'created_at'
>;

const STOP_WORDS = new Set([
  'في', 'من', 'على', 'مع', 'الى', 'او', 'و', 'للبيع', 'بيع', 'شراء',
  'جديد', 'جديده', 'مستعمل', 'مستعمله', 'بحري', 'بحريه',
  'de', 'du', 'des', 'a', 'au', 'aux', 'en', 'et', 'pour', 'avec', 'le', 'la', 'les',
  'sale', 'for', 'the', 'and', 'with', 'new', 'used', 'occasion', 'neuf',
]);

/**
 * Normalizes Arabic/Latin titles so spelling variants (hamza, taa marbuta,
 * diacritics, punctuation) do not hide an obvious duplicate.
 */
export function normalizeListingTitle(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\u0600-\u06FFa-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function titleTokens(value: string): string[] {
  const normalized = normalizeListingTitle(value);
  const tokens = normalized.split(' ').filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
  return tokens.length > 0 ? tokens : normalized.split(' ').filter(Boolean);
}

/**
 * Conservative similarity check used only for a warning (not a hard block):
 * exact normalized titles, contained titles, or a strong token overlap.
 */
export function areListingTitlesSimilar(a: string, b: string): boolean {
  const normalizedA = normalizeListingTitle(a);
  const normalizedB = normalizeListingTitle(b);
  if (!normalizedA || !normalizedB) return false;
  if (normalizedA === normalizedB) return true;

  if (
    normalizedA.length >= 8
    && normalizedB.length >= 8
    && (normalizedA.includes(normalizedB) || normalizedB.includes(normalizedA))
  ) {
    return true;
  }

  const tokensA = new Set(titleTokens(a));
  const tokensB = new Set(titleTokens(b));
  if (tokensA.size === 0 || tokensB.size === 0) return false;

  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) intersection += 1;
  }
  const union = tokensA.size + tokensB.size - intersection;
  if (union > 0 && intersection / union >= 0.6) return true;

  const smaller = tokensA.size <= tokensB.size ? tokensA : tokensB;
  const larger = tokensA.size <= tokensB.size ? tokensB : tokensA;
  if (smaller.size < 2) return false;

  for (const token of smaller) {
    if (!larger.has(token)) return false;
  }
  return true;
}
