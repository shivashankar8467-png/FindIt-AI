import { describe, expect, it } from 'vitest';
import {
  computeDateProximity,
  computeLocationSimilarity,
  computePairMatch,
  rankCandidateMatches,
  tokenizeText,
} from '../src/shared/matching.ts';
import {
  validateAnalyzeInput,
  validateVerifyOwnershipInput,
} from '../server/validation.ts';
import type { LostFoundItem } from '../src/shared/types.ts';

const baseLost: LostFoundItem = {
  id: 'lost_1',
  type: 'lost',
  title: 'Navy Leather Messenger Satchel',
  description: 'Full-grain navy blue leather satchel with brass buckles lost near ticket hall.',
  category: 'Bags & Luggage',
  location: 'University Commons Ticket Hall',
  dateOccurred: '2026-12-08',
  status: 'open',
  reporterId: 'user_a',
  reporterName: 'Maya',
  color: 'Navy Blue',
  brand: 'Fossil',
  tags: ['leather', 'satchel', 'brass', 'navy'],
};

const strongFound: LostFoundItem = {
  id: 'found_1',
  type: 'found',
  title: 'Dark Navy Leather Shoulder Bag',
  description: 'Found on bench at University Commons ticket hall with brass clasps.',
  category: 'Bags & Luggage',
  location: 'University Commons Ticket Hall',
  dateOccurred: '2026-12-08',
  status: 'open',
  reporterId: 'user_b',
  reporterName: 'Concierge',
  color: 'Navy Blue',
  brand: 'Fossil',
  tags: ['leather', 'brass', 'satchel'],
};

const unrelatedFound: LostFoundItem = {
  id: 'found_2',
  type: 'found',
  title: 'Red Umbrella',
  description: 'Compact folding red umbrella left on subway car.',
  category: 'Other',
  location: 'South Bus Depot',
  dateOccurred: '2026-11-10',
  status: 'open',
  reporterId: 'user_c',
  reporterName: 'Transit',
  color: 'Red',
  brand: 'Totes',
  tags: ['umbrella', 'rain'],
};

describe('Smart Matching Engine', () => {
  it('filters stopwords and short tokens cleanly', () => {
    const tokens = tokenizeText('The navy leather bag was left inside the hall');
    expect(tokens).toContain('navy');
    expect(tokens).toContain('leather');
    expect(tokens).not.toContain('the');
    expect(tokens).not.toContain('was');
  });

  it('scores exact location matches at maximum weight (20)', () => {
    const res = computeLocationSimilarity('Main Library 2F', 'main library 2f');
    expect(res.score).toBe(20);
    expect(res.reason).toBeTruthy();
  });

  it('gives higher date score for same day than weeks apart or negative pre-loss dates', () => {
    const sameDay = computeDateProximity('2026-12-08', '2026-12-08');
    const twoWeeks = computeDateProximity('2026-12-01', '2026-12-14');
    const impossibleOrder = computeDateProximity('2026-12-10', '2026-12-01');
    expect(sameDay.score).toBe(15);
    expect(twoWeeks.score).toBeLessThan(sameDay.score);
    expect(impossibleOrder.score).toBeLessThan(twoWeeks.score);
  });

  it('produces high weighted match score for matching lost and found items', () => {
    const result = computePairMatch(baseLost, strongFound);
    expect(result.score).toBeGreaterThanOrEqual(80);
    expect(result.breakdown.visualAndCategory).toBe(30);
    expect(result.breakdown.location).toBe(20);
    expect(result.breakdown.dateProximity).toBe(15);
    expect(result.reasons.length).toBeGreaterThan(2);
  });

  it('ranks strong candidates first and filters unrelated items below threshold', () => {
    const ranked = rankCandidateMatches(baseLost, [unrelatedFound, strongFound, baseLost], undefined, 30);
    expect(ranked).toHaveLength(1);
    expect(ranked[0].candidateId).toBe('found_1');
  });
});

describe('Server Input Validation', () => {
  it('rejects analyze requests with unsupported image MIME types', () => {
    const invalid = validateAnalyzeInput({
      type: 'lost',
      description: 'Silver watch',
      imageBase64: 'abc123',
      mimeType: 'image/svg+xml',
    });
    expect(invalid.ok).toBe(false);
  });

  it('rejects ownership verification requests with too-short proof', () => {
    const invalid = validateVerifyOwnershipInput({
      itemTitle: 'Watch',
      proofDescription: 'mine',
      verificationAnswer: 'x',
    });
    expect(invalid.ok).toBe(false);
  });
});
