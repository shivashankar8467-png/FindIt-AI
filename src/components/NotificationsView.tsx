import { Bell, Check, ExternalLink } from 'lucide-react';
import type { LostFoundItem, UserNotification } from '../shared/types.ts';

interface NotificationsViewProps {
  notifications: UserNotification[];
  items: LostFoundItem[];
  onMarkRead: (notificationId: string) => void;
  onSelectItem: (item: LostFoundItem) => void;
}

export function NotificationsView({
  notifications,
  items,
  onMarkRead,
  onSelectItem,
}: NotificationsViewProps) {
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Match &amp; Claim Notifications
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Real-time alerts when smart matching detects a candidate or an ownership claim is
            updated.
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums font-semibold text-blue-700">
          {unreadCount} unread alert{unreadCount === 1 ? '' : 's'}
        </span>
      </div>

      {notifications.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <Bell className="w-6 h-6 text-slate-400 mx-auto" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-900">No notifications yet</p>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            When a submitted lost or found report matches another listing or receives a claim, you
            will see an alert here.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {notifications.map((notif) => {
            const linkedItem = notif.relatedItemId
              ? items.find((i) => i.id === notif.relatedItemId)
              : undefined;

            return (
              <div
                key={notif.id}
                className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  notif.read ? 'bg-white' : 'bg-blue-50/40'
                }`}
              >
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-blue-700 capitalize">
                      {notif.type.replace('_', ' ')}
                    </span>
                    {typeof notif.matchScore === 'number' && (
                      <>
                        <span aria-hidden="true">&middot;</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-800">
                          {notif.matchScore}% match
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">&middot;</span>
                    <span>{notif.read ? 'Read' : 'Unread'}</span>
                  </div>
                  <h2 className="text-sm font-semibold text-slate-900">{notif.title}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{notif.message}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {linkedItem && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!notif.read) onMarkRead(notif.id);
                        onSelectItem(linkedItem);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Open Item
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                  {!notif.read && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(notif.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
