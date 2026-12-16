'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import {
  CATEGORY_BY_TYPE, POPULAR_CITIES, SearchLocation, currentPosition,
  loadSavedLocation, matchingWhat, saveLocation, searchHref, subCategory, whatForText,
} from '@/lib/service-search';

type Props = {
  /** Pre-selected service type (category landing pages). */
  type?: string | null;
  /** Pre-selected sub-category of that type (e.g. VENUE + BANQUET_HALL). */
  kind?: string | null;
  q?: string | null;
  location?: SearchLocation | null;
  /** 'hero' = big two-field bar; 'compact' = slimmer bar for the results page / strips. */
  size?: 'hero' | 'compact';
  /** Called instead of navigating (the results page updates its own URL). */
  onSearch?: (p: { type: string | null; kind: string | null; q: string | null } & SearchLocation) => void;
  hideWhat?: boolean;
};

function labelFor(type: string | null, kind: string | null) {
  return subCategory(type, kind)?.label ?? (type ? CATEGORY_BY_TYPE[type]?.label ?? '' : '');
}

let citiesCache: string[] | null = null;

/**
 * "What do you need? / Where?" search bar for services (Thumbtack / Airtasker style).
 * Where accepts a city, "Area, City" or a 6-digit pincode, or the phone's GPS.
 */
export default function ServiceSearchBar({ type = null, kind = null, q = null, location = null, size = 'hero', onSearch, hideWhat }: Props) {
  const router = useRouter();
  const [what, setWhat] = useState(q || labelFor(type, kind));
  const [whatType, setWhatType] = useState<string | null>(type);
  const [whatKind, setWhatKind] = useState<string | null>(kind);
  const [where, setWhere] = useState(location?.label || location?.where || '');
  const [geo, setGeo] = useState<{ lat: number; lng: number; label?: string } | null>(
    location?.lat != null && location?.lng != null ? { lat: location.lat, lng: location.lng, label: location.label } : null);
  const [open, setOpen] = useState<'what' | 'where' | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [cities, setCities] = useState<string[]>(citiesCache ?? []);
  const rootRef = useRef<HTMLFormElement>(null);

  // Keep in sync when the parent's URL state changes.
  useEffect(() => {
    setWhat(q || labelFor(type, kind));
    setWhatType(type);
    setWhatKind(kind);
  }, [type, kind, q]);
  useEffect(() => {
    if (!location) return;
    setWhere(location.label || location.where || '');
    setGeo(location.lat != null && location.lng != null ? { lat: location.lat, lng: location.lng, label: location.label } : null);
  }, [location?.where, location?.lat, location?.lng, location?.label]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pre-fill the last searched location on pages that don't pass one.
  useEffect(() => {
    if (location) return;
    const saved = loadSavedLocation();
    if (saved) {
      setWhere(saved.label || saved.where || '');
      if (saved.lat != null && saved.lng != null) setGeo({ lat: saved.lat, lng: saved.lng, label: saved.label });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (citiesCache) return;
    api.getServiceCities()
      .then(list => {
        const served = (list ?? []).map(c => c.city);
        citiesCache = Array.from(new Set([...served, ...POPULAR_CITIES]));
        setCities(citiesCache);
      })
      .catch(() => { citiesCache = POPULAR_CITIES; setCities(POPULAR_CITIES); });
  }, []);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  function submit(override?: Partial<{ type: string | null; kind: string | null; q: string | null } & SearchLocation>) {
    const text = what.trim();
    let t = whatType;
    let k = whatKind;
    let qText: string | null = null;
    if (t && labelFor(t, k) !== text) { t = null; k = null; }   // user edited the text after picking
    if (!t && text) {
      const pick = whatForText(text);
      if (pick) { t = pick.type; k = pick.kind ?? null; } else qText = text;   // backend also reads "banquet hall in X"
    }
    const loc: SearchLocation = geo
      ? { lat: geo.lat, lng: geo.lng, label: geo.label || where || 'Near you' }
      : { where: where.trim() || undefined };
    const p = { type: t, kind: k, q: qText, ...loc, ...override };
    saveLocation(p.lat != null || p.where ? { where: p.where, lat: p.lat, lng: p.lng, label: p.label } : null);
    setOpen(null);
    if (onSearch) onSearch(p);
    else router.push(searchHref(p));
  }

  async function useMyLocation() {
    setError('');
    setLocating(true);
    try {
      const pos = await currentPosition();
      let label = 'Near you';
      try {
        const place = await api.locateServicesArea(pos.lat, pos.lng);
        if (place?.label) label = place.label;
      } catch { /* label stays generic */ }
      setGeo({ ...pos, label });
      setWhere(label);
      setOpen(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLocating(false);
    }
  }

  const whatOptions = matchingWhat(whatType ? '' : what, 8);
  const whereText = where.trim().toLowerCase();
  const cityOptions = cities.filter(c => !whereText || geo || c.toLowerCase().includes(whereText)).slice(0, 7);
  const hero = size === 'hero';

  return (
    <form
      ref={rootRef}
      onSubmit={e => { e.preventDefault(); submit(); }}
      className="relative w-full"
      role="search"
    >
      <div className={`flex flex-col md:flex-row md:items-stretch bg-white border border-slate-200 shadow-[0_6px_24px_rgba(15,23,42,0.10)] ${hero ? 'rounded-2xl md:rounded-full p-1.5' : 'rounded-2xl md:rounded-full p-1'}`}>
        {!hideWhat && (
          <label className={`relative flex-1 flex items-center gap-3 rounded-full px-4 ${hero ? 'py-3' : 'py-2'} cursor-text hover:bg-slate-50 focus-within:bg-slate-50`}>
            <svg className="w-5 h-5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z" /></svg>
            <span className="flex-1 min-w-0">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">What do you need?</span>
              <input
                value={what}
                onChange={e => { setWhat(e.target.value); setWhatType(null); setWhatKind(null); setOpen('what'); }}
                onFocus={() => setOpen('what')}
                placeholder="Cake, pandit, banquet hall, carpenter…"
                className={`w-full bg-transparent outline-none text-slate-900 placeholder:text-slate-400 ${hero ? 'text-base' : 'text-sm'}`}
                aria-label="What do you need?"
              />
            </span>
          </label>
        )}
        {!hideWhat && <div className="hidden md:block w-px bg-slate-200 my-2" />}
        <label className={`relative flex-1 flex items-center gap-3 rounded-full px-4 ${hero ? 'py-3' : 'py-2'} cursor-text hover:bg-slate-50 focus-within:bg-slate-50 border-t md:border-t-0 border-slate-100`}>
          <svg className="w-5 h-5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" /></svg>
          <span className="flex-1 min-w-0">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">Where?</span>
            <input
              value={where}
              onChange={e => { setWhere(e.target.value); setGeo(null); setOpen('where'); }}
              onFocus={() => setOpen('where')}
              placeholder="City or pincode"
              className={`w-full bg-transparent outline-none text-slate-900 placeholder:text-slate-400 ${hero ? 'text-base' : 'text-sm'}`}
              aria-label="Where? City or pincode"
              inputMode="text"
            />
          </span>
          {geo && (
            <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-emerald-700 bg-emerald-50 rounded-full px-2 py-0.5">GPS</span>
          )}
        </label>
        <button
          type="submit"
          className={`shrink-0 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl md:rounded-full transition flex items-center justify-center gap-2 ${hero ? 'px-7 py-3.5 mt-1.5 md:mt-0' : 'px-5 py-2.5 mt-1 md:mt-0 text-sm'}`}
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z" /></svg>
          <span>Search</span>
        </button>
      </div>

      {error && <p className="mt-2 text-sm text-rose-600 px-2">{error}</p>}

      {open === 'what' && !hideWhat && whatOptions.length > 0 && (
        <div className="absolute z-40 left-0 right-0 md:right-auto md:w-[26rem] mt-2 bg-white rounded-2xl border border-slate-200 shadow-xl py-2 max-h-80 overflow-auto">
          {!what && <p className="px-4 pt-1 pb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Popular services</p>}
          {whatOptions.map(c => (
            <button
              key={`${c.type}:${c.kind ?? ''}:${c.label}`}
              type="button"
              onMouseDown={e => e.preventDefault()}
              onClick={() => {
                const k = c.kind ?? null;
                setWhat(labelFor(c.type, k)); setWhatType(c.type); setWhatKind(k); setOpen('where');
              }}
              className="w-full text-left px-4 py-2.5 flex items-center gap-3 hover:bg-slate-50"
            >
              <span className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-base">{c.emoji}</span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-800">{c.label}</span>
                {c.hint && <span className="block text-xs text-slate-500">{c.hint}</span>}
              </span>
            </button>
          ))}
        </div>
      )}

      {open === 'where' && (
        <div className={`absolute z-40 left-0 right-0 md:w-[22rem] mt-2 bg-white rounded-2xl border border-slate-200 shadow-xl py-2 max-h-96 overflow-auto ${hideWhat ? '' : 'md:left-auto md:right-24'}`}>
          <button
            type="button"
            onMouseDown={e => e.preventDefault()}
            onClick={useMyLocation}
            disabled={locating}
            className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-slate-50 disabled:opacity-60"
          >
            <span className="w-8 h-8 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 2v3m0 14v3M2 12h3m14 0h3M12 17a5 5 0 100-10 5 5 0 000 10z" /></svg>
            </span>
            <span>
              <span className="block text-sm font-semibold text-blue-700">{locating ? 'Finding you…' : 'Use my current location'}</span>
              <span className="block text-xs text-slate-500">Shows partners who serve your area</span>
            </span>
          </button>
          <div className="border-t border-slate-100 my-1" />
          <p className="px-4 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            {/^\d{6}$/.test(where.trim()) ? 'Pincode' : 'Cities'}
          </p>
          {/^\d{6}$/.test(where.trim()) ? (
            <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => submit({ where: where.trim(), lat: undefined, lng: undefined, label: undefined })}
              className="w-full text-left px-4 py-2.5 text-sm hover:bg-slate-50">
              Search pincode <span className="font-semibold">{where.trim()}</span>
            </button>
          ) : cityOptions.length === 0 ? (
            <p className="px-4 py-2 text-sm text-slate-500">Press Search to look in “{where.trim()}”</p>
          ) : cityOptions.map(c => (
            <button
              key={c}
              type="button"
              onMouseDown={e => e.preventDefault()}
              onClick={() => { setWhere(c); setGeo(null); setOpen(null); }}
              className="w-full text-left px-4 py-2.5 text-sm text-slate-800 hover:bg-slate-50 flex items-center gap-3"
            >
              <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" /></svg>
              {c}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}
