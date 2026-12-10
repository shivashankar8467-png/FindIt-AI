import { ITEM_CATEGORIES, type ItemCategory, type LostFoundItem } from '../src/shared/types.ts';

export interface AnalyzeItemInput {
  type: 'lost' | 'found';
  name?: string;
  description?: string;
  location?: string;
  dateOccurred?: string;
  imageBase64?: string;
  mimeType?: string;
  demoMode?: boolean;
}

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function validateAnalyzeInput(body: unknown): {
  ok: true;
  data: AnalyzeItemInput;
} | {
  ok: false;
  error: string;
} {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid JSON request payload.' };
  }
  const raw = body as Record<string, unknown>;
  const type = raw.type === 'found' ? 'found' : raw.type === 'lost' ? 'lost' : null;
  if (!type) {
    return { ok: false, error: 'Item type must be "lost" or "found".' };
  }

  const name = sanitizeString(raw.name, 120);
  const description = sanitizeString(raw.description, 2000);
  const location = sanitizeString(raw.location, 160);
  const dateOccurred = sanitizeString(raw.dateOccurred, 20);
  const imageBase64 = typeof raw.imageBase64 === 'string' ? raw.imageBase64.trim() : '';
  const mimeType = typeof raw.mimeType === 'string' ? raw.mimeType.trim().toLowerCase() : '';
  const demoMode = raw.demoMode === true;

  if (!imageBase64 && description.length < 5 && name.length < 2) {
    return {
      ok: false,
      error: 'Provide an item photograph or at least a short description to analyze.',
    };
  }

  if (imageBase64) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      return {
        ok: false,
        error: 'Unsupported image MIME type. Use JPEG, PNG, WebP, or GIF.',
      };
    }
    // ~6MB base64 cap
    if (imageBase64.length > 8_500_000) {
      return {
        ok: false,
        error: 'Image exceeds maximum size limit (6 MB).',
      };
    }
  }

  return {
    ok: true,
    data: {
      type,
      name,
      description,
      location,
      dateOccurred,
      imageBase64: imageBase64 || undefined,
      mimeType: mimeType || undefined,
      demoMode,
    },
  };
}

export function normalizeCategory(value: unknown): ItemCategory {
  if (typeof value === 'string') {
    const matched = ITEM_CATEGORIES.find(
      (cat) => cat.toLowerCase() === value.trim().toLowerCase()
    );
    if (matched) return matched;
  }
  return 'Other';
}

export function validateMatchRequest(body: unknown): {
  ok: true;
  target: LostFoundItem;
  candidates: LostFoundItem[];
  useAiRerank: boolean;
  demoMode: boolean;
} | {
  ok: false;
  error: string;
} {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid match request payload.' };
  }
  const raw = body as Record<string, unknown>;
  if (!raw.target || typeof raw.target !== 'object' || !Array.isArray(raw.candidates)) {
    return { ok: false, error: 'Match request requires a target item and candidates array.' };
  }
  const target = raw.target as LostFoundItem;
  if (!target.id || !target.title || !target.type) {
    return { ok: false, error: 'Target item is missing required fields.' };
  }
  const candidates = (raw.candidates as LostFoundItem[]).slice(0, 40);
  return {
    ok: true,
    target,
    candidates,
    useAiRerank: raw.useAiRerank !== false,
    demoMode: raw.demoMode === true,
  };
}

export function validateVerifyOwnershipInput(body: unknown): {
  ok: true;
  data: {
    itemTitle: string;
    itemDescription: string;
    verificationPrompt: string;
    secretDetail: string;
    proofDescription: string;
    verificationAnswer: string;
    demoMode: boolean;
  };
} | {
  ok: false;
  error: string;
} {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid verification payload.' };
  }
  const raw = body as Record<string, unknown>;
  const itemTitle = sanitizeString(raw.itemTitle, 120);
  const itemDescription = sanitizeString(raw.itemDescription, 2000);
  const verificationPrompt = sanitizeString(raw.verificationPrompt, 240);
  const secretDetail = sanitizeString(raw.secretDetail, 500);
  const proofDescription = sanitizeString(raw.proofDescription, 1500);
  const verificationAnswer = sanitizeString(raw.verificationAnswer, 500);

  if (proofDescription.length < 10 || verificationAnswer.length < 2) {
    return {
      ok: false,
      error: 'Please provide both ownership proof (10+ characters) and a verification answer.',
    };
  }

  return {
    ok: true,
    data: {
      itemTitle,
      itemDescription,
      verificationPrompt,
      secretDetail,
      proofDescription,
      verificationAnswer,
      demoMode: raw.demoMode === true,
    },
  };
}
