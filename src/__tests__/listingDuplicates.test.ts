import { describe, expect, it } from 'vitest';
import { areListingTitlesSimilar, normalizeListingTitle, titleTokens } from '@/lib/listingDuplicates';

describe('listing duplicate detection', () => {
  it('normalizes Arabic spelling variants', () => {
    expect(normalizeListingTitle('  قارب صيد جديد  ')).toBe(normalizeListingTitle('قارب صيد جديد'));
    expect(normalizeListingTitle('محرّك')).toBe(normalizeListingTitle('محرك'));
  });

  it('removes common Arabic and French stop words', () => {
    expect(titleTokens('قارب للبيع في الجزائر')).not.toContain('للبيع');
    expect(titleTokens('moteur pour bateau')).not.toContain('pour');
  });

  it('flags exact and strongly overlapping titles', () => {
    expect(areListingTitlesSimilar('Moteur Yamaha 40 CV', 'moteur yamaha 40 cv')).toBe(true);
    expect(areListingTitlesSimilar('قارب صيد خشبي', 'قارب صيد خشبي مستعمل')).toBe(true);
    expect(areListingTitlesSimilar('Moteur Yamaha 40 CV', 'Filet de pêche')).toBe(false);
  });
});
