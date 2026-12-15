'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import {
  ARTIST_ROLE_SUGGESTIONS, LINK_META, LINK_TYPES, MAX_ITEM_ARTISTS, MAX_ITEM_INCLUDES, MAX_ITEM_LINKS, MAX_ITEM_PHOTOS,
  MAX_ITEM_VIDEOS, MAX_VIDEO_MB, VIDEO_TYPES,
  STANDARD_GENRES, bookingConfig, detectLinkType, initials, itemPhotos, lineupSummary, readArtists, readIncludes,
  readLinks, readVideos, safeUrl,
  type Artist, type ItemLink, type LinkType, type SoundMode,
} from '@/lib/item-extras';
import { isSiteVisitType } from '@/lib/site-visit';
import { PRICE_UNITS, isMeasured, perSuffix, readPriceUnit, type PriceUnit } from '@/lib/price-unit';

/** Example text per vendor type, so a carpenter isn't shown a cake. */
const ITEM_COPY: Record<string, { title: string; desc: string; includes: string }> = {
  CAKE_DESIGNER:     { title: '3-tier Chocolate Truffle Birthday Cake', desc: 'Flavours, weight, design, eggless option…', includes: 'Fondant topper\nName on cake\nDelivery within city' },
  DECORATOR:         { title: 'Balloon & flower birthday decor', desc: 'Theme, colours, size of the setup…', includes: 'Balloon arch\nBackdrop with name\nSetup & removal' },
  PANDIT:            { title: 'Griha Pravesh puja', desc: 'Rituals covered, duration, language…', includes: 'Puja samagri\n2 hours\nHavan' },
  SINGER:            { title: 'Bollywood night, 3 hours with sound', desc: 'What makes this item special?', includes: 'Sound system & 2 mics\n3-hour performance\nTravel within city' },
  STAFF_HIRE:        { title: 'Waiter, 6-hour shift', desc: 'Uniform, experience, what they handle…', includes: 'Uniform\nServing & clearing\n6 hours' },
  APPLIANCE_RENTAL:  { title: 'Gas tandoor rental', desc: 'Size, fuel, condition…', includes: 'Delivery & pickup\nGas regulator\nDemo on delivery' },
  TENT_HOUSE:        { title: 'Shamiana 40×60 ft with chairs', desc: 'Size, fabric, lighting…', includes: '100 chairs\nSide walls\nSetup & removal' },
  MEHENDI:           { title: 'Bridal mehndi, full hands & feet', desc: 'Design style, time taken, cone type…', includes: 'Organic henna\nUp to elbows\nFeet up to ankles' },
  MAKEUP_ARTIST:     { title: 'Bridal HD makeup', desc: 'Products used, hair styling, trial…', includes: 'HD makeup\nHair styling\nDraping' },
  CARPENTER:         { title: 'Sliding wardrobe, laminate finish', desc: 'Board, finish, hardware, how long it takes…', includes: '18 mm BWP plywood\nLaminate finish, soft-close hinges\nInstallation & cleanup' },
  INTERIOR_DESIGNER: { title: '2BHK full home interiors', desc: 'Design style, what you handle, timeline…', includes: '3D designs for every room\nModular kitchen & wardrobes\nSite supervision' },
};
const DEFAULT_COPY = { title: 'Name of the item or package', desc: 'What makes this item special?', includes: 'What the customer gets\nOne per line' };

/** One-tap starters for carpenters / designers: fills the title and unit, the vendor adds the rate. */
const STARTERS: Record<string, { title: string; unit: PriceUnit }[]> = {
  CARPENTER: [
    { title: 'Wardrobe', unit: 'SQFT' }, { title: 'Modular kitchen', unit: 'SQFT' },
    { title: 'Kitchen counter / loft', unit: 'RFT' }, { title: 'TV unit', unit: 'SQFT' },
    { title: 'Wall panelling', unit: 'SQFT' }, { title: 'False ceiling', unit: 'SQFT' },
    { title: 'Bed with storage', unit: 'PIECE' }, { title: 'Door with frame', unit: 'PIECE' },
    { title: 'Repair visit', unit: 'JOB' },
  ],
  INTERIOR_DESIGNER: [
    { title: 'Full home interiors', unit: 'SQFT' }, { title: 'Modular kitchen', unit: 'SQFT' },
    { title: 'Wardrobes', unit: 'SQFT' }, { title: 'False ceiling & lighting', unit: 'SQFT' },
    { title: '3D design, per room', unit: 'PIECE' }, { title: 'Design consultation', unit: 'JOB' },
  ],
};

/** Vendor-side setup of what the customer chooses at booking (singer items). */
type ChoiceSetup = {
  genres: string[];          // empty = offer every standard genre
  soundMode: SoundMode;
  soundPriceRupees: string;  // extra for "with sound" when soundMode = CHOICE
  arrivalTime: boolean;
  songRequests: boolean;
};
const defaultChoiceSetup: ChoiceSetup = {
  genres: [], soundMode: 'CHOICE', soundPriceRupees: '', arrivalTime: true, songRequests: true,
};

type ArtistRow = { name: string; role: string; photoUrl: string; link: string };

type Item = {
  id: string;
  title: string;
  heroPhotoUrl?: string;
  photos?: string[];
  descriptionMd?: string;
  basePricePaise: number;
  options?: Record<string, any>;
  occasionTags?: string[];
  leadTimeHours?: number;
  depositPaise?: number | null;   // refundable deposit per unit (appliance rentals)
  status: 'ACTIVE' | 'PAUSED';
  displayOrder: number;
};

type LinkRow = { type: LinkType; url: string };

type FormState = {
  title: string;
  photos: string[];            // photos[0] = cover
  videos: string[];            // uploaded clips → options.videos
  descriptionMd: string;
  basePriceRupees: string;
  leadTimeHours: string;
  depositRupees: string;       // appliance rentals: refundable deposit per unit
  occasionTags: string;        // comma-separated
  includes: string;            // one per line
  links: LinkRow[];
  artists: ArtistRow[];
  choices: ChoiceSetup;
  priceUnit: PriceUnit;        // carpenters / designers: per sq ft, running ft, piece or job → options.priceUnit
  otherOptions: Record<string, any>; // option keys this page doesn't edit — preserved on save
};

const empty: FormState = {
  title: '', photos: [], videos: [], descriptionMd: '',
  basePriceRupees: '', leadTimeHours: '', depositRupees: '', occasionTags: '',
  includes: '', links: [], artists: [], choices: defaultChoiceSetup, priceUnit: 'JOB', otherOptions: {},
};

export default function VendorItemsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const listingId = String(params?.id ?? '');
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(empty);
  const [saving, setSaving] = useState(false);
  const [serviceType, setServiceType] = useState<string>('');
  const isSinger = serviceType === 'SINGER';
  const isRental = serviceType === 'APPLIANCE_RENTAL';
  const siteVisit = isSiteVisitType(serviceType);   // carpenter / interior designer
  const copy = ITEM_COPY[serviceType] ?? DEFAULT_COPY;
  // Count of in-flight uploads (gallery + artist photos can upload at the same time).
  const [uploadCount, setUploadCount] = useState(0);
  const uploading = uploadCount > 0;
  const setUploading = (busy: boolean) => setUploadCount(c => Math.max(0, c + (busy ? 1 : -1)));

  const token = () => (typeof window !== 'undefined' ? localStorage.getItem('access_token') : null) || '';

  async function load() {
    setLoading(true);
    try {
      const [data, mine] = await Promise.all([
        api.listMyServiceItems(listingId, token()),
        api.getMyServiceListings(token()).catch(() => []),
      ]);
      setItems(data || []);
      const l = (mine || []).find((x: any) => x.id === listingId);
      if (l?.serviceType) setServiceType(l.serviceType);
    } catch (e: any) {
      setError(e?.message || 'Failed to load items');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!localStorage.getItem('access_token')) {
      router.push(`/auth?next=/vendor/listings/${listingId}/items`);
      return;
    }
    load();
    /* eslint-disable-next-line */
  }, [listingId]);

  async function save() {
    if (!form.title.trim()) { setError('Title required'); return; }
    if (!form.basePriceRupees || Number.isNaN(Number(form.basePriceRupees)) || Number(form.basePriceRupees) < 0) {
      setError('Price required'); return;
    }
    if (uploading) { setError('Wait for the uploads to finish'); return; }

    // Links: drop empty rows, reject bad ones (so the vendor sees why it wasn't saved).
    const filled = form.links.filter(l => l.url.trim());
    const bad = filled.filter(l => !safeUrl(l.url));
    if (bad.length) { setError(`Not a valid web link: ${bad[0].url}`); return; }
    const links: ItemLink[] = filled.map(l => ({ type: l.type, url: safeUrl(l.url)! }));
    const includes = form.includes.split('\n').map(s => s.trim()).filter(Boolean).slice(0, MAX_ITEM_INCLUDES);

    // Artists: rows with no name are ignored only if completely empty; a photo/link without a name is an error.
    const artistRows = form.artists.filter(a => a.name.trim() || a.role.trim() || a.photoUrl || a.link.trim());
    const nameless = artistRows.find(a => !a.name.trim());
    if (nameless) { setError('Each artist needs a name'); return; }
    const badArtistLink = artistRows.find(a => a.link.trim() && !safeUrl(a.link));
    if (badArtistLink) { setError(`Not a valid web link for ${badArtistLink.name}: ${badArtistLink.link}`); return; }
    const artists: Artist[] = artistRows.map(a => ({
      name: a.name.trim(),
      ...(a.role.trim() ? { role: a.role.trim() } : {}),
      ...(a.photoUrl ? { photoUrl: a.photoUrl } : {}),
      ...(a.link.trim() ? { link: safeUrl(a.link)! } : {}),
    }));

    // Booking choices (singer items): server reads options.booking — see ItemChoices.java.
    let booking: Record<string, any> | undefined;
    if (isSinger) {
      const ch = form.choices;
      const price = ch.soundPriceRupees.trim() ? Number(ch.soundPriceRupees) : 0;
      if (ch.soundMode === 'CHOICE' && (Number.isNaN(price) || price < 0 || price > 100000)) {
        setError('Sound equipment price must be between ₹0 and ₹1,00,000'); return;
      }
      booking = {
        genres: ch.genres,
        sound: { mode: ch.soundMode, withPricePaise: ch.soundMode === 'CHOICE' ? Math.round(price * 100) : 0 },
        arrivalTime: ch.arrivalTime,
        songRequests: ch.songRequests,
      };
    }

    setSaving(true); setError(null);
    try {
      const body = {
        title: form.title.trim(),
        // '' (not null) so a PATCH clears the field — backend treats null as "unchanged"
        heroPhotoUrl: form.photos[0] ?? '',
        photos: form.photos,
        descriptionMd: form.descriptionMd.trim(),
        basePricePaise: Math.round(Number(form.basePriceRupees) * 100),
        leadTimeHours: form.leadTimeHours ? Number(form.leadTimeHours) : null,
        // 0 clears it on the backend (null would mean "unchanged")
        ...(isRental ? { depositPaise: form.depositRupees ? Math.round(Number(form.depositRupees) * 100) : 0 } : {}),
        occasionTags: form.occasionTags.split(',').map(t => t.trim()).filter(Boolean),
        options: {
          ...form.otherOptions, links, includes, artists, videos: form.videos.map(url => ({ url })),
          ...(booking ? { booking } : {}),
          ...(siteVisit ? { priceUnit: form.priceUnit } : {}),
        },
      };
      if (editing) {
        await api.updateServiceItem(editing, body, token());
      } else {
        await api.createServiceItem(listingId, body, token());
      }
      setForm(empty); setEditing(null);
      await load();
    } catch (e: any) {
      setError(e?.message || 'Save failed');
    } finally { setSaving(false); }
  }

  async function deleteItem(id: string) {
    if (!confirm('Delete this item? This cannot be undone.')) return;
    try { await api.deleteServiceItem(id, token()); await load(); }
    catch (e: any) { setError(e?.message || 'Delete failed'); }
  }

  async function togglePause(item: Item) {
    try {
      if (item.status === 'ACTIVE') await api.pauseServiceItem(item.id, token());
      else await api.activateServiceItem(item.id, token());
      await load();
    } catch (e: any) { setError(e?.message || 'Status change failed'); }
  }

  function startEdit(item: Item) {
    const { links: _l, includes: _i, artists: _a, videos: _v, ...otherOptions } = item.options ?? {};
    if (siteVisit) delete (otherOptions as any).priceUnit;   // edited below as form.priceUnit
    // Keep options.booking in otherOptions for non-singer listings (not edited here); singer form owns it.
    if (isSinger) delete (otherOptions as any).booking;
    const raw = item.options?.booking;
    const cfg = bookingConfig(item.options, 'SINGER');
    const choices: ChoiceSetup = {
      // Only genres the vendor actually picked — the STANDARD fallback shows as "all genres".
      genres: Array.isArray(raw?.genres) ? cfg.genres : [],
      soundMode: cfg.soundMode,
      soundPriceRupees: cfg.soundWithPricePaise ? String(cfg.soundWithPricePaise / 100) : '',
      arrivalTime: cfg.arrivalTime,
      songRequests: cfg.songRequests,
    };
    setEditing(item.id);
    setError(null);
    setForm({
      title: item.title,
      photos: itemPhotos(item).slice(0, MAX_ITEM_PHOTOS),
      videos: readVideos(item.options).map(v => v.url),
      descriptionMd: item.descriptionMd ?? '',
      basePriceRupees: String(item.basePricePaise / 100),
      leadTimeHours: item.leadTimeHours ? String(item.leadTimeHours) : '',
      depositRupees: item.depositPaise ? String(item.depositPaise / 100) : '',
      occasionTags: (item.occasionTags ?? []).join(', '),
      includes: readIncludes(item.options).join('\n'),
      links: readLinks(item.options),
      artists: readArtists(item.options).map(a => ({
        name: a.name, role: a.role ?? '', photoUrl: a.photoUrl ?? '', link: a.link ?? '',
      })),
      choices,
      priceUnit: readPriceUnit(item.options),
      otherOptions,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm(s => ({ ...s, [k]: v }));

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <div className="mb-6">
        <Link href="/vendor/dashboard" className="text-sm text-orange-500 hover:underline">← My listings</Link>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 mt-1">Service items</h1>
        <p className="text-sm text-gray-500">
          Each item appears on your storefront with its own photos, price, and details. Customers
          tap an item to see the full gallery, what&apos;s included and your social links.
        </p>
      </div>

      {/* Form */}
      <div className="bg-white border border-gray-200 rounded-2xl p-5 mb-8">
        <h2 className="text-base font-bold text-gray-900 mb-4">
          {editing ? 'Edit item' : 'Add a new item'}
        </h2>
        <div className="space-y-4">
          {siteVisit && !editing && STARTERS[serviceType] && (
            <div>
              <p className="text-sm font-medium text-gray-800 mb-1">Quick start <span className="font-normal text-gray-500">(tap one, then add your rate)</span></p>
              <div className="flex flex-wrap gap-1.5">
                {STARTERS[serviceType].map(st => (
                  <button key={st.title} type="button"
                    onClick={() => setForm(s => ({ ...s, title: st.title, priceUnit: st.unit }))}
                    className={`text-xs px-2.5 py-1 rounded-full border ${form.title === st.title ? 'border-orange-500 bg-orange-50 text-orange-700' : 'border-gray-300 text-gray-700 hover:border-orange-400'}`}>
                    {st.title} <span className="text-gray-400">{perSuffix(st.unit).replace(' / ', '/ ') || '· fixed'}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <Input label="Title" value={form.title} onChange={v => set('title', v)} placeholder={`e.g. "${copy.title}"`} />

          <div>
            <label className="block text-sm font-medium text-gray-800 mb-1">
              Photos <span className="font-normal text-gray-500">({form.photos.length}/{MAX_ITEM_PHOTOS} · first photo is the cover)</span>
            </label>
            <PhotoGallery photos={form.photos} onChange={p => set('photos', p)} onBusy={setUploading}
              onAppend={urls => setForm(s => ({ ...s, photos: [...s.photos, ...urls].slice(0, MAX_ITEM_PHOTOS) }))} />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-800 mb-1">
              Videos <span className="font-normal text-gray-500">({form.videos.length}/{MAX_ITEM_VIDEOS} · optional — upload clips of your work straight from your phone)</span>
            </label>
            <VideoUploader videos={form.videos} onBusy={setUploading}
              onChange={fn => setForm(s => ({ ...s, videos: fn(s.videos) }))} />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-800 mb-1">Description</label>
            <textarea
              value={form.descriptionMd}
              onChange={e => set('descriptionMd', e.target.value)}
              rows={3}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder={copy.desc}
            />
          </div>

          {siteVisit && (
            <div>
              <label className="block text-sm font-medium text-gray-800 mb-1">How do you charge for this?</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PRICE_UNITS.map(pu => (
                  <button key={pu.value} type="button" onClick={() => set('priceUnit', pu.value)} title={pu.hint}
                    className={`text-left rounded-xl border px-3 py-2 ${form.priceUnit === pu.value ? 'border-orange-500 bg-orange-50' : 'border-gray-300 hover:border-orange-400'}`}>
                    <span className="block text-sm font-semibold text-gray-900">{pu.label}</span>
                    <span className="block text-[11px] text-gray-500 leading-snug">{pu.hint}</span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-500 mt-1">
                {isMeasured(form.priceUnit)
                  ? 'Customers enter a rough size and see rate × size as an estimate. You measure at the site visit and send the final price.'
                  : 'Shown as a starting price. You send the final price after the site visit.'}
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Input
              label={siteVisit && form.priceUnit !== 'JOB' ? `Rate (₹${perSuffix(form.priceUnit)})` : 'Price (₹)'}
              value={form.basePriceRupees} onChange={v => set('basePriceRupees', v)}
              placeholder={form.priceUnit === 'SQFT' ? '250' : form.priceUnit === 'RFT' ? '1800' : '2499'} type="number" />
            <Input label="Lead time (hours)" value={form.leadTimeHours} onChange={v => set('leadTimeHours', v)} placeholder="48" type="number" />
          </div>

          {isRental && (
            <div>
              <Input label="Refundable deposit per item (₹, optional)" value={form.depositRupees}
                     onChange={v => set('depositRupees', v)} placeholder="2000" type="number" />
              <p className="text-xs text-gray-500 mt-1">
                The customer pays this with the advance and BhramanKaro holds it. When the item comes back you confirm the
                return and can keep part of it for damage or missing parts (with a reason); the rest is refunded automatically.
                If you don&apos;t confirm within 3 days after the rental ends, it&apos;s refunded in full.
              </p>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-800 mb-1">
              What&apos;s included <span className="font-normal text-gray-500">(one per line, optional)</span>
            </label>
            <textarea
              value={form.includes}
              onChange={e => set('includes', e.target.value)}
              rows={3}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder={copy.includes}
            />
          </div>

          {!siteVisit && <div>
            <label className="block text-sm font-medium text-gray-800 mb-1">
              Artists / line-up <span className="font-normal text-gray-500">(optional — singers, musicians, performers in this package)</span>
            </label>
            <ArtistsEditor artists={form.artists} onBusy={setUploading}
              onChange={fn => setForm(s => ({ ...s, artists: fn(s.artists) }))} />
          </div>}

          {isSinger && (
            <ChoiceSetupEditor value={form.choices} onChange={c => set('choices', c)} />
          )}

          {!siteVisit && (
            <Input label="Occasion tags (comma-separated)" value={form.occasionTags} onChange={v => set('occasionTags', v)} placeholder="BIRTHDAY, ANNIVERSARY, WEDDING" />
          )}

          <div>
            <label className="block text-sm font-medium text-gray-800 mb-1">
              Social &amp; video links <span className="font-normal text-gray-500">(optional — or upload videos above if you don&apos;t have these)</span>
            </label>
            <LinksEditor links={form.links} onChange={l => set('links', l)} />
          </div>
        </div>

        {error && <div className="mt-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2">{error}</div>}

        <div className="mt-4 flex gap-2 justify-end">
          {editing && (
            <button onClick={() => { setEditing(null); setForm(empty); setError(null); }}
              className="px-4 py-2 rounded-xl border border-gray-300 text-sm text-gray-700 hover:bg-gray-50">
              Cancel
            </button>
          )}
          <button onClick={save} disabled={saving || uploading}
            className="px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold disabled:opacity-50">
            {saving ? 'Saving…' : uploading ? 'Uploading…' : editing ? 'Save changes' : 'Add item'}
          </button>
        </div>
      </div>

      {/* List */}
      <h2 className="text-base font-bold text-gray-900 mb-3">My items ({items.length})</h2>
      {loading && <p className="text-sm text-gray-500">Loading…</p>}
      {!loading && items.length === 0 && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 text-center text-sm text-gray-500">
          No items yet. Use the form above to add your first item.
        </div>
      )}
      <div className="space-y-2">
        {items.map(item => {
          const photos = itemPhotos(item);
          const links = readLinks(item.options);
          const videos = readVideos(item.options);
          const lineup = lineupSummary(readArtists(item.options), 3);
          return (
            <div key={item.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-start gap-3">
              {photos[0] && (
                <div className="relative shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photos[0]} alt={item.title} className="w-16 h-16 object-cover rounded-lg" />
                  {photos.length > 1 && (
                    <span className="absolute bottom-0.5 right-0.5 text-[10px] bg-black/60 text-white px-1 rounded">+{photos.length - 1}</span>
                  )}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900 truncate">{item.title}</p>
                <p className="text-xs text-gray-500">
                  ₹{(item.basePricePaise / 100).toLocaleString('en-IN')}{siteVisit ? perSuffix(readPriceUnit(item.options)) : ''}
                  {item.leadTimeHours && ` · ${item.leadTimeHours}h lead`}
                  {!!item.depositPaise && ` · ₹${(item.depositPaise / 100).toLocaleString('en-IN')} refundable deposit`}
                  {item.occasionTags && item.occasionTags.length > 0 && ` · ${item.occasionTags.slice(0,3).join(', ')}`}
                </p>
                {lineup && <p className="text-xs text-gray-600 mt-0.5 truncate">🎤 {lineup}</p>}
                {links.length > 0 && (
                  <p className="text-xs text-gray-500 mt-0.5">{links.map(l => LINK_META[l.type].icon).join(' ')} {links.length} link{links.length > 1 ? 's' : ''}</p>
                )}
                {videos.length > 0 && (
                  <p className="text-xs text-gray-500 mt-0.5">🎬 {videos.length} video{videos.length > 1 ? 's' : ''}</p>
                )}
                {item.status === 'PAUSED' && <span className="text-[11px] text-yellow-700">⏸ Paused (not visible to customers)</span>}
              </div>
              <div className="flex flex-col gap-1 shrink-0">
                <button onClick={() => startEdit(item)} className="text-xs text-orange-500 hover:underline">Edit</button>
                <button onClick={() => togglePause(item)} className="text-xs text-gray-600 hover:underline">
                  {item.status === 'ACTIVE' ? 'Pause' : 'Activate'}
                </button>
                <button onClick={() => deleteItem(item.id)} className="text-xs text-red-600 hover:underline">Delete</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Multi-photo picker: upload several at once, reorder, set cover, remove. */
function PhotoGallery({ photos, onChange, onAppend, onBusy }: {
  photos: string[]; onChange: (p: string[]) => void;
  onAppend: (urls: string[]) => void; onBusy: (b: boolean) => void;
}) {
  const [pending, setPending] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;

    const room = MAX_ITEM_PHOTOS - photos.length;
    const problems: string[] = [];
    if (files.length > room) problems.push(`Only ${room} more photo${room === 1 ? '' : 's'} allowed — extra files skipped`);
    const ok = files.slice(0, Math.max(0, room)).filter(f => {
      if (!f.type.startsWith('image/')) { problems.push(`${f.name}: not an image`); return false; }
      if (f.size > 10 * 1024 * 1024) { problems.push(`${f.name}: over 10 MB`); return false; }
      return true;
    });
    if (!ok.length) { setErr(problems.join(' · ') || null); return; }

    setErr(null); setPending(ok.length); onBusy(true);
    const t = (typeof window !== 'undefined' ? localStorage.getItem('access_token') : '') || '';
    // Upload in parallel; keep the vendor's selection order.
    const results = await Promise.allSettled(ok.map(f => api.uploadGenericFile(f, 'service-items', t)));
    const urls: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled' && r.value) urls.push(r.value);
      else problems.push(`${ok[i].name}: upload failed`);
    });
    // Append to the latest list (the vendor may have removed/reordered photos while these uploaded).
    onAppend(urls);
    setPending(0); onBusy(false);
    setErr(problems.length ? problems.join(' · ') : null);
  }

  function move(i: number, to: number) {
    if (to < 0 || to >= photos.length) return;
    const next = [...photos];
    const [p] = next.splice(i, 1);
    next.splice(to, 0, p);
    onChange(next);
  }

  const full = photos.length >= MAX_ITEM_PHOTOS;

  return (
    <div>
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
        {photos.map((url, i) => (
          <div key={url} className={`relative group rounded-lg overflow-hidden border ${i === 0 ? 'border-orange-500 ring-2 ring-orange-200' : 'border-gray-200'}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={`Photo ${i + 1}`} className="w-full aspect-square object-cover" />
            {i === 0 && <span className="absolute top-1 left-1 text-[10px] font-semibold bg-orange-500 text-white px-1.5 py-0.5 rounded">Cover</span>}
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/55 text-white text-xs">
              <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} className="px-2 py-1 disabled:opacity-30" aria-label="Move left">◀</button>
              {i !== 0 && (
                <button type="button" onClick={() => move(i, 0)} className="px-1 py-1 text-[10px]" aria-label="Make cover">★</button>
              )}
              <button type="button" onClick={() => onChange(photos.filter((_, j) => j !== i))} className="px-2 py-1 hover:text-red-300" aria-label="Remove photo">✕</button>
              <button type="button" onClick={() => move(i, i + 1)} disabled={i === photos.length - 1} className="px-2 py-1 disabled:opacity-30" aria-label="Move right">▶</button>
            </div>
          </div>
        ))}
        {Array.from({ length: pending }).map((_, i) => (
          <div key={`p${i}`} className="aspect-square rounded-lg border border-dashed border-orange-300 bg-orange-50 flex items-center justify-center text-[11px] text-orange-600 animate-pulse">
            Uploading…
          </div>
        ))}
        {!full && pending === 0 && (
          <label className="aspect-square flex flex-col items-center justify-center cursor-pointer border-2 border-dashed border-gray-300 rounded-lg hover:border-orange-400 hover:bg-orange-50/40 transition text-center px-1">
            <span className="text-xl">📷</span>
            <span className="text-[11px] font-semibold text-gray-700">{photos.length ? 'Add more' : 'Add photos'}</span>
            <span className="text-[10px] text-gray-500">select several</span>
            <input type="file" accept="image/*" multiple className="hidden" onChange={pick} />
          </label>
        )}
      </div>
      <p className="text-[11px] text-gray-500 mt-1">JPG / PNG, under 10 MB each. ★ makes a photo the cover.</p>
      {err && <p className="text-xs text-red-500 mt-1">{err}</p>}
    </div>
  );
}

/** Video uploader: up to MAX_ITEM_VIDEOS clips, one at a time with a progress bar. */
function VideoUploader({ videos, onChange, onBusy }: {
  videos: string[];
  onChange: (fn: (prev: string[]) => string[]) => void;
  onBusy: (b: boolean) => void;
}) {
  const [progress, setProgress] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!VIDEO_TYPES.includes(file.type)) { setErr(`${file.name}: please pick an MP4, MOV or WebM video`); return; }
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      setErr(`${file.name} is ${Math.round(file.size / 1024 / 1024)} MB — the limit is ${MAX_VIDEO_MB} MB. Trim it or record a shorter clip.`);
      return;
    }
    setErr(null); setProgress(0); onBusy(true);
    try {
      const t = (typeof window !== 'undefined' ? localStorage.getItem('access_token') : '') || '';
      const url = await api.uploadGenericFileWithProgress(file, 'service-items', t, setProgress);
      onChange(prev => [...prev, url].slice(0, MAX_ITEM_VIDEOS));
    } catch (ex: any) {
      setErr(ex?.message || 'Upload failed');
    } finally {
      setProgress(null); onBusy(false);
    }
  }

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {videos.map((url, i) => (
          <div key={url} className="relative rounded-lg overflow-hidden border border-gray-200 bg-black">
            <video src={url} controls preload="metadata" playsInline className="w-full aspect-video object-contain" />
            <button type="button" onClick={() => onChange(prev => prev.filter((_, j) => j !== i))}
              className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/60 text-white text-xs hover:bg-red-600" aria-label="Remove video">✕</button>
          </div>
        ))}
        {progress !== null && (
          <div className="aspect-video rounded-lg border border-dashed border-orange-300 bg-orange-50 flex flex-col items-center justify-center gap-2 px-4">
            <span className="text-xs text-orange-700 font-semibold">Uploading… {progress}%</span>
            <div className="w-full h-1.5 bg-orange-100 rounded-full overflow-hidden">
              <div className="h-full bg-orange-500 transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}
        {videos.length < MAX_ITEM_VIDEOS && progress === null && (
          <label className="aspect-video flex flex-col items-center justify-center cursor-pointer border-2 border-dashed border-gray-300 rounded-lg hover:border-orange-400 hover:bg-orange-50/40 transition text-center px-2">
            <span className="text-xl">🎬</span>
            <span className="text-[11px] font-semibold text-gray-700">{videos.length ? 'Add another video' : 'Upload a video'}</span>
            <span className="text-[10px] text-gray-500">MP4 / MOV, up to {MAX_VIDEO_MB} MB</span>
            <input type="file" accept="video/mp4,video/quicktime,video/webm" className="hidden" onChange={pick} />
          </label>
        )}
      </div>
      <p className="text-[11px] text-gray-500 mt-1">Short clips (under a minute) work best. Keep your phone horizontal for performances.</p>
      {err && <p className="text-xs text-red-500 mt-1">{err}</p>}
    </div>
  );
}

/** What the customer picks when booking this item (genre, sound, arrival time, song requests). */
function ChoiceSetupEditor({ value, onChange }: { value: ChoiceSetup; onChange: (v: ChoiceSetup) => void }) {
  const [custom, setCustom] = useState('');
  const set = <K extends keyof ChoiceSetup>(k: K, v: ChoiceSetup[K]) => onChange({ ...value, [k]: v });
  const allGenres = Array.from(new Set([...STANDARD_GENRES, ...value.genres]));
  const toggle = (g: string) =>
    set('genres', value.genres.includes(g) ? value.genres.filter(x => x !== g) : [...value.genres, g]);
  const addCustom = () => {
    const g = custom.trim().slice(0, 40);
    if (g && !value.genres.some(x => x.toLowerCase() === g.toLowerCase())) set('genres', [...value.genres, g]);
    setCustom('');
  };
  const soundOpts: { mode: SoundMode; label: string; hint: string }[] = [
    { mode: 'CHOICE', label: 'Customer chooses', hint: 'With or without your sound system' },
    { mode: 'INCLUDED', label: 'Always included', hint: 'Sound system is part of the price' },
    { mode: 'NONE', label: 'Not provided', hint: 'Customer arranges sound' },
  ];

  return (
    <div className="border border-orange-200 bg-orange-50/40 rounded-xl p-4 space-y-4">
      <div>
        <p className="text-sm font-semibold text-gray-900">🎤 Booking choices</p>
        <p className="text-xs text-gray-500">What the customer picks when they book this item.</p>
      </div>

      <div>
        <p className="text-sm font-medium text-gray-800 mb-1">Genres you perform</p>
        <div className="flex flex-wrap gap-1.5">
          {allGenres.map(g => (
            <button key={g} type="button" onClick={() => toggle(g)}
              className={`text-xs px-2.5 py-1 rounded-full border transition ${value.genres.includes(g)
                ? 'bg-orange-500 border-orange-500 text-white' : 'bg-white border-gray-300 text-gray-700 hover:border-orange-400'}`}>
              {g}
            </button>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <input value={custom} onChange={e => setCustom(e.target.value)} maxLength={40}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }}
            placeholder="Add another genre" className="flex-1 border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white" />
          <button type="button" onClick={addCustom} className="px-3 py-1.5 text-sm font-semibold text-orange-600">Add</button>
        </div>
        <p className="text-[11px] text-gray-500 mt-1">
          {value.genres.length ? `Customers choose from your ${value.genres.length} genre(s).` : 'None selected = customers can choose any genre above.'}
        </p>
      </div>

      <div>
        <p className="text-sm font-medium text-gray-800 mb-1">Sound equipment</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {soundOpts.map(o => (
            <label key={o.mode} className={`cursor-pointer rounded-lg border px-3 py-2 ${value.soundMode === o.mode ? 'border-orange-500 bg-white ring-2 ring-orange-100' : 'border-gray-300 bg-white'}`}>
              <input type="radio" name="soundMode" className="sr-only" checked={value.soundMode === o.mode} onChange={() => set('soundMode', o.mode)} />
              <span className="block text-sm font-semibold text-gray-900">{o.label}</span>
              <span className="block text-[11px] text-gray-500">{o.hint}</span>
            </label>
          ))}
        </div>
        {value.soundMode === 'CHOICE' && (
          <label className="block mt-2 max-w-xs">
            <span className="text-xs text-gray-700">Extra price for &quot;with sound equipment&quot; (₹)</span>
            <input type="number" min={0} value={value.soundPriceRupees} onChange={e => set('soundPriceRupees', e.target.value)}
              placeholder="0" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white" />
            <span className="text-[11px] text-gray-500">Added to your item price when the customer picks it. Leave 0 if it&apos;s free.</span>
          </label>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={value.arrivalTime} onChange={e => set('arrivalTime', e.target.checked)} className="h-4 w-4" />
          Ask the customer for your arrival time
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={value.songRequests} onChange={e => set('songRequests', e.target.checked)} className="h-4 w-4" />
          Let the customer send song requests
        </label>
      </div>
    </div>
  );
}

/** Line-up editor: one card per artist with photo, name, role and an optional profile link. */
function ArtistsEditor({ artists, onChange, onBusy }: {
  artists: ArtistRow[];
  onChange: (fn: (prev: ArtistRow[]) => ArtistRow[]) => void;
  onBusy: (b: boolean) => void;
}) {
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const update = (i: number, patch: Partial<ArtistRow>) =>
    onChange(prev => prev.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const move = (i: number, to: number) => onChange(prev => {
    if (to < 0 || to >= prev.length) return prev;
    const next = [...prev];
    const [a] = next.splice(i, 1);
    next.splice(to, 0, a);
    return next;
  });

  async function pickPhoto(i: number, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setErr('Please pick an image file'); return; }
    if (file.size > 10 * 1024 * 1024) { setErr('Image must be under 10 MB'); return; }
    setErr(null); setUploadingIdx(i); onBusy(true);
    try {
      const t = (typeof window !== 'undefined' ? localStorage.getItem('access_token') : '') || '';
      const url = await api.uploadGenericFile(file, 'service-items', t);
      update(i, { photoUrl: url });
    } catch (ex: any) {
      setErr(ex?.message || 'Upload failed');
    } finally {
      setUploadingIdx(null); onBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <datalist id="artist-roles">
        {ARTIST_ROLE_SUGGESTIONS.map(r => <option key={r} value={r} />)}
      </datalist>

      {artists.map((a, i) => {
        const badLink = !!a.link.trim() && !safeUrl(a.link);
        return (
          <div key={i} className="flex gap-3 items-start border border-gray-200 rounded-xl p-3 bg-gray-50/60">
            <label className={`relative shrink-0 w-16 h-16 rounded-full overflow-hidden border-2 border-white shadow cursor-pointer bg-gradient-to-br from-orange-100 to-amber-100 flex items-center justify-center ${uploadingIdx !== null ? 'pointer-events-none' : ''}`}
              title="Upload artist photo">
              {a.photoUrl
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={a.photoUrl} alt={a.name || 'Artist'} className="w-full h-full object-cover" />
                : <span className="text-sm font-bold text-orange-700">{a.name.trim() ? initials(a.name) : '📷'}</span>}
              {uploadingIdx === i && <span className="absolute inset-0 bg-white/70 flex items-center justify-center text-[10px] text-orange-600">…</span>}
              <input type="file" accept="image/*" className="hidden" onChange={e => pickPhoto(i, e)} />
            </label>

            <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input value={a.name} onChange={e => update(i, { name: e.target.value })} maxLength={80}
                placeholder="Artist name *"
                className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white" />
              <input value={a.role} onChange={e => update(i, { role: e.target.value })} maxLength={60}
                list="artist-roles" placeholder="Role (e.g. Lead singer)"
                className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white" />
              <div className="sm:col-span-2">
                <input value={a.link} onChange={e => update(i, { link: e.target.value })}
                  placeholder="Instagram / YouTube profile (optional)"
                  className={`w-full border rounded-lg px-3 py-1.5 text-sm bg-white ${badLink ? 'border-red-400' : 'border-gray-300'}`} />
                {badLink && <p className="text-[11px] text-red-500 mt-0.5">Enter a web link starting with https://</p>}
              </div>
              {a.photoUrl && (
                <button type="button" onClick={() => update(i, { photoUrl: '' })}
                  className="text-[11px] text-gray-500 hover:text-red-600 text-left sm:col-span-2">Remove photo</button>
              )}
            </div>

            <div className="flex flex-col gap-1 shrink-0 text-gray-400 text-xs">
              <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} className="hover:text-gray-700 disabled:opacity-30" aria-label="Move up">▲</button>
              <button type="button" onClick={() => onChange(prev => prev.filter((_, j) => j !== i))} className="hover:text-red-600" aria-label="Remove artist">✕</button>
              <button type="button" onClick={() => move(i, i + 1)} disabled={i === artists.length - 1} className="hover:text-gray-700 disabled:opacity-30" aria-label="Move down">▼</button>
            </div>
          </div>
        );
      })}

      {artists.length < MAX_ITEM_ARTISTS && (
        <button type="button" onClick={() => onChange(prev => [...prev, { name: '', role: '', photoUrl: '', link: '' }])}
          className="text-sm font-semibold text-orange-600 hover:underline">
          + Add an artist
        </button>
      )}
      {err && <p className="text-xs text-red-500">{err}</p>}
    </div>
  );
}

function LinksEditor({ links, onChange }: { links: LinkRow[]; onChange: (l: LinkRow[]) => void }) {
  function update(i: number, patch: Partial<LinkRow>) {
    onChange(links.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  }
  return (
    <div className="space-y-2">
      {links.map((l, i) => {
        const invalid = !!l.url.trim() && !safeUrl(l.url);
        return (
          <div key={i} className="flex gap-2 items-start">
            <select value={l.type} onChange={e => update(i, { type: e.target.value as LinkType })}
              className="border border-gray-300 rounded-lg px-2 py-2 text-sm bg-white shrink-0">
              {LINK_TYPES.map(t => <option key={t} value={t}>{LINK_META[t].icon} {LINK_META[t].label}</option>)}
            </select>
            <div className="flex-1 min-w-0">
              <input
                value={l.url}
                onChange={e => {
                  const url = e.target.value;
                  // Auto-pick the platform when the vendor pastes a recognisable link.
                  const guess = safeUrl(url) ? detectLinkType(url) : null;
                  update(i, { url, ...(guess && guess !== 'WEBSITE' ? { type: guess } : {}) });
                }}
                placeholder={LINK_META[l.type].placeholder}
                className={`w-full border rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 ${invalid ? 'border-red-400 focus:ring-red-100' : 'border-gray-300 focus:ring-orange-200 focus:border-orange-500'}`}
              />
              {invalid && <p className="text-[11px] text-red-500 mt-0.5">Enter a web link starting with https://</p>}
            </div>
            <button type="button" onClick={() => onChange(links.filter((_, j) => j !== i))}
              className="px-2 py-2 text-gray-400 hover:text-red-600 text-sm" aria-label="Remove link">✕</button>
          </div>
        );
      })}
      {links.length < MAX_ITEM_LINKS && (
        <button type="button" onClick={() => onChange([...links, { type: 'INSTAGRAM', url: '' }])}
          className="text-sm font-semibold text-orange-600 hover:underline">
          + Add a link
        </button>
      )}
    </div>
  );
}

function Input({ label, value, onChange, placeholder, type = 'text' }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-800 mb-1">{label}</label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-orange-200 focus:border-orange-500 outline-none"
      />
    </div>
  );
}
