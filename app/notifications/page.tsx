'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, type AppNotification } from '@/lib/api';
import { notificationHref, notificationIcon, notificationTimeAgo } from '@/lib/notifications';

export default function NotificationsPage() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [items, setItems] = useState<AppNotification[]>([]);
  const [page, setPage] = useState(0);
  const [last, setLast] = useState(true);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (t: string, p: number) => {
    setLoading(true);
    try {
      const res = await api.getNotifications(t, p, 20);
      setItems((prev) => (p === 0 ? res?.content ?? [] : [...prev, ...(res?.content ?? [])]));
      setLast(res?.last ?? true);
      setPage(p);
    } catch {
      if (p === 0) setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = localStorage.getItem('access_token') ?? '';
    if (!t) {
      window.location.href = '/auth?redirect=/notifications';
      return;
    }
    setToken(t);
    load(t, 0);
  }, [load]);

  function open(n: AppNotification) {
    if (!n.read) {
      api.markNotificationRead(n.id, token).catch(() => {});
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    }
    router.push(notificationHref(n));
  }

  async function markAll() {
    await api.markAllNotificationsRead(token).catch(() => {});
    setItems((prev) => prev.map((x) => ({ ...x, read: true })));
  }

  const hasUnread = items.some((n) => !n.read);

  return (
    <div className="max-w-2xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Notifications</h1>
        {hasUnread && (
          <button onClick={markAll} className="text-sm font-medium text-orange-600 hover:underline">
            Mark all read
          </button>
        )}
      </div>

      {loading && items.length === 0 ? (
        <p className="text-gray-400 text-center py-12">Loading…</p>
      ) : items.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-4xl mb-3">🔔</p>
          <p className="text-gray-500">No notifications yet</p>
        </div>
      ) : (
        <div className="bg-white border rounded-2xl overflow-hidden">
          {items.map((n) => (
            <button key={n.id} onClick={() => open(n)}
              className={`w-full text-left flex gap-3 px-4 py-4 border-b last:border-0 hover:bg-gray-50 transition ${n.read ? '' : 'bg-orange-50/60'}`}>
              <span className="text-xl leading-none mt-0.5">{notificationIcon(n)}</span>
              <span className="flex-1 min-w-0">
                <span className={`block text-sm ${n.read ? 'text-gray-700' : 'text-gray-900 font-semibold'}`}>{n.title}</span>
                <span className="block text-sm text-gray-500 mt-0.5">{n.body}</span>
                <span className="block text-xs text-gray-400 mt-1">{notificationTimeAgo(n.createdAt)}</span>
              </span>
              {!n.read && <span className="w-2 h-2 rounded-full bg-orange-500 mt-2 shrink-0" />}
            </button>
          ))}
        </div>
      )}

      {!last && (
        <div className="text-center mt-4">
          <button onClick={() => load(token, page + 1)} disabled={loading}
            className="text-sm font-medium text-orange-600 border border-orange-200 rounded-xl px-5 py-2 hover:bg-orange-50 disabled:opacity-50">
            {loading ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </div>
  );
}
