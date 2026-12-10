import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MapPin,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  LostFoundItem,
  MatchCandidateResult,
  OwnershipClaim,
  OwnershipVerificationAssessment,
} from '../shared/types.ts';
import { rankCandidateMatches } from '../shared/matching.ts';
import {
  fetchItemSecretDetail,
  reviewOwnershipClaim,
  submitOwnershipClaim,
} from '../lib/firestoreService.ts';
import { DEMO_SECRETS } from '../lib/demoData.ts';
import { ItemImage } from './ItemImage.tsx';

interface ItemDetailModalProps {
  item: LostFoundItem | null;
  allItems: LostFoundItem[];
  claims: OwnershipClaim[];
  user: User | null;
  isAdmin: boolean;
  demoMode: boolean;
  demoSecrets: Record<string, string>;
  onClose: () => void;
  onSelectItem: (item: LostFoundItem) => void;
  onClaimSubmitted: (claim: OwnershipClaim) => void;
  onClaimReviewed: (claimId: string, decision: 'approved' | 'rejected', note?: string) => void;
  onRequireAuth: () => void;
}

export function ItemDetailModal({
  item,
  allItems,
  claims,
  user,
  isAdmin,
  demoMode,
  demoSecrets,
  onClose,
  onSelectItem,
  onClaimSubmitted,
  onClaimReviewed,
  onRequireAuth,
}: ItemDetailModalProps) {
  const [activeTab, setActiveTab] = useState<'matches' | 'verify'>('matches');
  const [matches, setMatches] = useState<MatchCandidateResult[]>([]);
  const [aiEnhanced, setAiEnhanced] = useState(false);
  const [loadingMatches, setLoadingMatches] = useState(false);

  const [proofDescription, setProofDescription] = useState('');
  const [verificationAnswer, setVerificationAnswer] = useState('');
  const [submittingClaim, setSubmittingClaim] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimSuccess, setClaimSuccess] = useState<string | null>(null);

  const [secretDetail, setSecretDetail] = useState<string | null>(null);
  const [reviewingClaimId, setReviewingClaimId] = useState<string | null>(null);
  const [aiAssessments, setAiAssessments] = useState<
    Record<string, OwnershipVerificationAssessment>
  >({});

  const isOwner = Boolean(
    item && ((user && item.reporterId === user.uid) || (demoMode && !user && item.reporterId === 'demo_user'))
  );
  const canReviewClaims = isOwner || isAdmin || (demoMode && !user);
  const itemClaims = item ? claims.filter((c) => c.itemId === item.id) : [];

  useEffect(() => {
    if (!item) return;
    setActiveTab('matches');
    setClaimError(null);
    setClaimSuccess(null);
    setProofDescription('');
    setVerificationAnswer('');
    setSecretDetail(null);

    // Compute deterministic matches immediately, then optionally enhance via backend
    const initial = rankCandidateMatches(item, allItems, undefined, 25);
    setMatches(initial);
    setAiEnhanced(false);

    let cancelled = false;
    async function enhance() {
      if (!user && !demoMode) return;
      setLoadingMatches(true);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (user) {
          headers.Authorization = `Bearer ${await user.getIdToken()}`;
        }
        const resp = await fetch('/api/match-score', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            target: item,
            candidates: allItems,
            useAiRerank: true,
            demoMode: !user && demoMode,
          }),
        });
        if (!resp.ok || cancelled) return;
        const data = (await resp.json()) as {
          matches?: MatchCandidateResult[];
          aiEnhanced?: boolean;
        };
        if (!cancelled && Array.isArray(data.matches)) {
          setMatches(data.matches);
          setAiEnhanced(Boolean(data.aiEnhanced));
        }
      } catch {
        // Keep deterministic match ranking
      } finally {
        if (!cancelled) setLoadingMatches(false);
      }
    }
    void enhance();

    // Load secret detail strictly if owner or admin
    if (user && (item.reporterId === user.uid || isAdmin)) {
      fetchItemSecretDetail(item.id)
        .then((val) => {
          if (!cancelled && val) setSecretDetail(val);
        })
        .catch(() => {});
    } else if (demoMode && !user) {
      const demoVal = demoSecrets[item.id] || DEMO_SECRETS[item.id] || null;
      if (demoVal) setSecretDetail(demoVal);
    }

    return () => {
      cancelled = true;
    };
  }, [item, allItems, user, isAdmin, demoMode, demoSecrets]);

  if (!item) return null;

  async function handleClaimSubmit(e: FormEvent) {
    e.preventDefault();
    if (!item) return;
    setClaimError(null);
    setClaimSuccess(null);

    if (!user && !demoMode) {
      onRequireAuth();
      return;
    }
    if (user && !user.emailVerified) {
      setClaimError('Verify your email address before submitting an ownership claim.');
      return;
    }
    if (user && item.reporterId === user.uid) {
      setClaimError('You cannot submit a claim on your own report.');
      return;
    }
    if (proofDescription.trim().length < 10 || verificationAnswer.trim().length < 2) {
      setClaimError('Provide at least 10 characters of ownership proof and answer the prompt.');
      return;
    }

    setSubmittingClaim(true);
    try {
      let created: OwnershipClaim;
      if (user) {
        created = await submitOwnershipClaim({
          claimant: user,
          item,
          proofDescription: proofDescription.trim(),
          verificationAnswer: verificationAnswer.trim(),
        });
      } else {
        // Demo mode submission
        let assessment: OwnershipVerificationAssessment | undefined;
        const demoSecret = demoSecrets[item.id] || DEMO_SECRETS[item.id];
        if (demoSecret) {
          try {
            const resp = await fetch('/api/verify-ownership', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                itemTitle: item.title,
                itemDescription: item.description,
                verificationPrompt: item.verificationPrompt || '',
                secretDetail: demoSecret,
                proofDescription: proofDescription.trim(),
                verificationAnswer: verificationAnswer.trim(),
                demoMode: true,
              }),
            });
            if (resp.ok) {
              const data = (await resp.json()) as {
                assessment?: OwnershipVerificationAssessment;
              };
              assessment = data.assessment;
            }
          } catch {
            // ignore AI evaluation error in demo submit
          }
        }
        created = {
          id: `demo_claim_${Date.now()}`,
          itemId: item.id,
          itemTitle: item.title,
          itemType: item.type,
          claimantId: 'demo_user',
          claimantName: 'Demo Visitor',
          itemOwnerId: item.reporterId,
          proofDescription: proofDescription.trim(),
          verificationAnswer: verificationAnswer.trim(),
          aiConfidence: assessment?.confidence,
          aiReasoning: assessment?.reasoning,
          status: 'pending',
          createdAtIso: new Date().toISOString(),
        };
      }

      onClaimSubmitted(created);
      setClaimSuccess('Ownership verification claim submitted for review.');
      setProofDescription('');
      setVerificationAnswer('');
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Unable to submit claim.');
    } finally {
      setSubmittingClaim(false);
    }
  }

  async function handleRunAiVerification(claim: OwnershipClaim) {
    if (!item) return;
    setReviewingClaimId(claim.id);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user) {
        headers.Authorization = `Bearer ${await user.getIdToken()}`;
      }
      const resp = await fetch('/api/verify-ownership', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          itemTitle: item.title,
          itemDescription: item.description,
          verificationPrompt: item.verificationPrompt || '',
          secretDetail: secretDetail || 'No hidden secret recorded; compare against item description.',
          proofDescription: claim.proofDescription,
          verificationAnswer: claim.verificationAnswer,
          demoMode: !user && demoMode,
        }),
      });
      const data = (await resp.json()) as {
        assessment?: OwnershipVerificationAssessment;
        error?: string;
      };
      if (resp.ok && data.assessment) {
        setAiAssessments((prev) => ({ ...prev, [claim.id]: data.assessment! }));
      } else {
        setClaimError(data.error || 'Gemini verification assessment failed.');
      }
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Verification request failed.');
    } finally {
      setReviewingClaimId(null);
    }
  }

  async function handleReviewDecision(claim: OwnershipClaim, decision: 'approved' | 'rejected') {
    setReviewingClaimId(claim.id);
    try {
      if (user) {
        await reviewOwnershipClaim({
          reviewerUid: user.uid,
          claim,
          decision,
          reviewerNote:
            decision === 'approved'
              ? 'Ownership verified against hidden item details.'
              : 'Submitted proof did not match verification criteria.',
        });
      }
      onClaimReviewed(claim.id, decision);
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Unable to update claim status.');
    } finally {
      setReviewingClaimId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-detail-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className={item.type === 'lost' ? 'font-semibold text-red-700' : 'font-semibold text-blue-700'}>
                {item.type === 'lost' ? 'Lost Item' : 'Found Item'}
              </span>
              <span aria-hidden="true">&middot;</span>
              <span>{item.category}</span>
              <span aria-hidden="true">&middot;</span>
              <span className="font-mono tabular-nums">{item.dateOccurred}</span>
            </div>
            <h2 id="item-detail-title" className="text-lg font-bold text-slate-900 truncate mt-0.5">
              {item.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close item inspection"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-5 rounded-xl overflow-hidden border border-slate-200">
              <ItemImage
                src={item.photoUrl}
                alt={item.title}
                title={item.title}
              />
            </div>

            <div className="md:col-span-7 space-y-4">
              <p className="text-sm text-slate-700 leading-relaxed">{item.description}</p>

              <dl className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <dt className="text-slate-500">Location</dt>
                  <dd className="font-medium text-slate-900 mt-0.5 inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    {item.location}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Reported By</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{item.reporterName}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Primary Color</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {item.color || 'Unspecified'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Brand / Model</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {item.brand || 'Unspecified'}
                  </dd>
                </div>
              </dl>

              {item.tags && item.tags.length > 0 && (
                <p className="text-xs text-slate-500 pt-1">
                  Keywords: <span className="text-slate-700">{item.tags.join(' · ')}</span>
                </p>
              )}

              {secretDetail && canReviewClaims && (
                <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-950 space-y-1">
                  <p className="font-semibold inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-blue-700" aria-hidden="true" />
                    Private Verification Key (Visible only to Reporter &amp; Admin)
                  </p>
                  <p>{secretDetail}</p>
                </div>
              )}
            </div>
          </div>

          {/* Sub-tabs: Smart Matches | Ownership Verification */}
          <div className="border-t border-slate-200 pt-5 space-y-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex p-1 bg-slate-100 rounded-lg" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'matches'}
                  onClick={() => setActiveTab('matches')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    activeTab === 'matches'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Smart Matches ({matches.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'verify'}
                  onClick={() => setActiveTab('verify')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    activeTab === 'verify'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ownership Verification ({itemClaims.length})
                </button>
              </div>

              {activeTab === 'matches' && (
                <span className="text-xs text-slate-500 inline-flex items-center gap-1.5">
                  {loadingMatches ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700" aria-hidden="true" />
                      Running Gemini semantic rerank...
                    </>
                  ) : aiEnhanced ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                      Gemini semantic boost applied
                    </>
                  ) : (
                    'Weighted 4-factor matching'
                  )}
                </span>
              )}
            </div>

            {activeTab === 'matches' ? (
              matches.length === 0 ? (
                <div className="p-6 border border-slate-200 rounded-xl text-center text-sm text-slate-600">
                  No opposite-type items scored above 25% yet. New reports will be compared
                  automatically.
                </div>
              ) : (
                <div className="space-y-3">
                  {matches.map((m) => (
                    <div
                      key={m.candidateId}
                      className="p-4 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-blue-300 transition-colors"
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono tabular-nums font-bold text-blue-700">
                            {m.score}% match
                          </span>
                          <span aria-hidden="true">&middot;</span>
                          <span>{m.candidate.type === 'lost' ? 'Lost' : 'Found'}</span>
                          <span aria-hidden="true">&middot;</span>
                          <span>{m.candidate.location}</span>
                          <span aria-hidden="true">&middot;</span>
                          <span className="font-mono tabular-nums">{m.candidate.dateOccurred}</span>
                        </div>
                        <h4 className="text-sm font-semibold text-slate-900">{m.candidate.title}</h4>
                        <p className="text-xs text-slate-600">
                          {m.reasons.join(' · ')}
                        </p>
                        <div className="flex flex-wrap gap-4 pt-1 text-[11px] font-mono tabular-nums text-slate-500">
                          <span>Visual/Cat: {m.breakdown.visualAndCategory}/30</span>
                          <span>Text/Tags: {m.breakdown.textAndTags}/35</span>
                          <span>Location: {m.breakdown.location}/20</span>
                          <span>Date: {m.breakdown.dateProximity}/15</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectItem(m.candidate)}
                        className="px-3.5 py-2 text-xs font-semibold text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                      >
                        Switch to Item
                      </button>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <div className="space-y-5">
                {!isOwner && item.status !== 'resolved' && (
                  <form
                    onSubmit={handleClaimSubmit}
                    className="p-4 border border-slate-200 rounded-xl bg-slate-50/50 space-y-4"
                  >
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Verify Ownership &amp; Submit Claim
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {item.verificationPrompt ||
                          'Provide specific identifying details that only the true owner would know.'}
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="verify-answer"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Verification Answer <span className="text-red-700">*</span>
                      </label>
                      <input
                        id="verify-answer"
                        type="text"
                        value={verificationAnswer}
                        onChange={(e) => setVerificationAnswer(e.target.value)}
                        placeholder="Answer the verification prompt above..."
                        maxLength={500}
                        required
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="proof-desc"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Additional Ownership Proof <span className="text-red-700">*</span>
                      </label>
                      <textarea
                        id="proof-desc"
                        rows={3}
                        value={proofDescription}
                        onChange={(e) => setProofDescription(e.target.value)}
                        placeholder="Include purchase details, contents, unique scratches, or where/when it was misplaced."
                        maxLength={1500}
                        required
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    {claimError && (
                      <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{claimError}</span>
                      </div>
                    )}

                    {claimSuccess && (
                      <div className="flex items-start gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{claimSuccess}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submittingClaim}
                      className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60"
                    >
                      {submittingClaim ? 'Submitting Claim...' : 'Submit Ownership Claim'}
                    </button>
                  </form>
                )}

                {itemClaims.length > 0 && (
                  <div className="space-y-3">
                    <h4 className="text-xs font-semibold text-slate-700">
                      Submitted Claims ({itemClaims.length})
                    </h4>
                    {itemClaims.map((claim) => {
                      const assessment = aiAssessments[claim.id];
                      const conf = assessment?.confidence ?? claim.aiConfidence;
                      const reasoning = assessment?.reasoning ?? claim.aiReasoning;
                      return (
                        <div
                          key={claim.id}
                          className="p-4 border border-slate-200 rounded-xl space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-900">
                              {claim.claimantName}
                            </span>
                            <span
                              className={`font-semibold capitalize ${
                                claim.status === 'approved'
                                  ? 'text-emerald-700'
                                  : claim.status === 'rejected'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {claim.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-700">
                            <span className="font-semibold">Answer:</span> {claim.verificationAnswer}
                          </p>
                          <p className="text-xs text-slate-600">{claim.proofDescription}</p>

                          {typeof conf === 'number' && (
                            <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-100 text-xs text-blue-950">
                              <span className="font-mono tabular-nums font-bold">
                                {conf}% AI verification confidence
                              </span>
                              {reasoning ? ` — ${reasoning}` : ''}
                            </div>
                          )}

                          {canReviewClaims && claim.status === 'pending' && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={reviewingClaimId === claim.id}
                                onClick={() => handleRunAiVerification(claim)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg"
                              >
                                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                                Evaluate with Gemini
                              </button>
                              <button
                                type="button"
                                disabled={reviewingClaimId === claim.id}
                                onClick={() => handleReviewDecision(claim, 'approved')}
                                className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                              >
                                Approve &amp; Resolve
                              </button>
                              <button
                                type="button"
                                disabled={reviewingClaimId === claim.id}
                                onClick={() => handleReviewDecision(claim, 'rejected')}
                                className="px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 rounded-lg"
                              >
                                Decline
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
