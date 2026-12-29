'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { track } from '@/lib/track';
import {
  ASSISTANT_ENABLED, ASSISTANT_USES_AI, AssistantError, askAssistant,
  type AssistantAction, type AssistantCard, type AssistantSection,
} from '@/lib/assistant';

type Line = {
  from: 'you' | 'assistant'; text: string; cards?: AssistantCard[]; humanHelp?: boolean; suggestions?: string[];
  actions?: AssistantAction[]; sections?: AssistantSection[]; failed?: boolean;
};
type Saved = { id: string | null; lines: Line[] };

const STORAGE_KEY = 'bk_assistant_chat';
const SUPPORT_EMAIL = 'support@bhramankaro.com';
/** What to tap on the first screen. `say` is sent as the customer's message, so the helper must understand it. */
const TILES = [
  { icon: '🏠', label: 'Stays', say: 'I need a stay' },
  { icon: '🛏️', label: 'PG', say: 'I need a PG' },
  { icon: '🚗', label: 'Car & driver', say: 'Car with driver' },
  { icon: '🪔', label: 'Pandit', say: 'I need a pandit' },
  { icon: '🌿', label: 'Mehndi', say: 'Mehndi artist' },
  { icon: '💄', label: 'Makeup', say: 'Makeup artist' },
  { icon: '🌸', label: 'Decorator', say: 'I need a decorator' },
  { icon: '🎂', label: 'Cakes', say: 'I need a cake' },
];
const QUESTIONS = ['How do refunds work?', 'How do I book?', 'How can I pay?', 'Contact support'];
const EXAMPLES = ['PG in Hyderabad under ₹12,000', 'पूजा के लिए पंडित चाहिए'];
const CHIP = 'min-h-[36px] rounded-full border border-gray-300 bg-white px-3.5 py-1.5 text-left text-sm text-gray-800 '
  + 'hover:border-[#003B95] hover:text-[#003B95] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#003B95]';
/** Work areas, payment steps and print pages stay clear of the chat button. */
const HIDDEN_ON = /^\/(host|vendor|auth|book|builder|broker|messages|pg-dashboard|qr|q|job|supaul\/(share|flyer))(\/|$)|\/(order|book)$/;

export default function AssistantChat() {
  const pathname = usePathname() ?? '/';
  if (!ASSISTANT_ENABLED || HIDDEN_ON.test(pathname)) return null;
  return <Chat pathname={pathname} />;
}

function Chat({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const [compact, setCompact] = useState(false);    // phones: only the icon once the page is scrolled
  const [lines, setLines] = useState<Line[]>([]);
  const [chatId, setChatId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [newCity, setNewCity] = useState(false);    // "Change city" is open, so a typed name is a city
  const [waiting, setWaiting] = useState(false);
  const [full, setFull] = useState(false);          // the chat reached its length limit
  const session = useRef(0);                        // goes up on "New chat", so a late reply is dropped
  const listRef = useRef<HTMLDivElement>(null);
  const askedRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  // The chat lasts as long as the browser tab.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as Saved | null;
      if (saved && Array.isArray(saved.lines)) { setLines(saved.lines); setChatId(saved.id); }
    } catch { /* unreadable: start fresh */ }
  }, []);

  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 80);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  function keep(id: string | null, next: Line[]) {
    setLines(next);
    setChatId(id);
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ id, lines: next })); } catch { /* storage full or blocked */ }
  }

  // Put the latest question at the top, so a long answer is read from its start.
  useEffect(() => {
    const list = listRef.current, asked = askedRef.current;
    if (open && list && asked) list.scrollTop += asked.getBoundingClientRect().top - list.getBoundingClientRect().top - 12;
  }, [open, lines, waiting]);

  useEffect(() => {
    if (open) {
      // On a phone, focusing the box would open the keyboard over the choices.
      if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus();
      else panelRef.current?.focus();
    } else if (returnFocus.current) {
      returnFocus.current = false;
      openerRef.current?.focus();
    }
  }, [open]);

  function close() {
    returnFocus.current = true;
    setOpen(false);
  }

  function newChat() {
    session.current += 1;
    setWaiting(false);
    setFull(false);
    setNewCity(false);
    keep(null, []);
    if (listRef.current) listRef.current.scrollTop = 0;
  }

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || waiting || full) return;
    const mine = session.current;
    const asked: Line[] = [...lines, { from: 'you', text }];
    keep(chatId, asked);
    setDraft('');
    setNewCity(false);
    setWaiting(true);
    try {
      const r = await askAssistant(text, chatId, pathname);
      if (mine !== session.current) return;
      track('chat_message');
      keep(r.conversationId, [...asked, {
        from: 'assistant', text: r.reply, cards: r.cards, humanHelp: r.humanHelp, suggestions: r.suggestions,
        actions: r.actions, sections: r.sections,
      }]);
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

  /** After "Change city", a name on its own ("Forbesganj") is a place; anything longer is a normal message. */
  function sendTyped() {
    const text = draft.trim();
    send(newCity && text && text.split(/\s+/).length <= 2 && !/\d/.test(text) ? `in ${text}` : text);
  }

  const lastAsked = lines.map(l => l.from).lastIndexOf('you');

  return (
    <div className="print:hidden">
      {!open && (
        <button ref={openerRef} type="button" onClick={() => { setOpen(true); track('chat_open'); }} aria-label="Open the BhramanKaro assistant"
          className={`fixed bottom-24 right-4 z-40 flex h-12 items-center justify-center gap-2 rounded-full bg-[#003B95] text-sm font-semibold text-white shadow-lg ring-2 ring-white hover:bg-[#002b6e] focus:outline-none focus-visible:ring-orange-400 sm:right-6 sm:w-auto sm:px-5 ${compact ? 'w-12' : 'px-5'}`}>
          <ChatIcon /> <span className={compact ? 'hidden sm:inline' : ''}>Ask us</span>
        </button>
      )}

      {open && (
        <section ref={panelRef} tabIndex={-1} role="dialog" aria-label="BhramanKaro assistant"
          onKeyDown={e => { if (e.key === 'Escape') close(); }}
          className="chat-in fixed inset-x-0 top-0 z-[60] flex h-[100dvh] flex-col bg-white outline-none sm:inset-x-auto sm:top-auto sm:bottom-6 sm:right-6 sm:h-[min(680px,calc(100vh-48px))] sm:w-[410px] sm:overflow-hidden sm:rounded-3xl sm:border sm:border-gray-200 sm:shadow-2xl">
          <header className="flex items-center gap-2 bg-[#003B95] px-3 sm:px-4 py-3 text-white">
            <Logo className="mr-1 h-10 w-10 flex-none rounded-xl" />
            <div className="min-w-0 flex-1">
              <h2 className="text-[15px] font-bold leading-tight">BhramanKaro assistant</h2>
              <p className="text-xs text-white/85">{ASSISTANT_USES_AI ? 'AI helper. It can make mistakes.' : 'Automatic helper, not a person'}</p>
            </div>
            {lines.length > 0 && (
              <button type="button" onClick={newChat} aria-label="New chat" title="New chat"
                className="flex h-10 w-10 flex-none items-center justify-center rounded-full hover:bg-white/15">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 20h8M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></svg>
              </button>
            )}
            <button type="button" onClick={close} aria-label="Close" className="h-10 w-10 flex-none rounded-full text-lg hover:bg-white/15">✕</button>
          </header>

          <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto overscroll-contain bg-gray-50 px-4 py-5" aria-live="polite">
            {lines.length === 0 && <Welcome onSay={send} />}

            {lines.map((l, i) => l.from === 'you' ? (
              <div key={i} ref={i === lastAsked ? askedRef : undefined} className="flex justify-end">
                <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-[#003B95] px-4 py-2.5 text-sm text-white">
                  <span className="sr-only">You: </span>{l.text}
                </p>
              </div>
            ) : (
              <div key={i} className="flex gap-2">
                <Logo className="mt-0.5 h-7 w-7 flex-none rounded-lg" />
                <div className="min-w-0 flex-1 space-y-2.5">
                  <p className={`inline-block whitespace-pre-wrap break-words rounded-2xl rounded-tl-md border px-4 py-2.5 text-sm leading-relaxed ${
                    l.failed ? 'border-red-200 bg-red-50 text-red-800' : 'border-gray-200 bg-white text-gray-900'}`}>
                    <span className="sr-only">Assistant: </span>{l.text}
                  </p>
                  {!!l.sections?.length && <Sections items={l.sections} />}
                  {!!l.cards?.length && <Results cards={l.cards} onOpen={() => setOpen(false)} />}
                  {l.humanHelp && (
                    <a href={`mailto:${SUPPORT_EMAIL}`}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#003B95] bg-white px-4 text-sm font-semibold text-[#003B95] hover:bg-blue-50">
                      <span aria-hidden>✉️</span> Email our support team
                    </a>
                  )}
                  {i === lines.length - 1 && !waiting && !full && (
                    <>
                      {!!l.suggestions?.length && (
                        <div className="flex flex-wrap gap-2">
                          {l.suggestions.map(s => <button key={s} type="button" onClick={() => send(s)} className={CHIP}>{s}</button>)}
                        </div>
                      )}
                      {!!l.actions?.length && (
                        <NextSteps key={i} actions={l.actions} onSay={send} onLeave={() => setOpen(false)} onCity={setNewCity} />
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}

            {waiting && (
              <div className="flex gap-2">
                <Logo className="mt-0.5 h-7 w-7 flex-none rounded-lg" />
                <p role="status" className="flex items-center gap-1.5 rounded-2xl rounded-tl-md border border-gray-200 bg-white px-4 py-3.5">
                  <span className="sr-only">Looking that up…</span>
                  {[0, 1, 2].map(n => <span key={n} aria-hidden className="chat-dot h-2 w-2 rounded-full bg-[#003B95]" style={{ animationDelay: `${n * 0.15}s` }} />)}
                </p>
              </div>
            )}
          </div>

          <form onSubmit={e => { e.preventDefault(); sendTyped(); }} className="border-t border-gray-200 bg-white p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
            {full ? (
              <button type="button" onClick={newChat} className="h-11 w-full rounded-full bg-[#003B95] text-sm font-semibold text-white hover:bg-[#002b6e]">
                Start a new chat
              </button>
            ) : (
              <div className="flex items-end gap-2 rounded-3xl border border-gray-300 bg-white p-1 pl-4 focus-within:border-[#003B95] focus-within:ring-1 focus-within:ring-[#003B95]">
                <textarea ref={inputRef} value={draft} onChange={e => setDraft(e.target.value)} rows={1} maxLength={1000}
                  aria-label="Your message" placeholder={newCity ? 'Type a city or area' : 'Type your question'}
                  onKeyDown={e => {
                    // isComposing: Enter is also used to confirm a word on Hindi and other keyboards.
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); sendTyped(); }
                  }}
                  className="max-h-28 min-h-[40px] flex-1 resize-none bg-transparent py-2 text-base outline-none sm:text-sm" />
                <button type="submit" disabled={waiting || !draft.trim()} aria-label="Send"
                  className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#003B95] text-white hover:bg-[#002b6e] disabled:bg-gray-200 disabled:text-gray-500">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V5M5 12l7-7 7 7" /></svg>
                </button>
              </div>
            )}
            <p className="mt-2 text-center text-[11px] text-gray-600">
              Never share an OTP, card or Aadhaar number here.{ASSISTANT_USES_AI && ' Messages are processed by an AI provider.'} <Link href="/privacy" className="underline">Privacy</Link>
            </p>
          </form>
        </section>
      )}
    </div>
  );
}

const Logo = ({ className }: { className: string }) => <img src="/logo-mark.svg" alt="" className={className} />;

const ChatIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5 flex-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M21 12a8 8 0 0 1-8 8H4l2-3.2A8 8 0 1 1 21 12Z" /><path d="M9 12h.01M13 12h.01M17 12h.01" />
  </svg>
);

function Welcome({ onSay }: { onSay: (text: string) => void }) {
  return (
    <div>
      <p className="text-xl font-bold text-gray-900">Namaste! What do you need?</p>
      <p className="mt-1 text-sm text-gray-600">Tap one, or type in English, हिन्दी or Hinglish.</p>
      <div className="mt-4 grid grid-cols-4 gap-2">
        {TILES.map(t => (
          <button key={t.label} type="button" onClick={() => onSay(t.say)}
            className="flex min-h-[80px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-gray-200 bg-white px-1 py-2 text-center text-xs font-medium leading-tight text-gray-800 hover:border-[#003B95] hover:text-[#003B95] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#003B95]">
            <span aria-hidden className="text-2xl">{t.icon}</span>{t.label}
          </button>
        ))}
      </div>
      {!ASSISTANT_USES_AI && (
        <button type="button" onClick={() => onSay('Send an enquiry')}
          className="mt-3 flex min-h-[56px] w-full items-center gap-3 rounded-2xl border border-[#003B95] bg-blue-50 px-4 py-2.5 text-left hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#003B95]">
          <span aria-hidden className="text-2xl">📝</span>
          <span>
            <span className="block text-sm font-semibold text-[#003B95]">Send an enquiry</span>
            <span className="block text-xs text-gray-700">Appliances, hotels or anything else. Our team calls you.</span>
          </span>
        </button>
      )}
      <p className="mt-6 text-sm font-semibold text-gray-900">Try asking</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {EXAMPLES.map(s => <button key={s} type="button" onClick={() => onSay(s)} className={CHIP}>{s}</button>)}
      </div>
      <p className="mt-6 text-sm font-semibold text-gray-900">Help with a booking</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {QUESTIONS.map(s => <button key={s} type="button" onClick={() => onSay(s)} className={CHIP}>{s}</button>)}
      </div>
    </div>
  );
}

function Sections({ items }: { items: AssistantSection[] }) {
  return (
    <div className="divide-y divide-gray-200 overflow-hidden rounded-2xl border border-gray-200 bg-white">
      {items.map(s => (
        <details key={s.title} open={items.length === 1} className="group">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-semibold text-gray-900 hover:bg-gray-50 [&::-webkit-details-marker]:hidden">
            {s.title}<span aria-hidden className="text-gray-500 transition-transform group-open:rotate-180">⌄</span>
          </summary>
          <p className="whitespace-pre-wrap px-4 pb-4 text-sm leading-relaxed text-gray-700">{s.text}</p>
        </details>
      ))}
    </div>
  );
}

/** One result fills the width; more sit in a row to swipe, with the next one peeking in. */
function Results({ cards, onOpen }: { cards: AssistantCard[]; onOpen: () => void }) {
  const one = cards.length === 1;
  return (
    <ul className={one ? '' : '-mr-4 flex snap-x gap-3 overflow-x-auto pb-2 pr-4'}>
      {cards.map(c => (
        <li key={`${c.kind}-${c.id}`} className={one ? '' : 'w-[225px] flex-none snap-start'}><ResultCard card={c} onOpen={onOpen} /></li>
      ))}
    </ul>
  );
}

function ResultCard({ card, onOpen }: { card: AssistantCard; onOpen: () => void }) {
  const [broken, setBroken] = useState(false);
  return (
    <Link href={card.href} onClick={onOpen}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white hover:border-[#003B95] hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#003B95]">
      <span className="relative block aspect-[16/10] bg-gray-100">
        {card.imageUrl && !broken
          ? <img src={card.imageUrl} alt="" loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-cover" />
          : <span aria-hidden className="flex h-full items-center justify-center text-4xl">{card.kind === 'stay' ? '🏠' : '🎉'}</span>}
        {card.offer && <span className="absolute bottom-2 left-2 right-2 w-fit rounded-lg bg-green-700 px-2 py-1 text-xs font-semibold text-white">{card.offer}</span>}
      </span>
      <span className="flex flex-1 flex-col p-3">
        <span className="line-clamp-2 text-sm font-semibold leading-snug text-gray-900">{card.title}</span>
        <span className="mt-0.5 truncate text-xs text-gray-600">{card.subtitle}</span>
        <span className="mb-3 mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
          <span className={card.price ? 'font-bold text-gray-900' : 'text-xs text-gray-600'}>{card.price ?? 'Price on request'}</span>
          {!!card.rating && card.ratingCount > 0 && (
            <span className="text-xs text-gray-600">★ {Number(card.rating).toFixed(1)} ({card.ratingCount})</span>
          )}
        </span>
        <span className="mt-auto flex h-10 items-center justify-center rounded-xl bg-[#003B95] text-sm font-semibold text-white group-hover:bg-[#002b6e]">View &amp; book</span>
      </span>
    </Link>
  );
}

function NextSteps({ actions, onSay, onLeave, onCity }: {
  actions: AssistantAction[]; onSay: (text: string) => void; onLeave: () => void; onCity: (choosing: boolean) => void;
}) {
  const [shown, setShown] = useState<string | null>(null);
  const picked = actions.find(a => a.kind === shown);
  const choices = useRef<HTMLDivElement>(null);
  // The choices open under the buttons, often below the visible part of the chat.
  useEffect(() => { choices.current?.scrollIntoView({ block: 'nearest' }); }, [shown]);
  function toggle(kind: string) {
    const next = shown === kind ? null : kind;
    setShown(next);
    onCity(next === 'city');
  }
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {actions.map(a => a.kind === 'link' && a.href ? (
          <Link key={a.kind} href={a.href} onClick={onLeave} className={`${CHIP} flex items-center font-semibold`}>{a.label} →</Link>
        ) : (
          <button key={a.kind} type="button" onClick={() => toggle(a.kind)} aria-expanded={shown === a.kind}
            className={`${CHIP} font-semibold ${shown === a.kind ? 'border-[#003B95] bg-blue-50 text-[#003B95]' : ''}`}>
            <span aria-hidden>{a.kind === 'city' ? '📍' : '₹'}</span> {a.label}
          </button>
        ))}
      </div>
      {picked && (
        <div ref={choices} className="mt-2 flex scroll-mb-4 flex-wrap gap-2 rounded-2xl bg-blue-50 p-2.5">
          {picked.options.map(o => <button key={o} type="button" onClick={() => onSay(o)} className={CHIP}>{o}</button>)}
        </div>
      )}
    </div>
  );
}
