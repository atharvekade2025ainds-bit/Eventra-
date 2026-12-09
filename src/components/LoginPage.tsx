import React, { useCallback, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Mail,
  ShieldCheck,
  Smartphone,
  User,
} from 'lucide-react';
import type { EventraUserSession } from '../types.ts';

interface LoginPageProps {
  onLogin: (session: EventraUserSession) => void;
}

const COUNTRY_CODES = [
  { code: '+91', label: '+91 (IN)' },
  { code: '+1', label: '+1 (US)' },
  { code: '+44', label: '+44 (UK)' },
  { code: '+65', label: '+65 (SG)' },
  { code: '+971', label: '+971 (AE)' },
  { code: '+49', label: '+49 (DE)' },
  { code: '+61', label: '+61 (AU)' },
];

function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0] || 'Organizer';
  const words = local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  return words.length > 0 ? words.join(' ') : 'Organizer';
}

function maskPhoneIdentifier(countryCode: string, digits: string): string {
  if (digits.length <= 4) return `${countryCode} ${digits}`;
  const tail = digits.slice(-4);
  return `${countryCode} ••••••${tail}`;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLogin }) => {
  const [authTab, setAuthTab] = useState<'gmail' | 'phone'>('gmail');

  // Gmail form state
  const [gmail, setGmail] = useState('');
  const [organizerName, setOrganizerName] = useState('');
  const [gmailError, setGmailError] = useState<string | null>(null);

  // Phone + OTP form state
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const handleGmailSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const cleanedEmail = gmail.trim().toLowerCase();
      const gmailRegex = /^[a-zA-Z0-9._%+-]+@gmail\.com$/;
      if (!gmailRegex.test(cleanedEmail)) {
        setGmailError('Please enter a valid @gmail.com email address.');
        return;
      }

      setGmailError(null);
      const derivedName = organizerName.trim() || deriveNameFromEmail(cleanedEmail);
      onLogin({
        name: derivedName,
        identifier: cleanedEmail,
        authMethod: 'gmail',
        signedInAt: new Date().toISOString(),
      });
    },
    [gmail, organizerName, onLogin]
  );

  const handleSendOtp = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const digitsOnly = phoneNumber.replace(/\D/g, '');
      if (digitsOnly.length !== 10) {
        setPhoneError('Please enter a valid 10-digit phone number.');
        return;
      }
      setPhoneError(null);
      setOtpSent(true);
      setOtpCode('');
    },
    [phoneNumber]
  );

  const handleVerifyOtp = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const digitsOnly = phoneNumber.replace(/\D/g, '');
      const cleanedOtp = otpCode.replace(/\D/g, '');
      if (!/^\d{6}$/.test(cleanedOtp)) {
        setPhoneError('Enter the 6-digit OTP (Demo OTP: 123456).');
        return;
      }

      setPhoneError(null);
      onLogin({
        name: `Organizer (${digitsOnly.slice(-4)})`,
        identifier: maskPhoneIdentifier(countryCode, digitsOnly),
        authMethod: 'phone',
        signedInAt: new Date().toISOString(),
      });
    },
    [phoneNumber, otpCode, countryCode, onLogin]
  );

  const handleGuestLogin = useCallback(() => {
    onLogin({
      name: 'Guest Organizer',
      identifier: 'Guest Mode',
      authMethod: 'guest',
      signedInAt: new Date().toISOString(),
    });
  }, [onLogin]);

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0B0F19] p-4 text-slate-100">
      {/* Subtle radial indigo/violet glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-36 left-1/2 h-[520px] w-[720px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-indigo-600/20 via-violet-600/15 to-sky-500/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 right-1/4 h-[360px] w-[480px] rounded-full bg-indigo-500/10 blur-3xl"
      />

      <main className="relative z-10 w-full max-w-md rounded-2xl border border-slate-800 bg-[#111827]/90 p-8 shadow-2xl backdrop-blur-md">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center gap-3">
            <div
              aria-hidden="true"
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-sky-500 p-2.5 shadow-lg shadow-indigo-500/25"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-6 w-6 text-white"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M12 5.5L6.5 16.5H17.5L12 5.5Z"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity="0.85"
                />
                <circle cx="12" cy="5.5" r="2.25" fill="currentColor" />
                <circle cx="6.5" cy="16.5" r="2.25" fill="currentColor" />
                <circle cx="17.5" cy="16.5" r="2.25" fill="currentColor" />
              </svg>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-display text-2xl font-extrabold tracking-tight bg-gradient-to-r from-white via-slate-100 to-indigo-300 bg-clip-text text-transparent">
                Eventra
              </span>
              <span className="inline-flex items-center rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold tracking-tight text-indigo-300">
                AI Event Trio
              </span>
            </div>
          </div>

          <p className="mt-3 text-sm text-slate-400 leading-relaxed">
            Sign in to orchestrate events with Mastermind, Workhorse &amp; Devil&apos;s Advocate
          </p>
        </div>

        {/* Auth Method Segmented Toggle */}
        <div
          role="tablist"
          aria-label="Sign-in method"
          className="mt-6 grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-[#0B0F19] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={authTab === 'gmail'}
            onClick={() => {
              setAuthTab('gmail');
              setPhoneError(null);
            }}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
              authTab === 'gmail'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Mail className="h-3.5 w-3.5 text-indigo-400" />
            <span>Gmail</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={authTab === 'phone'}
            onClick={() => {
              setAuthTab('phone');
              setGmailError(null);
            }}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
              authTab === 'phone'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5 text-emerald-400" />
            <span>Phone Number</span>
          </button>
        </div>

        {/* Tab 1: Gmail Sign-In */}
        {authTab === 'gmail' && (
          <form onSubmit={handleGmailSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="login-gmail-input"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                Gmail Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-gmail-input"
                  type="email"
                  autoComplete="email"
                  value={gmail}
                  onChange={(e) => {
                    setGmail(e.target.value);
                    if (gmailError) setGmailError(null);
                  }}
                  placeholder="organizer@gmail.com"
                  className="w-full rounded-xl border border-slate-800 bg-[#0B0F19] py-2.5 pr-3.5 pl-10 text-sm text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              {gmailError && (
                <p className="mt-1.5 text-xs font-medium text-rose-400">{gmailError}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-name-input"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                Organizer Name <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="login-name-input"
                type="text"
                autoComplete="name"
                value={organizerName}
                onChange={(e) => setOrganizerName(e.target.value)}
                placeholder="Auto-derived from Gmail if left blank"
                className="w-full rounded-xl border border-slate-800 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/50 transition-all hover:from-indigo-500 hover:to-violet-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <span>Continue with Gmail</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}

        {/* Tab 2: Phone Number + OTP Sign-In */}
        {authTab === 'phone' && (
          <form
            onSubmit={otpSent ? handleVerifyOtp : handleSendOtp}
            className="mt-5 space-y-4"
          >
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="login-phone-input"
                  className="text-xs font-semibold text-slate-300"
                >
                  Phone Number
                </label>
                {otpSent && (
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setOtpCode('');
                      setPhoneError(null);
                    }}
                    className="rounded text-[11px] font-medium text-indigo-400 hover:text-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                  >
                    Change number
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <select
                  id="login-country-code"
                  aria-label="Country code"
                  disabled={otpSent}
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="rounded-xl border border-slate-800 bg-[#0B0F19] px-2.5 py-2.5 font-mono text-xs font-medium text-slate-200 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>

                <input
                  id="login-phone-input"
                  type="tel"
                  inputMode="numeric"
                  disabled={otpSent}
                  maxLength={14}
                  value={phoneNumber}
                  onChange={(e) => {
                    setPhoneNumber(e.target.value);
                    if (phoneError) setPhoneError(null);
                  }}
                  placeholder="9876543210"
                  className="min-w-0 flex-1 rounded-xl border border-slate-800 bg-[#0B0F19] px-3.5 py-2.5 font-mono text-sm text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
                />
              </div>
            </div>

            {otpSent && (
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="login-otp-input"
                    className="text-xs font-semibold text-slate-300"
                  >
                    Enter 6-Digit OTP
                  </label>
                  <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
                    Demo OTP: 123456
                  </span>
                </div>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-otp-input"
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => {
                      setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (phoneError) setPhoneError(null);
                    }}
                    placeholder="123456"
                    className="w-full rounded-xl border border-slate-800 bg-[#0B0F19] py-2.5 pr-3.5 pl-10 font-mono text-sm tracking-[0.25em] text-slate-100 placeholder:tracking-normal placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>
            )}

            {phoneError && (
              <p className="text-xs font-medium text-rose-400">{phoneError}</p>
            )}

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/50 transition-all hover:from-indigo-500 hover:to-violet-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              {otpSent ? (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>Verify &amp; Continue</span>
                </>
              ) : (
                <>
                  <span>Send OTP</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* OR Divider */}
        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-800" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            OR
          </span>
          <div className="h-px flex-1 bg-slate-800" />
        </div>

        {/* Enter as a Guest (1-Click Judge Access) */}
        <button
          type="button"
          onClick={handleGuestLogin}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
          <User className="h-4 w-4 text-sky-400" />
          <span>Enter as a Guest</span>
        </button>

        <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400/80" />
          <span>Session saved locally for seamless workspace reloads</span>
        </div>
      </main>
    </div>
  );
};
