import type {
  LostFoundItem,
  MatchCandidateResult,
  MatchScoreBreakdown,
} from './types.ts';

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'is', 'was', 'are', 'were', 'it', 'its', 'this', 'that',
  'my', 'i', 'lost', 'found', 'item', 'near', 'around', 'left', 'missing', 'inside',
  'outside', 'has', 'have', 'had', 'very', 'some', 'small', 'large', 'dark', 'light',
]);

export function tokenizeText(text: string | undefined | null): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

export function computeTokenSimilarity(aTokens: string[], bTokens: string[]): number {
  if (aTokens.length === 0 || bTokens.length === 0) return 0;
  const setA = new Set(aTokens);
  const setB = new Set(bTokens);
  let overlap = 0;
  for (const token of setA) {
    if (setB.has(token)) overlap++;
  }
  if (overlap === 0) return 0;
  const jaccard = overlap / (setA.size + setB.size - overlap);
  const overlapCoeff = overlap / Math.min(setA.size, setB.size);
  // Weighted blend favoring meaningful shared identifiers while still penalizing broad mismatches
  return Math.min(1, jaccard * 0.45 + overlapCoeff * 0.55);
}

export function computeDateProximity(
  lostDateStr: string,
  foundDateStr: string
): { score: number; reason: string | null } {
  const lostMs = Date.parse(lostDateStr);
  const foundMs = Date.parse(foundDateStr);
  if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) {
    return { score: 4, reason: null };
  }
  const diffDays = Math.round((foundMs - lostMs) / (1000 * 60 * 60 * 24));
  const absDays = Math.abs(diffDays);

  // If item was found significantly before it was reported lost, reduce confidence
  if (diffDays < -2) {
    const base = absDays <= 5 ? 4 : 1;
    return { score: base, reason: null };
  }

  if (absDays === 0) {
    return { score: 15, reason: 'Reported on the same date' };
  }
  if (absDays <= 2) {
    return { score: 13, reason: `Reported within ${absDays} day${absDays > 1 ? 's' : ''}` };
  }
  if (absDays <= 7) {
    return { score: 9, reason: `Reported within ${absDays} days` };
  }
  if (absDays <= 14) {
    return { score: 5, reason: 'Reported within two weeks' };
  }
  return { score: 1, reason: null };
}

export function computeLocationSimilarity(
  locA: string,
  locB: string
): { score: number; reason: string | null } {
  const normA = locA.trim().toLowerCase();
  const normB = locB.trim().toLowerCase();
  if (!normA || !normB) return { score: 0, reason: null };

  if (normA === normB) {
    return { score: 20, reason: `Exact location match (${locA})` };
  }
  if (normA.includes(normB) || normB.includes(normA)) {
    return { score: 17, reason: `Close location match (${locB})` };
  }

  const tokensA = tokenizeText(normA);
  const tokensB = tokenizeText(normB);
  const sim = computeTokenSimilarity(tokensA, tokensB);
  if (sim >= 0.4) {
    const shared = tokensA.filter((t) => tokensB.includes(t));
    const label = shared.length > 0 ? shared.slice(0, 2).join(' ') : locB;
    return {
      score: Math.round(8 + sim * 10),
      reason: `Overlapping area keywords (${label})`,
    };
  }
  if (sim > 0) {
    return { score: Math.round(4 + sim * 6), reason: null };
  }
  return { score: 2, reason: null };
}

export function computePairMatch(
  target: LostFoundItem,
  candidate: LostFoundItem,
  semanticBoost?: { score: number; note?: string }
): MatchCandidateResult {
  const reasons: string[] = [];

  // 1. Category & Visual Attributes (max 30)
  let visualAndCategory = 0;
  const catMatch =
    target.category.trim().toLowerCase() === candidate.category.trim().toLowerCase();
  if (catMatch) {
    visualAndCategory += 14;
    reasons.push(`Same category (${target.category})`);
  }

  const colorA = (target.color || '').trim().toLowerCase();
  const colorB = (candidate.color || '').trim().toLowerCase();
  if (colorA && colorB && (colorA === colorB || colorA.includes(colorB) || colorB.includes(colorA))) {
    visualAndCategory += 8;
    reasons.push(`Matching color (${candidate.color || target.color})`);
  }

  const brandA = (target.brand || '').trim().toLowerCase();
  const brandB = (candidate.brand || '').trim().toLowerCase();
  if (
    brandA &&
    brandB &&
    brandA !== 'unknown' &&
    brandB !== 'unknown' &&
    (brandA === brandB || brandA.includes(brandB) || brandB.includes(brandA))
  ) {
    visualAndCategory += 8;
    reasons.push(`Brand match (${candidate.brand || target.brand})`);
  }

  // 2. Text & Tag Similarity (max 35)
  const targetTokens = [
    ...tokenizeText(target.title),
    ...tokenizeText(target.description),
    ...tokenizeText(target.aiSummary),
    ...(target.tags || []).flatMap((tag) => tokenizeText(tag)),
  ];
  const candidateTokens = [
    ...tokenizeText(candidate.title),
    ...tokenizeText(candidate.description),
    ...tokenizeText(candidate.aiSummary),
    ...(candidate.tags || []).flatMap((tag) => tokenizeText(tag)),
  ];

  const textSim = computeTokenSimilarity(targetTokens, candidateTokens);
  const titleSim = computeTokenSimilarity(
    tokenizeText(target.title),
    tokenizeText(candidate.title)
  );
  const tagSim = computeTokenSimilarity(
    (target.tags || []).flatMap((t) => tokenizeText(t)),
    (candidate.tags || []).flatMap((t) => tokenizeText(t))
  );

  let textAndTags = Math.round(textSim * 22 + titleSim * 8 + tagSim * 12);
  if (semanticBoost && Number.isFinite(semanticBoost.score)) {
    const clampedBoost = Math.max(0, Math.min(100, semanticBoost.score));
    // Blend deterministic text score (25 max) with Gemini semantic score (10 max)
    const deterministicPart = Math.round(textSim * 14 + titleSim * 6 + tagSim * 7);
    const aiPart = Math.round((clampedBoost / 100) * 10);
    textAndTags = Math.min(35, deterministicPart + aiPart);
    if (semanticBoost.note) {
      reasons.push(semanticBoost.note);
    }
  } else {
    textAndTags = Math.min(35, textAndTags);
  }

  if (titleSim >= 0.45 && !reasons.some((r) => r.startsWith('Strong title'))) {
    reasons.push('Strong title & descriptor alignment');
  } else if (tagSim >= 0.35) {
    reasons.push('Shared visual & feature tags');
  }

  // 3. Location Proximity (max 20)
  const locResult = computeLocationSimilarity(target.location, candidate.location);
  if (locResult.reason) reasons.push(locResult.reason);

  // 4. Date Proximity (max 15)
  const lostDate = target.type === 'lost' ? target.dateOccurred : candidate.dateOccurred;
  const foundDate = target.type === 'found' ? target.dateOccurred : candidate.dateOccurred;
  const dateResult = computeDateProximity(lostDate, foundDate);
  if (dateResult.reason) reasons.push(dateResult.reason);

  const breakdown: MatchScoreBreakdown = {
    visualAndCategory: Math.min(30, visualAndCategory),
    textAndTags: Math.min(35, textAndTags),
    location: Math.min(20, locResult.score),
    dateProximity: Math.min(15, dateResult.score),
  };

  const totalScore = Math.max(
    0,
    Math.min(
      100,
      breakdown.visualAndCategory +
        breakdown.textAndTags +
        breakdown.location +
        breakdown.dateProximity
    )
  );

  return {
    candidateId: candidate.id,
    candidate,
    score: totalScore,
    breakdown,
    reasons: reasons.slice(0, 6),
  };
}

export function rankCandidateMatches(
  target: LostFoundItem,
  allItems: LostFoundItem[],
  semanticBoosts?: Record<string, { score: number; note?: string }>,
  minScore = 25
): MatchCandidateResult[] {
  const oppositeType = target.type === 'lost' ? 'found' : 'lost';
  return allItems
    .filter(
      (item) =>
        item.id !== target.id &&
        item.type === oppositeType &&
        item.status !== 'archived' &&
        item.status !== 'resolved'
    )
    .map((candidate) => computePairMatch(target, candidate, semanticBoosts?.[candidate.id]))
    .filter((result) => result.score >= minScore)
    .sort((a, b) => b.score - a.score);
}
