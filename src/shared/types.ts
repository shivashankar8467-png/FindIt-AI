export type ItemType = 'lost' | 'found';

export type ItemStatus = 'open' | 'matched' | 'claimed' | 'resolved' | 'archived';

export type ItemCategory =
  | 'Electronics'
  | 'Bags & Luggage'
  | 'Keys & IDs'
  | 'Accessories & Jewelry'
  | 'Drinkware & Gear'
  | 'Documents & Books'
  | 'Clothing'
  | 'Other';

export const ITEM_CATEGORIES: ItemCategory[] = [
  'Electronics',
  'Bags & Luggage',
  'Keys & IDs',
  'Accessories & Jewelry',
  'Drinkware & Gear',
  'Documents & Books',
  'Clothing',
  'Other',
];

export interface LostFoundItem {
  id: string;
  type: ItemType;
  title: string;
  description: string;
  category: ItemCategory | string;
  location: string;
  dateOccurred: string; // YYYY-MM-DD
  photoUrl?: string;
  status: ItemStatus;
  reporterId: string;
  reporterName: string;
  color?: string;
  brand?: string;
  tags?: string[];
  aiSummary?: string;
  verificationPrompt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtIso?: string;
  isDemo?: boolean;
}

export interface ItemMatch {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostOwnerId: string;
  foundOwnerId: string;
  lostItemTitle: string;
  foundItemTitle: string;
  score: number;
  reasons: string[];
  status: 'pending' | 'dismissed' | 'claimed';
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtIso?: string;
}

export interface OwnershipClaim {
  id: string;
  itemId: string;
  itemTitle: string;
  itemType: ItemType;
  claimantId: string;
  claimantName: string;
  itemOwnerId: string;
  proofDescription: string;
  verificationAnswer: string;
  aiConfidence?: number;
  aiReasoning?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewerNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtIso?: string;
}

export interface UserNotification {
  id: string;
  userId: string;
  type: 'match' | 'claim_received' | 'claim_approved' | 'claim_rejected' | 'system';
  title: string;
  message: string;
  relatedItemId?: string;
  matchScore?: number;
  read: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtIso?: string;
}

export interface GeminiItemAnalysis {
  suggestedTitle: string;
  category: ItemCategory;
  brandOrModel: string;
  primaryColor: string;
  distinguishingFeatures: string[];
  aiSummary: string;
  suggestedTags: string[];
  suggestedVerificationPrompt: string;
}

export interface MatchScoreBreakdown {
  visualAndCategory: number;
  textAndTags: number;
  location: number;
  dateProximity: number;
}

export interface MatchCandidateResult {
  candidateId: string;
  candidate: LostFoundItem;
  score: number;
  breakdown: MatchScoreBreakdown;
  reasons: string[];
}

export interface OwnershipVerificationAssessment {
  confidence: number;
  recommendation: 'approve' | 'review' | 'reject';
  reasoning: string;
}
