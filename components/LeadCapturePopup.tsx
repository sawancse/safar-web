'use client';

import { useState, useEffect } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
/** Matches booking-service coupon WELCOME10 (V55): 10% off, max ₹1,000, first stay only. */
const WELCOME_CODE = 'WELCOME10';

export default function LeadCapturePopup() {
  const [show, setShow] = useState(false);
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // Don't show if: already dismissed, already submitted, or user is logged in
    const alreadyShown = sessionStorage.getItem('lead_popup_shown');
    const alreadySubmitted = localStorage.getItem('lead_submitted');
    const token = localStorage.getItem('access_token');

    if (alreadyShown || alreadySubmitted || token) return;
    if (/^\/(supaul|tent)(\/|$)/.test(window.location.pathname)) return;   // these have their own form

    // Show after 30 seconds of browsing
    const timer = setTimeout(() => {
      setShow(true);
      sessionStorage.setItem('lead_popup_shown', '1');
    }, 30000);

    return () => clearTimeout(timer);
  }, []);

  if (!show || dismissed) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !email.includes('@')) return;
    setLoading(true);
    try {
      // Show the code even if the lead save fails: the promise was made on screen.
      await fetch(`${API_URL}/api/v1/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          city: city || undefined,
          source: 'WEBSITE_POPUP',
        }),
      }).catch(() => {});
    } finally {
      setSubmitted(true);
      localStorage.setItem('lead_submitted', '1');
      localStorage.setItem('welcome_coupon', WELCOME_CODE);
      setLoading(false);
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(WELCOME_CODE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked: code is visible anyway */ }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm animate-in fade-in"
      onClick={() => { setDismissed(true); setShow(false); }}>
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="bg-[#003B95] px-6 py-5 relative">
          <button onClick={() => { setDismissed(true); setShow(false); }}
            className="absolute top-3 right-3 text-white/50 hover:text-white text-xl">&times;</button>
          <p className="text-[#FFB700] text-sm font-bold uppercase tracking-wide">Exclusive Deals</p>
          <h3 className="text-white text-xl font-bold mt-1">Get 10% off your first stay</h3>
          <p className="text-white/70 text-sm mt-1">Up to ₹1,000 off. We’ll send the code to your email.</p>
        </div>

        {submitted ? (
          <div className="px-6 py-6 text-center">
            <p className="text-3xl mb-2">🎉</p>
            <p className="text-lg font-bold text-gray-900">You're in! Here's your code</p>
            <div className="mt-4 border-2 border-dashed border-[#FFB700] bg-amber-50 rounded-xl py-4">
              <p className="text-xs uppercase tracking-wide text-gray-500">Use at checkout</p>
              <p className="text-2xl font-extrabold tracking-[0.2em] text-[#003B95] mt-1">{WELCOME_CODE}</p>
              <p className="text-xs text-gray-500 mt-1">10% off your first stay · up to ₹1,000</p>
            </div>
            <div className="mt-4 flex gap-2">
              <button onClick={copyCode}
                className="flex-1 bg-[#003B95] text-white font-semibold py-2.5 rounded-xl hover:bg-[#00296b] transition">
                {copied ? 'Copied ✓' : 'Copy code'}
              </button>
              <button onClick={() => { setShow(false); setDismissed(true); }}
                className="flex-1 border border-gray-200 text-gray-700 font-semibold py-2.5 rounded-xl hover:bg-gray-50 transition">
                Start exploring
              </button>
            </div>
            <p className="text-[11px] text-gray-400 mt-3">We've also emailed it to you. Log in to use it on your first booking.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="px-6 py-5 space-y-3">
            <div>
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="Your email address"
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#003B95]/30 focus:border-[#003B95]"
              />
            </div>
            <div>
              <select
                value={city}
                onChange={e => setCity(e.target.value)}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#003B95]/30 text-gray-700"
              >
                <option value="">Select your city (optional)</option>
                {['Mumbai', 'Delhi', 'Bangalore', 'Hyderabad', 'Chennai', 'Pune', 'Kolkata', 'Goa', 'Jaipur', 'Kochi'].map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <button type="submit" disabled={loading}
              className="w-full bg-[#003B95] text-white font-semibold py-3 rounded-xl hover:bg-[#00296b] transition disabled:opacity-50">
              {loading ? 'Subscribing...' : 'Get My 10% Off'}
            </button>
            <p className="text-[10px] text-gray-400 text-center">
              No spam. Unsubscribe anytime. By subscribing you agree to our <a href="/privacy" className="underline">privacy policy</a>.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
