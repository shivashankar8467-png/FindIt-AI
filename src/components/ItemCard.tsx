import { ArrowRight, CheckCircle2, MapPin, ShieldCheck } from 'lucide-react';
import type { LostFoundItem } from '../shared/types.ts';
import { ItemImage } from './ItemImage.tsx';

interface ItemCardProps {
  item: LostFoundItem;
  matchCount?: number;
  topMatchScore?: number;
  onSelect: (item: LostFoundItem) => void;
}

const STATUS_LABEL: Record<string, { label: string; textClass: string }> = {
  open: { label: 'Open', textClass: 'text-blue-700' },
  matched: { label: 'Match Found', textClass: 'text-amber-700' },
  claimed: { label: 'Claim Pending', textClass: 'text-amber-800' },
  resolved: { label: 'Resolved', textClass: 'text-emerald-700' },
  archived: { label: 'Archived', textClass: 'text-slate-500' },
};

export function ItemCard({ item, matchCount, topMatchScore, onSelect }: ItemCardProps) {
  const statusMeta = STATUS_LABEL[item.status] || STATUS_LABEL.open;

  return (
    <article className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col transition-colors hover:border-blue-300">
      <ItemImage
        src={item.photoUrl}
        alt={`${item.type === 'lost' ? 'Lost' : 'Found'} item: ${item.title}`}
        title={item.title}
      />

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-2">
          {/* Quiet unboxed metadata line */}
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex items-center gap-1.5 truncate">
              <span
                className={`font-semibold ${
                  item.type === 'lost' ? 'text-red-700' : 'text-blue-700'
                }`}
              >
                {item.type === 'lost' ? 'Lost' : 'Found'}
              </span>
              <span aria-hidden="true">&middot;</span>
              <span className="truncate">{item.category}</span>
            </div>
            <span className="font-mono tabular-nums shrink-0">{item.dateOccurred}</span>
          </div>

          <h3 className="text-base font-semibold text-slate-900 leading-snug line-clamp-1">
            {item.title}
          </h3>

          <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">
            {item.description}
          </p>
        </div>

        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.location}</span>
            </span>
            <span className={`font-medium shrink-0 ${statusMeta.textClass}`}>
              {item.status === 'resolved' && (
                <CheckCircle2 className="w-3.5 h-3.5 inline mr-1 -mt-0.5" aria-hidden="true" />
              )}
              {statusMeta.label}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            {typeof topMatchScore === 'number' && topMatchScore >= 40 ? (
              <span className="text-xs font-medium text-blue-700 font-mono tabular-nums">
                {topMatchScore}% top match{matchCount && matchCount > 1 ? ` (${matchCount})` : ''}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                {item.type === 'found' ? 'Verification gated' : `By ${item.reporterName}`}
              </span>
            )}

            <button
              type="button"
              onClick={() => onSelect(item)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Inspect
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
