'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type AppNotification } from '@/lib/api';
import { notificationHref, notificationIcon, notificationTimeAgo } from '@/lib/notifications';

const POLL_MS = 30_000;

/**
 * Bell with unread badge. Desktop: opens a dropdown of the latest notifications.
 * Compact (mobile top bar): links straight to /notifications.
 */
export default function NotificationBell({ dark = false, compact = false }: { dark?: boolean; compact?: boolean }) {
  const router = useRouter();
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const refreshCount = useCallback(() => {
    if (typeof window === 'undefined' || !localStorage.getItem('access_token')) return;
    if (document.visibilityState === 'hidden') return;
    api.getNotificationUnreadCount(localStorage.getItem('access_token') || '')
      .then((r) => setCount(r?.count ?? 0))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshCount();
    const t = setInterval(refreshCount, POLL_MS);
    document.addEventListener('visibilitychange', refreshCount);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', refreshCount);
    };
  }, [refreshCount]);

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next) return;
    setLoading(true);
    try {
      const page = await api.getNotifications(localStorage.getItem('access_token') || '', 0, 10);
      setItems(page?.content ?? []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  function openItem(n: AppNotification) {
    const token = localStorage.getItem('access_token') || '';
    if (!n.read) {
      api.markNotificationRead(n.id, token).catch(() => {});
      setCount((c) => Math.max(0, c - 1));
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    }
    setOpen(false);
    router.push(notificationHref(n));
  }

  async function markAll() {
    await api.markAllNotificationsRead(localStorage.getItem('access_token') || '').catch(() => {});
    setCount(0);
    setItems((prev) => prev.map((x) => ({ ...x, read: true })));
  }

  const iconClass = dark ? 'text-gray-400 hover:text-white' : 'text-white/70 hover:text-white';
  const bell = (
    <>
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
          d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
      </svg>
      {count > 0 && (
        <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[9px] font-bold rounded-full min-w-[16px] h-4 flex items-center justify-center px-1">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </>
  );

  if (compact) {
    return (
      <Link href="/notifications" className={`relative p-2 transition ${iconClass}`} aria-label="Notifications">
        {bell}
      </Link>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button onClick={toggle} className={`relative p-2 transition ${iconClass}`} title="Notifications" aria-label="Notifications">
        {bell}
      </button>
      {open && (
        <div className="absolute right-0 top-11 w-80 bg-white border rounded-2xl shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b">
            <p className="text-sm font-semibold text-gray-900">Notifications</p>
            {count > 0 && (
              <button onClick={markAll} className="text-xs font-medium text-orange-600 hover:underline">
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {loading ? (
              <p className="px-4 py-6 text-sm text-gray-400 text-center">Loading…</p>
            ) : items.length === 0 ? (
              <p className="px-4 py-6 text-sm text-gray-400 text-center">No notifications yet</p>
            ) : (
              items.map((n) => (
                <button key={n.id} onClick={() => openItem(n)}
                  className={`w-full text-left flex gap-3 px-4 py-3 border-b last:border-0 hover:bg-gray-50 transition ${n.read ? '' : 'bg-orange-50/60'}`}>
                  <span className="text-lg leading-none mt-0.5">{notificationIcon(n)}</span>
                  <span className="flex-1 min-w-0">
                    <span className={`block text-sm truncate ${n.read ? 'text-gray-700' : 'text-gray-900 font-semibold'}`}>{n.title}</span>
                    <span className="block text-xs text-gray-500 line-clamp-2">{n.body}</span>
                    <span className="block text-[11px] text-gray-400 mt-0.5">{notificationTimeAgo(n.createdAt)}</span>
                  </span>
                  {!n.read && <span className="w-2 h-2 rounded-full bg-orange-500 mt-1.5 shrink-0" />}
                </button>
              ))
            )}
          </div>
          <Link href="/notifications" onClick={() => setOpen(false)}
            className="block text-center text-sm font-medium text-orange-600 py-2.5 border-t hover:bg-gray-50">
            See all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
