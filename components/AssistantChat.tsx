'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ASSISTANT_ENABLED, ASSISTANT_USES_AI, AssistantError, askAssistant, type AssistantCard } from '@/lib/assistant';

type Line = { from: 'you' | 'assistant'; text: string; cards?: AssistantCard[]; humanHelp?: boolean; suggestions?: string[]; failed?: boolean };
type Saved = { id: string | null; lines: Line[] };

const STORAGE_KEY = 'bk_assistant_chat';
const SUPPORT_EMAIL = 'support@bhramankaro.com';
const SUGGESTIONS = ['PG in Hyderabad under ₹12,000', 'Makeup artist for a wedding', 'पूजा के लिए पंडित चाहिए', 'How do refunds work?'];
/** Work areas, payment steps and print pages stay clear of the chat button. */
const HIDDEN_ON = /^\/(host|vendor|auth|book|builder|broker|messages|pg-dashboard|qr|q)(\/|$)|\/(order|book)$/;

export default function AssistantChat() {
  const pathname = usePathname() ?? '/';
  if (!ASSISTANT_ENABLED || HIDDEN_ON.test(pathname)) return null;
  return <Chat pathname={pathname} />;
}

function Chat({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [chatId, setChatId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [full, setFull] = useState(false);          // the chat reached its length limit
  const session = useRef(0);                        // goes up on "New chat", so a late reply is dropped
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  // The chat lasts as long as the browser tab.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as Saved | null;
      if (saved && Array.isArray(saved.lines)) { setLines(saved.lines); setChatId(saved.id); }
    } catch { /* unreadable: start fresh */ }
  }, []);

  function keep(id: string | null, next: Line[]) {
    setLines(next);
    setChatId(id);
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ id, lines: next })); } catch { /* storage full or blocked */ }
  }

  useEffect(() => { if (open) endRef.current?.scrollIntoView({ block: 'end' }); }, [open, lines, waiting]);
  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);

  function close() {
    setOpen(false);
    openerRef.current?.focus();
  }

  function newChat() {
    session.current += 1;
    setWaiting(false);
    setFull(false);
    keep(null, []);
    inputRef.current?.focus();
  }

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || waiting || full) return;
    const mine = session.current;
    const asked: Line[] = [...lines, { from: 'you', text }];
    keep(chatId, asked);
    setDraft('');
    setWaiting(true);
    try {
      const r = await askAssistant(text, chatId, pathname);
      if (mine !== session.current) return;
      keep(r.conversationId, [...asked, { from: 'assistant', text: r.reply, cards: r.cards, humanHelp: r.humanHelp, suggestions: r.suggestions }]);
    } catch (e) {
      if (mine !== session.current) return;
      const error = e instanceof AssistantError ? e : new AssistantError('Something went wrong. Please try again.', 0);
      if (error.status === 409) setFull(true);
      setDraft(text);                               // keep their words so they can resend
      keep(chatId, [...lines, { from: 'assistant', text: error.message, failed: true }]);
    } finally {
      if (mine === session.current) setWaiting(false);
    }
  }

  return (
    <div className="print:hidden">
      {!open && (
        <button ref={openerRef} type="button" onClick={() => setOpen(true)} aria-label="Open the BhramanKaro assistant"
          className="fixed bottom-24 right-4 sm:right-6 z-40 flex items-center gap-2 rounded-full bg-[#003B95] px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-[#002b6e] focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400">
          <span aria-hidden>💬</span> Ask us
        </button>
      )}

      {open && (
        <section role="dialog" aria-label="BhramanKaro assistant"
          onKeyDown={e => { if (e.key === 'Escape') close(); }}
          className="fixed inset-0 z-[60] flex flex-col bg-white sm:inset-auto sm:bottom-6 sm:right-6 sm:h-[min(620px,calc(100vh-48px))] sm:w-[390px] sm:rounded-2xl sm:border sm:border-gray-200 sm:shadow-2xl sm:overflow-hidden">
          <header className="flex items-center gap-2 bg-[#003B95] px-4 py-3 text-white">
            <div className="flex-1">
              <h2 className="text-sm font-bold">BhramanKaro assistant</h2>
              <p className="text-xs text-white/80">{ASSISTANT_USES_AI ? 'AI helper. It can make mistakes.' : 'Automatic helper, not a person'}</p>
            </div>
            {lines.length > 0 && (
              <button type="button" onClick={newChat} className="rounded-full px-3 py-1.5 text-xs font-semibold hover:bg-white/15">New chat</button>
            )}
            <button type="button" onClick={close} aria-label="Close" className="h-9 w-9 rounded-full hover:bg-white/15">✕</button>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
            {lines.length === 0 && (
              <div>
                <p className="text-sm text-gray-800">Namaste! Tell me what you need, in English, Hindi or Hinglish.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SUGGESTIONS.map(s => (
                    <button key={s} type="button" onClick={() => send(s)} disabled={waiting}
                      className="rounded-full border border-gray-300 px-3 py-1.5 text-left text-sm text-gray-800 hover:border-[#003B95] hover:text-[#003B95]">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {lines.map((l, i) => (
              <div key={i} className={l.from === 'you' ? 'flex justify-end' : ''}>
                <div className={l.from === 'you' ? 'max-w-[85%]' : ''}>
                  <p className={`inline-block whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm ${
                    l.from === 'you' ? 'bg-[#003B95] text-white' : l.failed ? 'bg-red-50 text-red-800' : 'bg-gray-100 text-gray-900'}`}>
                    <span className="sr-only">{l.from === 'you' ? 'You: ' : 'Assistant: '}</span>{l.text}
                  </p>
                  {!!l.cards?.length && (
                    <ul className="mt-2 space-y-2">
                      {l.cards.map(c => <li key={`${c.kind}-${c.id}`}><ResultCard card={c} onOpen={() => setOpen(false)} /></li>)}
                    </ul>
                  )}
                  {l.humanHelp && (
                    <a href={`mailto:${SUPPORT_EMAIL}`}
                      className="mt-2 inline-block rounded-full border border-[#003B95] px-4 py-2 text-sm font-semibold text-[#003B95] hover:bg-blue-50">
                      Email our support team
                    </a>
                  )}
                  {!!l.suggestions?.length && i === lines.length - 1 && !waiting && !full && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {l.suggestions.map(s => (
                        <button key={s} type="button" onClick={() => send(s)}
                          className="rounded-full border border-gray-300 px-3 py-1.5 text-left text-sm text-gray-800 hover:border-[#003B95] hover:text-[#003B95]">
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {waiting && <p role="status" className="text-sm text-gray-500 animate-pulse">Looking that up…</p>}
            <div ref={endRef} />
          </div>

          <form onSubmit={e => { e.preventDefault(); send(draft); }} className="border-t border-gray-200 p-3">
            {full ? (
              <button type="button" onClick={newChat} className="w-full rounded-xl bg-orange-500 py-2.5 text-sm font-semibold text-white hover:bg-orange-600">
                Start a new chat
              </button>
            ) : (
              <div className="flex items-end gap-2">
                <textarea ref={inputRef} value={draft} onChange={e => setDraft(e.target.value)} rows={1} maxLength={1000}
                  aria-label="Your message" placeholder="Type your question"
                  onKeyDown={e => {
                    // isComposing: Enter is also used to confirm a word on Hindi and other keyboards.
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(draft); }
                  }}
                  className="max-h-28 min-h-[44px] flex-1 resize-none rounded-xl border border-gray-300 px-3 py-2.5 text-base sm:text-sm outline-none focus:border-[#003B95]" />
                <button type="submit" disabled={waiting || !draft.trim()}
                  className="h-11 rounded-xl bg-orange-500 px-4 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50">Send</button>
              </div>
            )}
            <p className="mt-2 text-[11px] text-gray-500">
              Never share an OTP, card or Aadhaar number here.{ASSISTANT_USES_AI && ' Messages are processed by an AI provider.'} <Link href="/privacy" className="underline">Privacy</Link>
            </p>
          </form>
        </section>
      )}
    </div>
  );
}

function ResultCard({ card, onOpen }: { card: AssistantCard; onOpen: () => void }) {
  const [broken, setBroken] = useState(false);
  return (
    <Link href={card.href} onClick={onOpen}
      className="flex gap-3 rounded-xl border border-gray-200 p-2 hover:border-[#003B95] hover:shadow-sm">
      {card.imageUrl && !broken
        ? <img src={card.imageUrl} alt="" loading="lazy" onError={() => setBroken(true)} className="h-16 w-16 flex-none rounded-lg bg-gray-100 object-cover" />
        : <span aria-hidden className="flex h-16 w-16 flex-none items-center justify-center rounded-lg bg-gray-100 text-2xl">{card.kind === 'stay' ? '🏠' : '🎉'}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-gray-900">{card.title}</span>
        <span className="block truncate text-xs text-gray-500">{card.subtitle}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-3 text-xs">
          {card.price && <span className="font-semibold text-gray-900">{card.price}</span>}
          {!!card.rating && card.ratingCount > 0 && (
            <span className="text-gray-600">★ {Number(card.rating).toFixed(1)} ({card.ratingCount})</span>
          )}
        </span>
      </span>
    </Link>
  );
}
