'use client';

import { useEffect, useRef, useState } from 'react';
import { api, type VendorJob } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';
import RentalCheck from '@/components/RentalCheck';

const SEND_EVERY_MS = 15_000;

/** The vendor's job page, opened from WhatsApp without a login. */
export default function JobPage({ token }: { token: string }) {
  const [job, setJob] = useState<VendorJob | null>(null);
  const [problem, setProblem] = useState('');
  const [closed, setClosed] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [finished, setFinished] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [sentAt, setSentAt] = useState<Date | null>(null);
  const [shareError, setShareError] = useState('');
  const [code, setCode] = useState('');
  const [starting, setStarting] = useState(false);
  const [codeError, setCodeError] = useState('');
  const watchId = useRef<number | null>(null);
  const lastSent = useRef(0);
  const wakeLock = useRef<any>(null);

  async function load() {
    setProblem('');
    try {
      setJob(await api.getVendorJob(token));
    } catch (e: any) {
      if (e?.status === 404) setClosed(true);
      else setProblem('पेज नहीं खुला। इंटरनेट देखकर फिर कोशिश करें। / Could not load. Check your internet and try again.');
    }
  }

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [token]);
  useEffect(() => stopSharing, []);

  // The phone drops the screen lock when the page is hidden, so ask for it again on return.
  useEffect(() => {
    if (!sharing) return;
    const keepAwake = async () => {
      if (document.visibilityState !== 'visible') return;
      try { wakeLock.current = await (navigator as any).wakeLock?.request('screen'); } catch { /* not supported */ }
    };
    keepAwake();
    document.addEventListener('visibilitychange', keepAwake);
    return () => {
      document.removeEventListener('visibilitychange', keepAwake);
      wakeLock.current?.release?.().catch(() => {});
      wakeLock.current = null;
    };
  }, [sharing]);

  function stopSharing() {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    setSharing(false);
  }

  function startSharing() {
    setShareError('');
    if (!navigator.geolocation) {
      setShareError('इस फ़ोन में लोकेशन नहीं चलती। / Location does not work on this phone.');
      return;
    }
    lastSent.current = 0;
    setSharing(true);
    watchId.current = navigator.geolocation.watchPosition(
      async pos => {
        if (Date.now() - lastSent.current < SEND_EVERY_MS) return;
        lastSent.current = Date.now();
        try {
          setJob(await api.sendVendorJobLocation(token, pos.coords.latitude, pos.coords.longitude));
          setSentAt(new Date());
          setShareError('');
        } catch (e: any) {
          if (e?.status === 404) { stopSharing(); setClosed(true); }
          else if (e?.status === 409) { stopSharing(); setShareError(e.message); }
          else setShareError('लोकेशन नहीं पहुँची, फिर कोशिश हो रही है। / Not sent, trying again.');
        }
      },
      err => {
        if (err.code === err.PERMISSION_DENIED) {
          stopSharing();
          setShareError('लोकेशन की अनुमति दें, फिर बटन दबाएँ। / Allow location for this page, then press the button again.');
        } else {
          setShareError('लोकेशन नहीं मिल रही। GPS चालू करें। / Location not found. Turn on GPS.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
    );
  }

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    if (starting) return;
    setStarting(true);
    setCodeError('');
    try {
      setJob(await api.startVendorJob(token, code.trim()));
      stopSharing();
    } catch (err: any) {
      if (err?.status === 404) setClosed(true);
      else setCodeError(err?.message || 'Could not start the job');
    }
    setStarting(false);
  }

  if (declined) {
    return (
      <Shell>
        <p className="text-lg font-bold text-gray-900">ठीक है, हमने टीम को बता दिया</p>
        <p className="text-gray-600 mt-1">Thank you for telling us. We&apos;ll give this job to someone else.</p>
      </Shell>
    );
  }
  if (finished) {
    return (
      <Shell>
        <p className="text-lg font-bold text-green-800">✓ काम पूरा हुआ, धन्यवाद!</p>
        <p className="text-gray-600 mt-1">Job done, thank you! This booking is now closed.</p>
      </Shell>
    );
  }
  if (closed) {
    return (
      <Shell>
        <p className="text-lg font-bold text-gray-900">यह लिंक बंद हो गया है</p>
        <p className="text-gray-600 mt-1">This job link is closed. The job is finished, cancelled or given to someone else.</p>
      </Shell>
    );
  }
  if (!job) {
    return (
      <Shell>
        <p className="text-gray-600">{problem || 'खुल रहा है… / Loading…'}</p>
        {problem && <button onClick={load} className="mt-4 bg-orange-500 text-white font-semibold px-5 py-2.5 rounded-xl">फिर कोशिश करें / Try again</button>}
      </Shell>
    );
  }

  const place = [job.address, job.city, job.pincode].filter(Boolean).join(', ');
  const phone = (job.customerPhone || '').replace(/[^\d+]/g, '');

  return (
    <Shell>
      <p className="text-sm text-gray-500">Booking {job.bookingRef}</p>
      <h1 className="text-2xl font-bold text-gray-900">नमस्ते{job.vendorName ? `, ${job.vendorName}` : ''}</h1>
      <p className="text-gray-600 mt-1">आपका काम / Your job</p>

      <dl className="mt-4 border rounded-2xl divide-y bg-white">
        <Row label="कब / When"><b>{formatDateTime(job.date, job.time)}</b></Row>
        {job.eventType && <Row label="काम / Job">{job.serviceType === 'COOK' && 'खाना बनाना / Cooking · '}{jobName(job.eventType)}</Row>}
        {!!job.guestCount && job.guestCount > 0 && <Row label="मेहमान / Guests">{job.guestCount}</Row>}
        {job.customerName && <Row label="ग्राहक / Customer">{job.customerName}</Row>}
        {place && <Row label="पता / Address">{place}</Row>}
        {job.specialRequests && <Row label="ज़रूरी बात / Note">{job.specialRequests}</Row>}
        {job.payoutPaise != null && <Row label="आपको मिलेंगे / You get"><b>{exactRupees(job.payoutPaise)}</b></Row>}
      </dl>

      {job.canAnswer && (
        <Answer token={token} accepted={!!job.accepted} onAccepted={setJob}
          onDeclined={() => { stopSharing(); setDeclined(true); }} onClosed={() => { stopSharing(); setClosed(true); }} />
      )}

      <div className="grid grid-cols-2 gap-3 mt-4">
        {phone && (
          <a href={`tel:${phone}`} className="text-center bg-white border border-gray-300 font-semibold py-3 rounded-xl">
            📞 कॉल करें<span className="block text-xs font-normal text-gray-500">Call customer</span>
          </a>
        )}
        {job.address && (
          <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`} target="_blank" rel="noopener noreferrer"
            className="text-center bg-white border border-gray-300 font-semibold py-3 rounded-xl">
            🗺️ रास्ता देखें<span className="block text-xs font-normal text-gray-500">Directions</span>
          </a>
        )}
      </div>

      {job.started ? (
        <div className="mt-5 bg-green-50 border border-green-200 rounded-2xl p-4 text-green-800">
          <p className="font-bold">✓ काम शुरू हो गया / Job started</p>
          {job.rental && <p className="text-sm mt-1">सामान वापस लेते समय यही लिंक खोलें। / Open this same link when you collect the items.</p>}
        </div>
      ) : (
        <>
          <section className="mt-5 border rounded-2xl p-4 bg-white">
            <h2 className="font-bold text-gray-900">1. निकलते समय लोकेशन शेयर करें</h2>
            <p className="text-sm text-gray-600">Share your location when you leave. The customer sees you on the map.</p>
            {job.canShare ? (
              <button onClick={sharing ? stopSharing : startSharing}
                className={`w-full mt-3 font-bold py-3.5 rounded-xl text-white ${sharing ? 'bg-gray-600' : 'bg-green-600'}`}>
                {sharing ? 'बंद करें / Stop sharing' : '📍 लोकेशन शेयर करें / Share my location'}
              </button>
            ) : (
              <p className="mt-3 text-sm bg-orange-50 text-orange-800 rounded-xl p-3">
                यह बटन काम से 6 घंटे पहले खुलेगा। / This opens 6 hours before the job
                {job.shareFrom ? `: ${formatDateTime(istDate(job.shareFrom), istTime(job.shareFrom))}` : ''}.
              </p>
            )}
            {sharing && (
              <p className="mt-2 text-sm text-green-700" role="status">
                {sentAt ? `ग्राहक को दिख रहा है / Customer can see you · ${sentAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : 'लोकेशन ढूँढ रहे हैं… / Finding your location…'}
                <span className="block text-gray-600">यह पेज खुला रखें। / Keep this page open.</span>
              </p>
            )}
            {shareError && <p className="mt-2 text-sm text-red-600" role="alert">{shareError}</p>}
          </section>

          {job.rental && <RentalCheck owner={{ token }} viewer="vendor" hindi />}

          {job.canStart && (
            <form onSubmit={submitCode} className="mt-4 border rounded-2xl p-4 bg-white">
              <h2 className="font-bold text-gray-900">2. पहुँचकर ग्राहक से कोड लें</h2>
              <label htmlFor="code" className="text-sm text-gray-600">When you arrive, ask the customer for the start code.</label>
              <div className="flex gap-2 mt-3">
                <input id="code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric" autoComplete="off" placeholder="0000"
                  className="flex-1 min-w-0 border border-gray-300 rounded-xl px-4 py-3 text-xl font-bold tracking-widest text-center" />
                <button disabled={starting || code.length < 4} className="bg-orange-500 text-white font-bold px-5 rounded-xl disabled:opacity-50">
                  {starting ? '…' : 'शुरू करें / Start'}
                </button>
              </div>
              {codeError && <p className="mt-2 text-sm text-red-600" role="alert">{codeError}</p>}
            </form>
          )}
        </>
      )}
      {job.started && job.rental && <RentalCheck owner={{ token }} viewer="vendor" hindi />}
      {job.canFinish && <Finish token={token} rental={!!job.rental} onFinished={() => setFinished(true)} onClosed={() => setClosed(true)} />}
      <p className="text-xs text-gray-500 text-center mt-6">यह लिंक सिर्फ़ आपके लिए है। / This link is only for you, please don&apos;t forward it.</p>
    </Shell>
  );
}

const JOB_NAMES: Record<string, string> = { AT_HOME: 'घर पर / At home', MONTHLY_COOK: 'पूरा महीना / One month' };
const jobName = (t: string) => JOB_NAMES[t] ?? t.replace(/_/g, ' ');

const REASONS = [
  ['उस दिन दूसरा काम है', 'Busy that day'],
  ['बहुत दूर है', 'Too far'],
  ['पैसे कम हैं', 'Pay is too low'],
  ['तबीयत ठीक नहीं या गाड़ी ख़राब है', 'Not well, or vehicle broke down'],
] as const;

/** "Will you do this job?" A yes can still become a no until the job starts. */
function Answer({ token, accepted, onAccepted, onDeclined, onClosed }: {
  token: string; accepted: boolean; onAccepted: (j: VendorJob) => void; onDeclined: () => void; onClosed: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send(call: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await call(); } catch (e: any) {
      if (e?.status === 404) onClosed();
      else setError(e?.status === 409 && e.message ? e.message : 'नहीं पहुँचा, फिर कोशिश करें। / Not sent, please try again.');
    }
    setBusy(false);
  }
  const why = [reason, note.trim()].filter(Boolean).join('. ');

  return (
    <section aria-label="Your answer" className={`mt-4 border rounded-2xl p-4 ${accepted ? 'bg-green-50 border-green-200' : 'bg-white border-orange-300'}`}>
      {accepted
        ? <p className="font-bold text-green-800" role="status">✓ आपने हाँ कहा है / You accepted this job</p>
        : <h2 className="font-bold text-gray-900">क्या आप यह काम करेंगे? / Will you do this job?</h2>}
      {!asking && !accepted && (
        <button disabled={busy} onClick={() => send(async () => onAccepted(await api.acceptVendorJob(token)))}
          className="w-full mt-3 bg-green-600 text-white font-bold py-3.5 rounded-xl disabled:opacity-50">
          {busy ? '…' : 'हाँ, मैं आऊँगा / Yes, I’ll do it'}
        </button>
      )}
      {!asking && (accepted
        ? <button onClick={() => setAsking(true)} className="mt-1 py-2 text-sm text-gray-700 underline">अब नहीं आ सकते? / Can’t do it any more?</button>
        : <button disabled={busy} onClick={() => setAsking(true)} className="w-full mt-2 bg-white border border-gray-300 font-semibold py-3 rounded-xl">नहीं कर सकता / Can’t do it</button>)}
      {asking && (
        <form className="mt-3" onSubmit={e => { e.preventDefault(); send(async () => { await api.declineVendorJob(token, why); onDeclined(); }); }}>
          <fieldset>
            <legend className="text-sm text-gray-700">क्यों नहीं? / Why not?</legend>
            {REASONS.map(([hi, en]) => (
              <label key={en} className="flex items-center gap-3 py-2.5">
                <input type="radio" name="reason" checked={reason === en} onChange={() => setReason(en)} className="h-5 w-5 shrink-0" />
                <span>{hi} / {en}</span>
              </label>
            ))}
          </fieldset>
          <label htmlFor="why" className="text-sm text-gray-700">या लिखें / Or write it</label>
          <input id="why" value={note} onChange={e => setNote(e.target.value)} maxLength={200} className="w-full mt-1 border border-gray-300 rounded-xl px-4 py-3" />
          <button disabled={busy || !why} className="w-full mt-3 bg-red-600 text-white font-bold py-3.5 rounded-xl disabled:opacity-50">
            {busy ? '…' : 'भेजें, मैं नहीं आऊँगा / Send, I won’t come'}
          </button>
          <button type="button" onClick={() => setAsking(false)} className="w-full mt-2 py-3 font-semibold text-gray-700">वापस / Back</button>
        </form>
      )}
      {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}
    </section>
  );
}

/** "The job is done". Asks once more, because the link closes and the address is gone. */
function Finish({ token, rental, onFinished, onClosed }: { token: string; rental: boolean; onFinished: () => void; onClosed: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await api.finishVendorJob(token);
      onFinished();
    } catch (e: any) {
      if (e?.status === 404) onClosed();
      else setError(e?.status === 409 && e.message ? e.message : 'नहीं पहुँचा, फिर कोशिश करें। / Not sent, please try again.');
      setBusy(false);
    }
  }

  return (
    <section aria-label="Finish the job" className="mt-4 border rounded-2xl p-4 bg-white">
      {!asking ? (
        <>
          <h2 className="font-bold text-gray-900">काम पूरा हो गया? / Is the job done?</h2>
          <button onClick={() => setAsking(true)} className="w-full mt-3 bg-green-600 text-white font-bold py-3.5 rounded-xl">
            ✓ काम पूरा हुआ / Job done
          </button>
        </>
      ) : (
        <>
          <p className="font-bold text-gray-900">{rental ? 'क्या सारा सामान वापस मिल गया? / Did you get all the items back?' : 'क्या पूरा काम हो गया? / Is all the work finished?'}</p>
          <p className="text-sm text-gray-600 mt-1">इसके बाद यह लिंक बंद हो जाएगा। / After this, the link closes.</p>
          <button disabled={busy} onClick={send} className="w-full mt-3 bg-green-600 text-white font-bold py-3.5 rounded-xl disabled:opacity-50">
            {busy ? '…' : 'हाँ, पूरा हुआ / Yes, it’s done'}
          </button>
          <button type="button" disabled={busy} onClick={() => setAsking(false)} className="w-full mt-2 py-3 font-semibold text-gray-700">अभी नहीं / Not yet</button>
        </>
      )}
      {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}
    </section>
  );
}

/** Pay is shown to the paisa: ₹3,510.50, not rounded to ₹3,511. */
const exactRupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0 })}`;
const istDate = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const istTime = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="bg-gray-50 min-h-screen"><div className="max-w-md mx-auto px-4 py-6">{children}</div></div>;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="px-4 py-3">
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="text-gray-900 break-words">{children}</dd>
    </div>
  );
}
