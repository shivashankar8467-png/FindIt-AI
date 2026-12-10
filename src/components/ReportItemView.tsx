import { useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  ITEM_CATEGORIES,
  type ItemType,
  type LostFoundItem,
  type MatchCandidateResult,
} from '../shared/types.ts';
import {
  compressImageFile,
  createLostFoundItem,
  generateClientId,
  persistMatchAndNotify,
  uploadItemPhoto,
} from '../lib/firestoreService.ts';
import { rankCandidateMatches } from '../shared/matching.ts';

interface ReportItemViewProps {
  defaultType: ItemType;
  user: User | null;
  demoMode: boolean;
  existingItems: LostFoundItem[];
  onItemCreated: (
    item: LostFoundItem,
    matches: MatchCandidateResult[],
    secretDetail?: string
  ) => void;
  onSelectItem: (item: LostFoundItem) => void;
  onRequireAuth: () => void;
}

export function ReportItemView({
  defaultType,
  user,
  demoMode,
  existingItems,
  onItemCreated,
  onSelectItem,
  onRequireAuth,
}: ReportItemViewProps) {
  const [type, setType] = useState<ItemType>(defaultType);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('Electronics');
  const [location, setLocation] = useState('');
  const [dateOccurred, setDateOccurred] = useState(() => new Date().toISOString().slice(0, 10));
  const [color, setColor] = useState('');
  const [brand, setBrand] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [aiSummary, setAiSummary] = useState('');
  const [verificationPrompt, setVerificationPrompt] = useState('');
  const [secretDetail, setSecretDetail] = useState('');

  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>('');
  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [imageBase64, setImageBase64] = useState<string>('');
  const [imageMimeType, setImageMimeType] = useState<string>('');
  const [photoFileName, setPhotoFileName] = useState<string>('');

  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    item: LostFoundItem;
    matches: MatchCandidateResult[];
  } | null>(null);

  async function getAuthHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (user) {
      const token = await user.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid JPEG, PNG, or WebP photograph.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Photograph must be smaller than 10 MB.');
      return;
    }

    try {
      const compressed = await compressImageFile(file);
      setCompressedBlob(compressed.blob);
      setImageBase64(compressed.base64);
      setImageMimeType(compressed.mimeType);
      setPhotoFileName(file.name);
      setPhotoPreviewUrl(`data:${compressed.mimeType};base64,${compressed.base64}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  }

  async function handleAnalyzeWithGemini() {
    setError(null);
    setNotice(null);

    if (!user && !demoMode) {
      onRequireAuth();
      return;
    }

    if (!imageBase64 && description.trim().length < 5 && title.trim().length < 2) {
      setError('Attach a photograph or enter a short description before running AI analysis.');
      return;
    }

    setAnalyzing(true);
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch('/api/analyze-item', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          type,
          name: title,
          description,
          location,
          dateOccurred,
          imageBase64: imageBase64 || undefined,
          mimeType: imageMimeType || undefined,
          demoMode: !user && demoMode,
        }),
      });
      const payload = (await resp.json()) as {
        analysis?: {
          suggestedTitle: string;
          category: string;
          brandOrModel: string;
          primaryColor: string;
          distinguishingFeatures: string[];
          aiSummary: string;
          suggestedTags: string[];
          suggestedVerificationPrompt: string;
        };
        error?: string;
      };

      if (!resp.ok || !payload.analysis) {
        setError(payload.error || 'Gemini analysis unavailable right now.');
        return;
      }

      const a = payload.analysis;
      if (!title.trim() && a.suggestedTitle) setTitle(a.suggestedTitle);
      if (a.category) setCategory(a.category);
      if (a.primaryColor && a.primaryColor !== 'Unspecified') setColor(a.primaryColor);
      if (a.brandOrModel && a.brandOrModel !== 'Unknown') setBrand(a.brandOrModel);
      if (a.suggestedTags?.length) setTagsText(a.suggestedTags.join(', '));
      if (a.aiSummary) {
        setAiSummary(a.aiSummary);
        if (!description.trim()) {
          const features = a.distinguishingFeatures?.length
            ? ` Key details: ${a.distinguishingFeatures.join('; ')}.`
            : '';
          setDescription(`${a.aiSummary}${features}`.slice(0, 1900));
        }
      }
      if (type === 'found' && !verificationPrompt.trim() && a.suggestedVerificationPrompt) {
        setVerificationPrompt(a.suggestedVerificationPrompt);
      }

      setNotice('Gemini analyzed your item details and populated matching attributes below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect to analysis endpoint.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!user && !demoMode) {
      onRequireAuth();
      return;
    }

    if (user && !user.emailVerified) {
      setError('Please verify your email address before submitting a live report.');
      return;
    }

    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    const cleanLoc = location.trim();

    if (cleanTitle.length < 2 || cleanDesc.length < 5 || cleanLoc.length < 2) {
      setError('Please enter a valid item name, description (5+ chars), and location.');
      return;
    }

    if (type === 'found' && secretDetail.trim().length > 0 && secretDetail.trim().length < 2) {
      setError('Private ownership secret must be at least 2 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const parsedTags = tagsText
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 10);

      let uploadedPhotoUrl = '';
      if (user && compressedBlob) {
        try {
          uploadedPhotoUrl = await uploadItemPhoto(user.uid, compressedBlob, photoFileName);
        } catch (storageErr) {
          console.warn('Firebase Storage upload note:', storageErr);
          setNotice(
            'Photo upload to Firebase Storage was skipped (enable Storage rules in Firebase Console to store photos in cloud). Report metadata was still saved.'
          );
        }
      } else if (demoMode && photoPreviewUrl) {
        uploadedPhotoUrl = photoPreviewUrl;
      }

      let savedItem: LostFoundItem;
      if (user) {
        savedItem = await createLostFoundItem(user, {
          type,
          title: cleanTitle,
          description: cleanDesc,
          category,
          location: cleanLoc,
          dateOccurred,
          photoUrl: uploadedPhotoUrl || undefined,
          color: color.trim() || undefined,
          brand: brand.trim() || undefined,
          tags: parsedTags,
          aiSummary: aiSummary.trim() || undefined,
          verificationPrompt: type === 'found' ? verificationPrompt.trim() || undefined : undefined,
          secretDetail: type === 'found' ? secretDetail.trim() || undefined : undefined,
        });
      } else {
        savedItem = {
          id: generateClientId('demo_item'),
          type,
          title: cleanTitle,
          description: cleanDesc,
          category,
          location: cleanLoc,
          dateOccurred,
          photoUrl: uploadedPhotoUrl || undefined,
          status: 'open',
          reporterId: 'demo_user',
          reporterName: 'Demo Visitor',
          color: color.trim() || undefined,
          brand: brand.trim() || undefined,
          tags: parsedTags,
          aiSummary: aiSummary.trim() || undefined,
          verificationPrompt: type === 'found' ? verificationPrompt.trim() || undefined : undefined,
          createdAtIso: new Date().toISOString(),
          isDemo: true,
        };
      }

      // Run smart matching engine
      let matches: MatchCandidateResult[] = [];
      try {
        const headers = await getAuthHeaders();
        const matchResp = await fetch('/api/match-score', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            target: savedItem,
            candidates: existingItems,
            useAiRerank: true,
            demoMode: !user && demoMode,
          }),
        });
        if (matchResp.ok) {
          const matchData = (await matchResp.json()) as { matches?: MatchCandidateResult[] };
          matches = matchData.matches || [];
        } else {
          matches = rankCandidateMatches(savedItem, existingItems);
        }
      } catch {
        matches = rankCandidateMatches(savedItem, existingItems);
      }

      // Persist top matches & notifications in live Firestore mode
      if (user && matches.length > 0) {
        const strongMatches = matches.filter((m) => m.score >= 55).slice(0, 3);
        for (const match of strongMatches) {
          const lostItem = savedItem.type === 'lost' ? savedItem : match.candidate;
          const foundItem = savedItem.type === 'found' ? savedItem : match.candidate;
          await persistMatchAndNotify({
            actorUid: user.uid,
            lostItem,
            foundItem,
            score: match.score,
            reasons: match.reasons,
          });
        }
      }

      onItemCreated(savedItem, matches, secretDetail.trim() || undefined);
      setCreatedResult({ item: savedItem, matches });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save item report.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {type === 'lost' ? 'Report a Lost Item' : 'Report a Found Item'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {type === 'lost'
              ? 'Provide a clear photo, description, date, and location so our matching engine can alert you.'
              : 'Log a recovered item with a private verification detail to prevent false ownership claims.'}
          </p>
        </div>

        <div className="flex p-1 bg-slate-100 rounded-lg self-start" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={type === 'lost'}
            onClick={() => {
              setType('lost');
              setCreatedResult(null);
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              type === 'lost'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Lost Item
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={type === 'found'}
            onClick={() => {
              setType('found');
              setCreatedResult(null);
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              type === 'found'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Found Item
          </button>
        </div>
      </div>

      {createdResult && (
        <div className="bg-white border border-blue-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Report Published: {createdResult.item.title}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {createdResult.matches.length > 0
                    ? `Smart matching found ${createdResult.matches.length} potential candidate${createdResult.matches.length > 1 ? 's' : ''}.`
                    : 'No immediate high-score matches yet. You will be notified when matching reports arrive.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCreatedResult(null)}
              className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
            >
              Submit Another
            </button>
          </div>

          {createdResult.matches.length > 0 && (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              {createdResult.matches.slice(0, 4).map((m) => (
                <div
                  key={m.candidateId}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/40"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums font-bold text-blue-700">
                        {m.score}% match
                      </span>
                      <span aria-hidden="true">&middot;</span>
                      <span>{m.candidate.location}</span>
                      <span aria-hidden="true">&middot;</span>
                      <span className="font-mono tabular-nums">{m.candidate.dateOccurred}</span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">{m.candidate.title}</p>
                    <p className="text-xs text-slate-600">
                      {m.reasons.slice(0, 3).join(' · ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectItem(m.candidate)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    Inspect Match
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        {/* Photograph + Gemini Analysis */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start pb-6 border-b border-slate-200">
          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Item Photograph {type === 'found' ? '(Recommended)' : '(Optional)'}
            </label>
            <label
              htmlFor="item-photo-upload"
              className="block border border-dashed border-slate-300 hover:border-blue-500 rounded-xl overflow-hidden cursor-pointer transition-colors bg-slate-50/60"
            >
              {photoPreviewUrl ? (
                <div className="aspect-[4/3] relative">
                  <img
                    src={photoPreviewUrl}
                    alt="Uploaded item preview"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="aspect-[4/3] flex flex-col items-center justify-center p-4 text-center space-y-2">
                  <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-blue-700">
                    <ImagePlus className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <span className="text-xs font-medium text-slate-700">
                    Click to attach a photo
                  </span>
                  <span className="text-xs text-slate-500">JPEG, PNG, or WebP up to 10 MB</span>
                </div>
              )}
              <input
                id="item-photo-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileSelect}
                className="sr-only"
              />
            </label>
          </div>

          <div className="md:col-span-7 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Gemini Visual &amp; Text Analysis
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Analyze your uploaded photograph and notes with Gemini to auto-extract category,
                color, brand, search tags, and verification prompts.
              </p>
            </div>

            <button
              type="button"
              onClick={handleAnalyzeWithGemini}
              disabled={analyzing}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors disabled:opacity-60"
            >
              {analyzing ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              )}
              {analyzing ? 'Analyzing with Gemini...' : 'Analyze Photo & Text with Gemini'}
            </button>

            {aiSummary && (
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                <p className="font-semibold text-slate-900">AI Extracted Summary</p>
                <p className="leading-relaxed">{aiSummary}</p>
              </div>
            )}
          </div>
        </div>

        {/* Core Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {type === 'lost' ? (
            <div>
              <label htmlFor="item-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Item Name <span className="text-red-700">*</span>
              </label>
              <input
                id="item-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Navy Leather Messenger Satchel"
                maxLength={120}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          ) : (
            <div>
              <label htmlFor="item-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Found Item Summary Title <span className="text-red-700">*</span>
              </label>
              <input
                id="item-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., White Wireless Earbuds Case & Keyring"
                maxLength={120}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          <div>
            <label htmlFor="item-category" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Category <span className="text-red-700">*</span>
            </label>
            <select
              id="item-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {ITEM_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="item-location" className="block text-xs font-semibold text-slate-700 mb-1.5">
              {type === 'lost' ? 'Last Seen Location' : 'Found Location'}{' '}
              <span className="text-red-700">*</span>
            </label>
            <input
              id="item-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Main Library 2nd Floor"
              maxLength={160}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="item-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
              {type === 'lost' ? 'Date Lost' : 'Date Found'}{' '}
              <span className="text-red-700">*</span>
            </label>
            <input
              id="item-date"
              type="date"
              value={dateOccurred}
              onChange={(e) => setDateOccurred(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="item-color" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Primary Color
            </label>
            <input
              id="item-color"
              type="text"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="e.g., Navy Blue"
              maxLength={50}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="item-brand" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Brand / Model
            </label>
            <input
              id="item-brand"
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g., Apple, Fossil, HydroFlask"
              maxLength={80}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div>
          <label htmlFor="item-description" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Detailed Description <span className="text-red-700">*</span>
          </label>
          <textarea
            id="item-description"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe distinguishing marks, accessories, stickers, or circumstances."
            maxLength={2000}
            required
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label htmlFor="item-tags" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Keywords &amp; Tags (comma separated)
          </label>
          <input
            id="item-tags"
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="leather, satchel, brass buckles, library"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        {type === 'found' && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Ownership Verification Setup
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Keep a specific hidden detail private so only the rightful owner can verify it.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="verification-prompt"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Verification Question (Public to Claimants)
                </label>
                <input
                  id="verification-prompt"
                  type="text"
                  value={verificationPrompt}
                  onChange={(e) => setVerificationPrompt(e.target.value)}
                  placeholder="e.g., What initials are inside the front pocket?"
                  maxLength={240}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label
                  htmlFor="secret-detail"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Private Expected Answer (Hidden from Public)
                </label>
                <input
                  id="secret-detail"
                  type="text"
                  value={secretDetail}
                  onChange={(e) => setSecretDetail(e.target.value)}
                  placeholder="e.g., Brass tag reads M.LIN-408"
                  maxLength={500}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-blue-700" aria-hidden="true" />
            <span>{notice}</span>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-slate-500">
            {user
              ? 'Saving directly to Firebase Firestore & running smart match scan.'
              : 'Demonstration Mode: saved locally for session testing.'}
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="w-4 h-4" aria-hidden="true" />
            )}
            {submitting
              ? 'Publishing & Matching...'
              : type === 'lost'
                ? 'Submit Lost Report'
                : 'Submit Found Report'}
          </button>
        </div>
      </form>
    </div>
  );
}
