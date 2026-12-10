import { useState } from 'react';
import type { User } from 'firebase/auth';
import { Archive, CheckCircle2, Eye, ShieldAlert, Trash2, XCircle } from 'lucide-react';
import type { ItemStatus, LostFoundItem, OwnershipClaim } from '../shared/types.ts';
import {
  deleteItemRecord,
  reviewOwnershipClaim,
  updateItemStatus,
} from '../lib/firestoreService.ts';

interface AdminDashboardProps {
  items: LostFoundItem[];
  claims: OwnershipClaim[];
  user: User | null;
  isAdmin: boolean;
  demoMode: boolean;
  onSelectItem: (item: LostFoundItem) => void;
  onItemStatusChanged: (itemId: string, status: ItemStatus) => void;
  onItemDeleted: (itemId: string) => void;
  onClaimReviewed: (claimId: string, decision: 'approved' | 'rejected') => void;
}

export function AdminDashboard({
  items,
  claims,
  user,
  isAdmin,
  demoMode,
  onSelectItem,
  onItemStatusChanged,
  onItemDeleted,
  onClaimReviewed,
}: AdminDashboardProps) {
  const [section, setSection] = useState<'reports' | 'claims'>('reports');
  const [statusFilter, setStatusFilter] = useState<'all' | ItemStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isAdmin && !demoMode) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-xl space-y-3">
        <div className="flex items-center gap-2.5 text-red-700">
          <ShieldAlert className="w-5 h-5" aria-hidden="true" />
          <h1 className="text-lg font-bold text-slate-900">Administrator Access Required</h1>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          Sign in with an authorized administrator account to moderate reports, inspect private
          verification claims, and resolve handoffs.
        </p>
      </div>
    );
  }

  const filteredItems = items.filter(
    (item) => statusFilter === 'all' || item.status === statusFilter
  );

  async function handleStatusUpdate(itemId: string, nextStatus: ItemStatus) {
    setError(null);
    setBusyId(itemId);
    try {
      if (user && isAdmin) {
        await updateItemStatus(itemId, nextStatus);
      }
      onItemStatusChanged(itemId, nextStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update item status.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(itemId: string) {
    setError(null);
    setBusyId(itemId);
    try {
      if (user && isAdmin) {
        await deleteItemRecord(itemId);
      }
      onItemDeleted(itemId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete item report.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleClaimDecision(claim: OwnershipClaim, decision: 'approved' | 'rejected') {
    setError(null);
    setBusyId(claim.id);
    try {
      if (user && isAdmin) {
        await reviewOwnershipClaim({
          reviewerUid: user.uid,
          claim,
          decision,
          reviewerNote:
            decision === 'approved'
              ? 'Approved by administrator after verification check.'
              : 'Declined by administrator due to insufficient verification proof.',
        });
      }
      onClaimReviewed(claim.id, decision);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to review claim.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Admin Moderation &amp; Claims Console
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Audit lost and found reports, manage item lifecycle states, and review ownership
            claims.
          </p>
        </div>

        <div className="flex p-1 bg-slate-100 rounded-lg self-start" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={section === 'reports'}
            onClick={() => setSection('reports')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              section === 'reports'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Reports ({items.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'claims'}
            onClick={() => setSection('claims')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              section === 'claims'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Claims ({claims.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          {error}
        </div>
      )}

      {section === 'reports' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
            <span className="text-xs font-semibold text-slate-700">
              All Catalog Reports ({filteredItems.length})
            </span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ItemStatus)}
              aria-label="Filter admin reports by status"
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="matched">Matched</option>
              <option value="claimed">Claimed</option>
              <option value="resolved">Resolved</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{item.title}</p>
                      <p className="text-slate-500">
                        {item.category} &middot; {item.reporterName}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-medium capitalize">
                      <span className={item.type === 'lost' ? 'text-red-700' : 'text-blue-700'}>
                        {item.type}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{item.location}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                      {item.dateOccurred}
                    </td>
                    <td className="py-3 px-4 font-semibold capitalize text-slate-800">
                      {item.status}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectItem(item)}
                          title="Inspect report"
                          aria-label={`Inspect ${item.title}`}
                          className="p-1.5 rounded-lg text-slate-600 hover:text-blue-700 hover:bg-blue-50"
                        >
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        </button>
                        {item.status !== 'resolved' && (
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleStatusUpdate(item.id, 'resolved')}
                            title="Mark resolved"
                            aria-label={`Mark ${item.title} resolved`}
                            className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50"
                          >
                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                        {item.status !== 'archived' && (
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleStatusUpdate(item.id, 'archived')}
                            title="Archive report"
                            aria-label={`Archive ${item.title}`}
                            className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-50"
                          >
                            <Archive className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleDelete(item.id)}
                          title="Delete report"
                          aria-label={`Delete ${item.title}`}
                          className="p-1.5 rounded-lg text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {claims.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600">
              No ownership verification claims submitted yet.
            </div>
          ) : (
            claims.map((claim) => (
              <div
                key={claim.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-900">{claim.itemTitle}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span>Claimant: {claim.claimantName}</span>
                    <span aria-hidden="true">&middot;</span>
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
                    <span className="font-semibold">Verification Answer:</span>{' '}
                    {claim.verificationAnswer}
                  </p>
                  <p className="text-xs text-slate-600">{claim.proofDescription}</p>
                  {typeof claim.aiConfidence === 'number' && (
                    <p className="text-xs font-mono tabular-nums text-blue-700">
                      AI Confidence: {claim.aiConfidence}% &mdash; {claim.aiReasoning}
                    </p>
                  )}
                </div>

                {claim.status === 'pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === claim.id}
                      onClick={() => handleClaimDecision(claim, 'approved')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === claim.id}
                      onClick={() => handleClaimDecision(claim, 'rejected')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 rounded-lg"
                    >
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      Decline
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
