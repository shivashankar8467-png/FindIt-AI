import { useMemo, useState } from 'react';
import { Filter, Plus, Search, X } from 'lucide-react';
import { ITEM_CATEGORIES, type ItemStatus, type ItemType, type LostFoundItem } from '../shared/types.ts';
import { rankCandidateMatches } from '../shared/matching.ts';
import { ItemCard } from './ItemCard.tsx';

interface BrowseItemsViewProps {
  items: LostFoundItem[];
  loading: boolean;
  onSelectItem: (item: LostFoundItem) => void;
  onNavigateReport: (type: ItemType) => void;
}

export function BrowseItemsView({
  items,
  loading,
  onSelectItem,
  onNavigateReport,
}: BrowseItemsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ItemType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ItemStatus>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest'>('newest');

  const matchLookup = useMemo(() => {
    const result: Record<string, { count: number; topScore: number }> = {};
    for (const item of items) {
      const ranked = rankCandidateMatches(item, items, undefined, 45);
      if (ranked.length > 0) {
        result[item.id] = { count: ranked.length, topScore: ranked[0].score };
      }
    }
    return result;
  }, [items]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (item.status === 'archived') return false;
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        item.title,
        item.description,
        item.location,
        item.category,
        item.brand || '',
        item.color || '',
        ...(item.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    return list.sort((a, b) => {
      const dateA = a.dateOccurred || '';
      const dateB = b.dateOccurred || '';
      return sortBy === 'newest' ? dateB.localeCompare(dateA) : dateA.localeCompare(dateB);
    });
  }, [items, searchQuery, typeFilter, categoryFilter, statusFilter, sortBy]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Browse Lost &amp; Found Catalog
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Search active reports, filter by category or status, and inspect smart match pairs.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateReport('lost')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:border-blue-400 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Report Lost
          </button>
          <button
            type="button"
            onClick={() => onNavigateReport('found')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Report Found
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          <div className="lg:col-span-5 relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search item, brand, color, tag, or venue..."
              aria-label="Search lost and found items"
              className="w-full pl-9 pr-8 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="lg:col-span-3 flex p-1 bg-slate-100 rounded-lg" role="group" aria-label="Filter by type">
            {(['all', 'lost', 'found'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors capitalize ${
                  typeFilter === t
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="lg:col-span-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">All Categories</option>
              {ITEM_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2 flex gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ItemStatus)}
              aria-label="Filter by status"
              className="w-full px-2.5 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">All Status</option>
              <option value="open">Open</option>
              <option value="matched">Match Found</option>
              <option value="claimed">Claim Pending</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
            <Filter className="w-3.5 h-3.5" aria-hidden="true" />
            Showing {filtered.length} of {items.filter((i) => i.status !== 'archived').length} reports
          </span>
          <div className="flex items-center gap-2">
            <label htmlFor="sort-select" className="text-slate-500">
              Sort:
            </label>
            <select
              id="sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest')}
              className="text-xs font-medium text-slate-800 bg-transparent focus:outline-none"
            >
              <option value="newest">Newest Date First</option>
              <option value="oldest">Oldest Date First</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
            >
              <div className="aspect-[4/3] bg-slate-100" />
              <div className="p-4 space-y-3">
                <div className="h-3 bg-slate-100 rounded w-1/2" />
                <div className="h-5 bg-slate-100 rounded w-3/4" />
                <div className="h-4 bg-slate-100 rounded w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-base font-semibold text-slate-900">
            No reports match your current filters
          </p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Try clearing your search terms or report a new lost or found belonging to start
            matching.
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setTypeFilter('all');
                setCategoryFilter('all');
                setStatusFilter('all');
              }}
              className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Reset Filters
            </button>
            <button
              type="button"
              onClick={() => onNavigateReport('lost')}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
            >
              Report New Item
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              matchCount={matchLookup[item.id]?.count}
              topMatchScore={matchLookup[item.id]?.topScore}
              onSelect={onSelectItem}
            />
          ))}
        </div>
      )}
    </div>
  );
}
