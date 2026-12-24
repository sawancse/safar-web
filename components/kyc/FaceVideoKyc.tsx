'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { PrivateVideo } from '@/components/PrivateMedia';

/**
 * Face video KYC — the person records a short live clip of their face while
 * saying their name and a one-time code shown on screen, then turning their
 * head left and right. The code proves the clip was recorded now (not an old
 * video), and the reviewer compares the face with the ID photos.
 *
 * Records in the browser with MediaRecorder. Where the camera API is missing
 * (some in-app browsers) it falls back to the phone's own camera recorder via
 * a file input with capture="user".
 */

const MAX_SECONDS = 15;
const MIN_SECONDS = 4;
const MAX_FILE_BYTES = 50 * 1024 * 1024;

type Props = {
  existingUrl?: string | null;
  existingCode?: string | null;
  /** media-service folder, e.g. "host-kyc" or "vendor-kyc" */
  folder: string;
  disabled?: boolean;
  /** Admin review of the existing video: PENDING | APPROVED | REJECTED */
  reviewStatus?: string | null;
  rejectReason?: string | null;
  /** Set when the video can't be re-recorded (approved, or under review); the text says why. */
  locked?: string | null;
  onUploaded: (url: string, code: string) => Promise<void> | void;
};

type Phase = 'idle' | 'camera' | 'recording' | 'review' | 'uploading';

function newCode() {
  // 6 digits, no leading zero so it reads naturally aloud
  return String(100000 + Math.floor(Math.random() * 900000));
}

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  return candidates.find(t => MediaRecorder.isTypeSupported?.(t)) ?? '';
}

export default function FaceVideoKyc({ existingUrl, existingCode, folder, disabled, reviewStatus, rejectReason, locked, onUploaded }: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [code, setCode] = useState(newCode);
  const [seconds, setSeconds] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  const liveRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const canRecordInBrowser =
    typeof window !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== 'undefined';

  function stopStream() {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }

  useEffect(() => () => stopStream(), []);
  useEffect(() => () => { if (blobUrl) URL.revokeObjectURL(blobUrl); }, [blobUrl]);

  async function openCamera() {
    setErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: true,
      });
      streamRef.current = stream;
      setCode(newCode());
      setPhase('camera');
      // The preview <video> is attached in the effect below, once it has rendered.
    } catch (e: any) {
      setErr(e?.name === 'NotAllowedError'
        ? 'Camera or microphone permission was denied. Allow it in your browser settings, or use your phone camera below.'
        : 'Could not open the camera. Use your phone camera below instead.');
    }
  }

  function startRecording() {
    const stream = streamRef.current;
    if (!stream) return;
    const mimeType = pickMimeType();
    const rec = mimeType ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_000_000 }) : new MediaRecorder(stream);
    chunksRef.current = [];
    rec.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    rec.onstop = () => {
      const type = (rec.mimeType || mimeType || 'video/webm').split(';')[0];
      const b = new Blob(chunksRef.current, { type });
      stopStream();
      setBlob(b);
      setBlobUrl(URL.createObjectURL(b));
      setPhase('review');
    };
    recorderRef.current = rec;
    rec.start(250);
    setSeconds(0);
    setPhase('recording');
    timerRef.current = setInterval(() => setSeconds(s => s + 1), 1000);
  }

  // Attach the live stream to the preview once the <video> exists. Doing it in a
  // requestAnimationFrame raced React's render on iPad Safari: the ref was still
  // null, so the preview stayed black while recording (which uses the stream
  // directly) still worked. iOS also needs muted + playsinline set on the element
  // itself before play(), or it refuses to start the preview.
  useEffect(() => {
    if (phase !== 'camera' && phase !== 'recording') return;
    const el = liveRef.current;
    const stream = streamRef.current;
    if (!el || !stream) return;
    if (el.srcObject !== stream) {
      el.muted = true;
      el.setAttribute('muted', '');
      el.setAttribute('playsinline', '');
      el.srcObject = stream;
    }
    if (el.paused) el.play().catch(() => {});
  }, [phase]);

  // Auto-stop at the time limit
  useEffect(() => {
    if (phase === 'recording' && seconds >= MAX_SECONDS) stopRecording();
  }, [phase, seconds]);

  function stopRecording() {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }

  function cancel() {
    stopRecording();
    stopStream();
    setPhase('idle');
  }

  function retake() {
    setBlob(null);
    setBlobUrl(null);
    openCamera();
  }

  async function upload(fileOrBlob: Blob, usedCode: string) {
    const token = (typeof window !== 'undefined' ? localStorage.getItem('access_token') : '') || '';
    const type = (fileOrBlob.type || 'video/webm').split(';')[0];
    const ext = type.includes('mp4') ? 'mp4' : type.includes('quicktime') ? 'mov' : 'webm';
    const file = fileOrBlob instanceof File
      ? fileOrBlob
      : new File([fileOrBlob], `face-video.${ext}`, { type });
    setErr(null);
    setProgress(0);
    setPhase('uploading');
    try {
      const url = await api.uploadGenericFileWithProgress(file, folder, token, setProgress);
      await onUploaded(url, usedCode);
      setBlob(null);
      setBlobUrl(null);
      setPhase('idle');
    } catch (e: any) {
      setErr(e?.message || 'Upload failed. Please try again.');
      setPhase(blob ? 'review' : 'idle');
    }
  }

  async function pickNativeVideo(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!f.type.startsWith('video/')) { setErr('Please record a video'); return; }
    if (f.size > MAX_FILE_BYTES) { setErr('Video is too large — keep it under 15 seconds'); return; }
    await upload(f, code);
  }

  const instructions = (
    <ol className="text-xs text-gray-600 space-y-1 list-decimal list-inside">
      <li>Face the camera in good light, no cap or sunglasses</li>
      <li>Say your full name and this code: <span className="font-mono font-bold text-gray-900 tracking-widest">{code}</span></li>
      <li>Slowly turn your head left, then right</li>
    </ol>
  );

  return (
    <div className="border rounded-xl p-4">
      <div className="flex items-center justify-between mb-1">
        <p className="text-sm font-semibold text-gray-800">🎥 Face video verification</p>
        {existingUrl && phase === 'idle' && (
          reviewStatus === 'APPROVED' ? <span className="text-xs text-green-600 font-semibold">✓ Approved</span>
          : reviewStatus === 'REJECTED' ? <span className="text-xs text-red-600 font-semibold">✗ Not accepted</span>
          : reviewStatus === 'PENDING' ? <span className="text-xs text-amber-600 font-semibold">⏳ Under review</span>
          : <span className="text-xs text-green-600 font-semibold">✓ Recorded</span>
        )}
      </div>

      {existingUrl && phase === 'idle' && reviewStatus === 'REJECTED' && (
        <div className="mb-3 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-700">
          <p className="font-semibold">Your face video was not accepted</p>
          {rejectReason && <p className="mt-0.5">Reason: {rejectReason}</p>}
          <p className="mt-1 text-red-600">Please record a new video below.</p>
        </div>
      )}
      <p className="text-xs text-gray-500 mb-3">
        A {MIN_SECONDS}–{MAX_SECONDS} second video of your face so our team can match you to your ID.
        Only our verification team sees it.
      </p>

      {err && <div className="mb-3 bg-red-50 text-red-600 rounded-lg px-3 py-2 text-xs">{err}</div>}

      {/* Existing recording */}
      {phase === 'idle' && existingUrl && (
        <div className="mb-3">
          <PrivateVideo src={existingUrl} controls playsInline className="w-full max-h-56 rounded-lg bg-black" />
          {existingCode && <p className="text-[11px] text-gray-400 mt-1">Code spoken: {existingCode}</p>}
        </div>
      )}

      {phase === 'idle' && locked && (
        <p className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2">{locked}</p>
      )}

      {/* Idle */}
      {phase === 'idle' && !disabled && !locked && (
        <div className="space-y-3">
          {canRecordInBrowser && (
            <button type="button" onClick={openCamera}
              className="bg-orange-500 hover:bg-orange-600 text-white font-semibold px-4 py-2 rounded-lg text-sm transition">
              {existingUrl ? 'Record again' : 'Start face video'}
            </button>
          )}
          <details className="text-xs text-gray-500" open={!canRecordInBrowser}>
            <summary className="cursor-pointer select-none">
              {canRecordInBrowser ? 'Camera not working? Use your phone camera' : 'Record with your phone camera'}
            </summary>
            <div className="mt-2 space-y-2">
              {instructions}
              <label className="inline-block cursor-pointer border border-orange-400 text-orange-600 font-semibold px-4 py-2 rounded-lg text-sm hover:bg-orange-50">
                Open camera
                <input type="file" accept="video/*" capture="user" className="hidden" onChange={pickNativeVideo} />
              </label>
            </div>
          </details>
        </div>
      )}

      {/* Live camera / recording */}
      {(phase === 'camera' || phase === 'recording') && (
        <div className="space-y-3">
          <div className="relative">
            <video ref={liveRef} muted playsInline autoPlay
              className="w-full max-h-72 rounded-lg bg-black object-cover -scale-x-100" />
            {phase === 'recording' && (
              <span className="absolute top-2 left-2 bg-red-600 text-white text-xs font-bold px-2 py-1 rounded-full flex items-center gap-1">
                <span className="w-2 h-2 bg-white rounded-full animate-pulse" /> REC {seconds}s / {MAX_SECONDS}s
              </span>
            )}
            <span className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-black/70 text-white font-mono text-lg font-bold tracking-[0.3em] px-3 py-1 rounded-lg">
              {code}
            </span>
          </div>
          {instructions}
          <div className="flex gap-2">
            {phase === 'camera' ? (
              <button type="button" onClick={startRecording}
                className="bg-red-600 hover:bg-red-700 text-white font-semibold px-4 py-2 rounded-lg text-sm">
                ● Start recording
              </button>
            ) : (
              <button type="button" onClick={stopRecording} disabled={seconds < MIN_SECONDS}
                className="bg-gray-900 text-white font-semibold px-4 py-2 rounded-lg text-sm disabled:opacity-50">
                {seconds < MIN_SECONDS ? `Keep going… ${MIN_SECONDS - seconds}s` : '■ Stop'}
              </button>
            )}
            <button type="button" onClick={cancel}
              className="border px-4 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
          </div>
        </div>
      )}

      {/* Review */}
      {phase === 'review' && blobUrl && (
        <div className="space-y-3">
          <video src={blobUrl} controls playsInline className="w-full max-h-72 rounded-lg bg-black" />
          <p className="text-xs text-gray-500">Check that your face is clear and you can hear the code <b>{code}</b>.</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => blob && upload(blob, code)}
              className="bg-orange-500 hover:bg-orange-600 text-white font-semibold px-4 py-2 rounded-lg text-sm">
              Use this video
            </button>
            <button type="button" onClick={retake}
              className="border px-4 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-50">Retake</button>
          </div>
        </div>
      )}

      {phase === 'uploading' && (
        <div>
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full bg-orange-500 transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-xs text-gray-500 mt-1">Uploading… {progress}%</p>
        </div>
      )}
    </div>
  );
}
