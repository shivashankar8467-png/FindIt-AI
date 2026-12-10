import { GoogleGenAI, Type } from '@google/genai';
import type {
  GeminiItemAnalysis,
  LostFoundItem,
  OwnershipVerificationAssessment,
} from '../src/shared/types.ts';
import { normalizeCategory, type AnalyzeItemInput } from './validation.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function isGeminiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

export async function analyzeItemWithGemini(
  input: AnalyzeItemInput
): Promise<GeminiItemAnalysis> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const promptText = [
    `Analyze this ${input.type} item report for a Lost & Found recovery system.`,
    input.name ? `Reported title: ${input.name}` : '',
    input.description ? `User description: ${input.description}` : '',
    input.location ? `Location: ${input.location}` : '',
    input.dateOccurred ? `Date: ${input.dateOccurred}` : '',
    'Extract structured attributes from both the photograph (if attached) and text.',
    'Choose the single closest category from: Electronics, Bags & Luggage, Keys & IDs, Accessories & Jewelry, Drinkware & Gear, Documents & Books, Clothing, Other.',
    'For suggestedVerificationPrompt, write one short question a true owner could answer to prove ownership without leaking obvious public details.',
  ]
    .filter(Boolean)
    .join('\n');

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (input.imageBase64 && input.mimeType) {
    parts.push({
      inlineData: {
        mimeType: input.mimeType,
        data: input.imageBase64,
      },
    });
  }
  parts.push({ text: promptText });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      systemInstruction:
        'You are a careful Lost & Found intake analyst. Be concrete, factual, and concise. Never invent serial numbers or details not present in the image or text.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          suggestedTitle: { type: Type.STRING },
          category: { type: Type.STRING },
          brandOrModel: { type: Type.STRING },
          primaryColor: { type: Type.STRING },
          distinguishingFeatures: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          aiSummary: { type: Type.STRING },
          suggestedTags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          suggestedVerificationPrompt: { type: Type.STRING },
        },
        required: [
          'suggestedTitle',
          'category',
          'brandOrModel',
          'primaryColor',
          'distinguishingFeatures',
          'aiSummary',
          'suggestedTags',
          'suggestedVerificationPrompt',
        ],
      },
    },
  });

  const parsed = JSON.parse(response.text || '{}') as Record<string, unknown>;
  return {
    suggestedTitle: String(parsed.suggestedTitle || input.name || 'Recovered Item').slice(0, 120),
    category: normalizeCategory(parsed.category),
    brandOrModel: String(parsed.brandOrModel || 'Unknown').slice(0, 80),
    primaryColor: String(parsed.primaryColor || 'Unspecified').slice(0, 50),
    distinguishingFeatures: Array.isArray(parsed.distinguishingFeatures)
      ? parsed.distinguishingFeatures.map((x) => String(x).slice(0, 80)).slice(0, 8)
      : [],
    aiSummary: String(parsed.aiSummary || input.description || '').slice(0, 600),
    suggestedTags: Array.isArray(parsed.suggestedTags)
      ? parsed.suggestedTags.map((x) => String(x).toLowerCase().slice(0, 40)).slice(0, 10)
      : [],
    suggestedVerificationPrompt: String(
      parsed.suggestedVerificationPrompt ||
        'Describe a unique mark, sticker, or inside compartment detail.'
    ).slice(0, 240),
  };
}

export async function rerankMatchesWithGemini(
  target: LostFoundItem,
  candidates: LostFoundItem[]
): Promise<Record<string, { score: number; note: string }>> {
  const ai = getGeminiClient();
  if (!ai || candidates.length === 0) {
    return {};
  }

  const compactCandidates = candidates.slice(0, 10).map((c) => ({
    id: c.id,
    title: c.title,
    category: c.category,
    color: c.color || '',
    brand: c.brand || '',
    location: c.location,
    dateOccurred: c.dateOccurred,
    description: c.description.slice(0, 300),
    tags: (c.tags || []).slice(0, 6),
  }));

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: JSON.stringify({
      target: {
        type: target.type,
        title: target.title,
        category: target.category,
        color: target.color || '',
        brand: target.brand || '',
        location: target.location,
        dateOccurred: target.dateOccurred,
        description: target.description.slice(0, 400),
        tags: (target.tags || []).slice(0, 8),
      },
      candidates: compactCandidates,
    }),
    config: {
      systemInstruction:
        'Score how likely each candidate lost/found item refers to the exact same physical object as the target item (0 = unrelated, 100 = nearly identical). Provide a short 1-sentence note explaining why.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            candidateId: { type: Type.STRING },
            semanticScore: { type: Type.INTEGER },
            note: { type: Type.STRING },
          },
          required: ['candidateId', 'semanticScore', 'note'],
        },
      },
    },
  });

  const rows = JSON.parse(response.text || '[]') as Array<{
    candidateId: string;
    semanticScore: number;
    note: string;
  }>;

  const map: Record<string, { score: number; note: string }> = {};
  for (const row of rows) {
    if (row?.candidateId) {
      map[row.candidateId] = {
        score: Math.max(0, Math.min(100, Number(row.semanticScore) || 0)),
        note: String(row.note || '').slice(0, 140),
      };
    }
  }
  return map;
}

export async function verifyOwnershipWithGemini(params: {
  itemTitle: string;
  itemDescription: string;
  verificationPrompt: string;
  secretDetail: string;
  proofDescription: string;
  verificationAnswer: string;
}): Promise<OwnershipVerificationAssessment> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: JSON.stringify(params),
    config: {
      systemInstruction:
        'You are an impartial Lost & Found ownership verification assistant. Compare the claimant proof and answer against the finder secret detail and item description. Return confidence (0-100), recommendation (approve if >=75, review if 40-74, reject if <40), and concise objective reasoning.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          confidence: { type: Type.INTEGER },
          recommendation: { type: Type.STRING },
          reasoning: { type: Type.STRING },
        },
        required: ['confidence', 'recommendation', 'reasoning'],
      },
    },
  });

  const parsed = JSON.parse(response.text || '{}') as Record<string, unknown>;
  const confidence = Math.max(0, Math.min(100, Number(parsed.confidence) || 50));
  const rawRec = String(parsed.recommendation || 'review').toLowerCase();
  const recommendation: 'approve' | 'review' | 'reject' =
    rawRec === 'approve' || rawRec === 'reject' || rawRec === 'review'
      ? rawRec
      : confidence >= 75
        ? 'approve'
        : confidence >= 40
          ? 'review'
          : 'reject';

  return {
    confidence,
    recommendation,
    reasoning: String(parsed.reasoning || 'Manual review recommended.').slice(0, 480),
  };
}
