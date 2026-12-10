import { ArrowRight, Bell, CheckCircle2, FilePlus2, Search, ShieldCheck } from 'lucide-react';
import type {
  ItemMatch,
  ItemType,
  LostFoundItem,
  OwnershipClaim,
  UserNotification,
} from '../shared/types.ts';
import { ItemCard } from './ItemCard.tsx';

interface DashboardOverviewProps {
  items: LostFoundItem[];
  matches: ItemMatch[];
  claims: OwnershipClaim[];
  notifications: UserNotification[];
  onNavigate: (tab: 'browse' | 'report-lost' | 'report-found' | 'notifications' | 'admin') => void;
  onSelectItem: (item: LostFoundItem) => void;
  onReportType: (type: ItemType) => void;
}

export function DashboardOverview({
  items,
  matches,
  claims,
  notifications,
  onNavigate,
  onSelectItem,
  onReportType,
}: DashboardOverviewProps) {
  const activeItems = items.filter((i) => i.status !== 'archived');
  const lostCount = activeItems.filter((i) => i.type === 'lost' && i.status !== 'resolved').length;
  const foundCount = activeItems.filter((i) => i.type === 'found' && i.status !== 'resolved').length;
  const resolvedCount = activeItems.filter((i) => i.status === 'resolved').length;
  const pendingClaimsCount = claims.filter((c) => c.status === 'pending').length;
  const unreadAlerts = notifications.filter((n) => !n.read).length;

  const recentItems = activeItems.slice(0, 3);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Recovery Dashboard</h1>
          <p className="text-sm text-slate-600 mt-1">
            Monitor active lost and found reports, potential smart matches, and pending claims.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onReportType('lost')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:border-blue-400 rounded-lg transition-colors whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
            Report Lost Item
          </button>
          <button
            type="button"
            onClick={() => onReportType('found')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
            Report Found Item
          </button>
        </div>
      </div>

      {/* 4 Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Active Lost Reports</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">{lostCount}</p>
          <p className="text-xs text-slate-500">Awaiting verified return</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Active Found Reports</p>
          <p className="text-2xl font-bold text-blue-700 font-mono tabular-nums">{foundCount}</p>
          <p className="text-xs text-slate-500">Ready for owner matching</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Pending Verifications</p>
          <p className="text-2xl font-bold text-amber-700 font-mono tabular-nums">
            {pendingClaimsCount}
          </p>
          <p className="text-xs text-slate-500">Ownership proofs under review</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Resolved Recoveries</p>
          <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
            {resolvedCount}
          </p>
          <p className="text-xs text-slate-500">Completed item handoffs</p>
        </div>
      </div>

      {/* Two-Column Activity: Potential Matches + Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Potential Smart Matches</h2>
            <button
              type="button"
              onClick={() => onNavigate('browse')}
              className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
            >
              Browse Catalog
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {matches.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 space-y-2">
              <Search className="w-5 h-5 mx-auto text-slate-400" aria-hidden="true" />
              <p>No paired matches recorded yet. Submit or inspect an item to run matching.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {matches.slice(0, 4).map((m) => {
                const targetItem =
                  items.find((i) => i.id === m.foundItemId) ||
                  items.find((i) => i.id === m.lostItemId);
                return (
                  <div
                    key={m.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono tabular-nums font-bold text-blue-700">
                          {m.score}% match
                        </span>
                        <span aria-hidden="true">&middot;</span>
                        <span className="text-slate-500 capitalize">{m.status}</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {m.lostItemTitle} &harr; {m.foundItemTitle}
                      </p>
                      <p className="text-xs text-slate-600 truncate">
                        {m.reasons.slice(0, 3).join(' · ')}
                      </p>
                    </div>
                    {targetItem && (
                      <button
                        type="button"
                        onClick={() => onSelectItem(targetItem)}
                        className="px-3 py-1.5 text-xs font-semibold text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-lg whitespace-nowrap shrink-0 self-start sm:self-center"
                      >
                        Inspect Pair
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Recent Alerts {unreadAlerts > 0 ? `(${unreadAlerts} unread)` : ''}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
            >
              View All
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {notifications.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 space-y-2">
              <Bell className="w-5 h-5 mx-auto text-slate-400" aria-hidden="true" />
              <p>Match alerts and claim updates will appear here.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.slice(0, 4).map((n) => (
                <div key={n.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                      {n.type === 'claim_approved' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                      )}
                      {n.title}
                    </span>
                    {!n.read && <span className="text-blue-700 font-semibold">Unread</span>}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Catalog Reports */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Latest Catalog Submissions</h2>
          <button
            type="button"
            onClick={() => onNavigate('browse')}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            View All Items
          </button>
        </div>

        {recentItems.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
            No items reported yet. Create a lost or found report to get started.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {recentItems.map((item) => (
              <ItemCard key={item.id} item={item} onSelect={onSelectItem} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
