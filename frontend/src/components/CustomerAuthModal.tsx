import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X, AlertCircle, CheckCircle2, Eye, EyeOff,
  Mail, Lock, User, Phone, ArrowRight,
  ShieldCheck, Car, Star, Clock, Headphones, Sparkles,
} from 'lucide-react';
import { apiRequest, normalizeIndianMobileNumber } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import type { CustomerUser, IntegrationStatus } from '../types/index.ts';

interface CustomerAuthModalProps {
  open: boolean;
  initialTab?: 'login' | 'register';
  initialEmail?: string;
  integrations: IntegrationStatus;
  onClose: () => void;
  onAuthSuccess: () => void;
  onSwitchToAdmin: () => void;
}

type AuthTab = 'login' | 'register' | 'forgot' | 'reset' | 'otp-send' | 'otp-verify';

// Brand colors: gold=#F59E0B, dark=#0F172A, teal=#073B4C
const inputCls =
  'w-full pl-10 pr-4 py-3.5 text-sm bg-[#F8FAFC] border border-slate-200 rounded-2xl ' +
  'focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/25 ' +
  'transition-all placeholder:text-slate-400 text-slate-800 shadow-sm';

const btnPrimary =
  'w-full py-3.5 px-4 rounded-2xl font-extrabold text-sm transition-all cursor-pointer disabled:opacity-50 ' +
  'flex items-center justify-center gap-2.5 ' +
  'bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#F59E0B] hover:from-[#D97706] hover:via-[#F59E0B] hover:to-[#D97706] ' +
  'text-[#0F172A] shadow-xl shadow-amber-300/40 active:scale-[0.97] hover:shadow-amber-300/60 hover:-translate-y-0.5';

function FieldIcon({ icon: Icon }: { icon: React.ElementType }) {
  return <Icon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />;
}

function Spinner() {
  return <div className="w-4 h-4 border-2 border-[#0F172A]/30 border-t-[#0F172A] rounded-full animate-spin" />;
}

export function CustomerAuthModal({
  open, initialTab = 'login', initialEmail = '',
  integrations, onClose, onAuthSuccess,
}: CustomerAuthModalProps) {
  const { setCustomerSession } = useAuth();
  const [tab, setTab] = useState<AuthTab>('login');
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const [loginForm, setLoginForm] = useState({ identifier: '', password: '' });
  const [regForm, setRegForm] = useState({ fullName: '', username: '', email: '', phone: '', password: '' });
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetForm, setResetForm] = useState({ email: '', resetCode: '', newPassword: '' });
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState(['', '', '', '', '', '']);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setShowPw(false);
    setError(null);
    setInfo(null);
    if (initialTab === 'register' && initialEmail) setRegForm((f) => ({ ...f, email: initialEmail }));
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, initialTab, initialEmail]);

  const go = (t: AuthTab) => { setTab(t); setError(null); setInfo(null); setShowPw(false); };

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault(); setError(null); setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: CustomerUser }>('/api/auth/login', { method: 'POST', body: loginForm });
      setCustomerSession(res.token, res.user); onAuthSuccess();
    } catch (err: any) { setError(err?.message || 'Sign in failed.'); }
    finally { setLoading(false); }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const phone = normalizeIndianMobileNumber(regForm.phone);
    if (!phone) { setError('Enter a valid 10-digit Indian mobile number.'); return; }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: CustomerUser }>('/api/auth/register', { method: 'POST', body: { ...regForm, phone } });
      setCustomerSession(res.token, res.user); onAuthSuccess();
    } catch (err: any) { setError(err?.message || 'Registration failed.'); }
    finally { setLoading(false); }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault(); setError(null); setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', { method: 'POST', body: { email: forgotEmail } });
      setInfo(res.message); setResetForm((r) => ({ ...r, email: forgotEmail }));
    } catch (err: any) { setError(err?.message || 'Unable to process request.'); }
    finally { setLoading(false); }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault(); setError(null); setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', { method: 'POST', body: resetForm });
      setInfo(res.message); go('login');
    } catch (err: any) { setError(err?.message || 'Unable to reset password.'); }
    finally { setLoading(false); }
  }

  async function handleOtpSend(e: React.FormEvent) {
    e.preventDefault(); setError(null); setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/otp/send', { method: 'POST', body: { email: otpEmail } });
      setInfo(res.message);
      setOtpCode(['', '', '', '', '', '']);
      go('otp-verify');
    } catch (err: any) { setError(err?.message || 'Failed to send code.'); }
    finally { setLoading(false); }
  }

  async function handleOtpVerify(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const otp = otpCode.join('');
    if (otp.length !== 6) { setError('Enter all 6 digits.'); return; }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: CustomerUser }>('/api/auth/otp/verify', { method: 'POST', body: { email: otpEmail, otp } });
      setCustomerSession(res.token, res.user); onAuthSuccess();
    } catch (err: any) { setError(err?.message || 'Invalid or expired code.'); }
    finally { setLoading(false); }
  }

  function handleOtpInput(i: number, val: string) {
    const digit = val.replace(/\D/g, '').slice(-1);
    const next = [...otpCode]; next[i] = digit; setOtpCode(next);
    if (digit && i < 5) otpRefs.current[i + 1]?.focus();
  }

  function handleOtpKey(i: number, e: React.KeyboardEvent) {
    if (e.key === 'Backspace' && !otpCode[i] && i > 0) otpRefs.current[i - 1]?.focus();
  }

  async function handleGoogleLogin() {
    setError(null);
    try {
      const res = await apiRequest<{ url: string }>('/api/auth/google/url');
      if (res.url) window.location.href = res.url;
    } catch { setError('Google Sign-In unavailable.'); }
  }

  const isLoginOrReg = tab === 'login' || tab === 'register';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
          className="fixed inset-0 z-50 bg-[#0F172A]/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
          role="dialog" aria-modal="true" aria-labelledby="auth-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.97 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-[820px] rounded-3xl overflow-hidden shadow-[0_32px_80px_-12px_rgba(15,23,42,0.6)] flex flex-col lg:flex-row max-h-[96vh]"
          >
            {/* ══════════════════════════════════
                LEFT PANEL — Premium Brand Showcase
                (hidden on mobile, shown on lg+)
            ══════════════════════════════════ */}
            <div className="hidden lg:flex flex-col justify-between relative w-[42%] shrink-0 overflow-hidden"
              style={{ background: 'linear-gradient(145deg, #0F172A 0%, #073B4C 50%, #0A4D5E 100%)' }}>

              {/* Decorative circles */}
              <div className="absolute -top-20 -right-20 w-64 h-64 bg-[#F59E0B]/10 rounded-full blur-3xl" />
              <div className="absolute -bottom-10 -left-10 w-56 h-56 bg-[#F59E0B]/8 rounded-full blur-2xl" />
              {/* Grid texture */}
              <div className="absolute inset-0 opacity-[0.04]"
                style={{ backgroundImage: 'linear-gradient(#ffffff 1px,transparent 1px),linear-gradient(90deg,#ffffff 1px,transparent 1px)', backgroundSize: '28px 28px' }} />

              {/* Top — Logo + copy */}
              <div className="relative z-10 p-8">
                {/* Logo badge */}
                <div className="flex items-center gap-3 mb-7">
                  <div className="w-10 h-10 bg-gradient-to-br from-[#F59E0B] to-[#D97706] rounded-2xl flex items-center justify-center shadow-lg shadow-amber-500/30">
                    <Car className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <div className="text-white font-extrabold text-sm tracking-widest">NANDINI TRAVEL</div>
                    <div className="text-white/40 text-[10px] tracking-wider uppercase">Premium Chauffeur Service</div>
                  </div>
                </div>

                {/* Headline */}
                <div className="mb-7">
                  <div className="inline-flex items-center gap-1.5 bg-[#F59E0B]/15 border border-[#F59E0B]/30 rounded-full px-3 py-1 mb-3">
                    <Sparkles className="w-3 h-3 text-[#F59E0B]" />
                    <span className="text-[10px] font-bold text-[#FBBF24] tracking-wider uppercase">Premium Membership</span>
                  </div>
                  <h2 className="text-white text-2xl font-extrabold leading-tight">
                    Welcome<br />
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#F59E0B] to-[#FCD34D]">
                      Back!
                    </span>
                  </h2>
                  <p className="text-white/50 text-xs mt-2 leading-relaxed">
                    Your Journey,<br />Our Responsibility
                  </p>
                </div>

                {/* Features */}
                <div className="space-y-3">
                  {[
                    { icon: Car, label: 'Premium Fleet', desc: 'Luxury vehicles, every ride' },
                    { icon: ShieldCheck, label: 'Safe & Verified', desc: 'Background-checked chauffeurs' },
                    { icon: Headphones, label: '24/7 Dispatch', desc: 'Round-the-clock support' },
                  ].map(({ icon: Icon, label, desc }) => (
                    <div key={label} className="flex items-center gap-3 group">
                      <div className="w-8 h-8 bg-white/8 border border-white/10 rounded-xl flex items-center justify-center shrink-0 group-hover:bg-[#F59E0B]/15 transition-colors">
                        <Icon className="w-3.5 h-3.5 text-[#F59E0B]" />
                      </div>
                      <div>
                        <div className="text-white text-xs font-semibold leading-tight">{label}</div>
                        <div className="text-white/40 text-[11px]">{desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bottom — Testimonial card */}
              <div className="relative z-10 p-8 pt-0">
                <div className="bg-white/6 backdrop-blur-sm border border-white/10 rounded-2xl p-4">
                  <div className="flex gap-0.5 mb-2">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" />
                    ))}
                  </div>
                  <p className="text-white/75 text-xs leading-relaxed italic">
                    "Punctual, professional, and immaculate vehicles — every single time."
                  </p>
                  <div className="flex items-center gap-2 mt-3">
                    <div className="w-6 h-6 rounded-full bg-gradient-to-br from-[#F59E0B] to-[#D97706] flex items-center justify-center">
                      <span className="text-white text-[9px] font-bold">A</span>
                    </div>
                    <span className="text-white/40 text-[11px]">Ananya K., VP Operations</span>
                  </div>
                </div>
              </div>
            </div>

            {/* ══════════════════════════════════
                RIGHT PANEL — Form
            ══════════════════════════════════ */}
            <div className="flex-1 bg-white flex flex-col overflow-hidden min-w-0">

              {/* Mobile top brand bar — premium redesign */}
              <div className="lg:hidden relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-[#0F172A] via-[#073B4C] to-[#0A4D5E]" />
                <div className="absolute -top-6 -right-6 w-32 h-32 bg-[#F59E0B]/20 rounded-full blur-2xl" />
                <div className="absolute -bottom-4 -left-4 w-24 h-24 bg-[#F59E0B]/10 rounded-full blur-xl" />
                <div className="absolute inset-0 opacity-[0.05]"
                  style={{ backgroundImage: 'linear-gradient(#ffffff 1px,transparent 1px),linear-gradient(90deg,#ffffff 1px,transparent 1px)', backgroundSize: '20px 20px' }} />
                <div className="relative z-10 px-5 pt-4 pb-5">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 bg-gradient-to-br from-[#F59E0B] to-[#D97706] rounded-xl flex items-center justify-center shadow-lg shadow-amber-500/30">
                        <Car className="w-4 h-4 text-white" />
                      </div>
                      <div>
                        <div className="text-white font-extrabold text-xs tracking-widest">NANDINI TRAVEL</div>
                        <div className="text-white/50 text-[9px] tracking-wide">Premium Chauffeur Service</div>
                      </div>
                    </div>
                    <button onClick={onClose} aria-label="Close"
                      className="p-1.5 text-white/50 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer transition-colors">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div>
                    <h3 className="text-white text-lg font-extrabold tracking-tight leading-tight">
                      {tab === 'login' && <><span>Welcome </span><span className="text-transparent bg-clip-text bg-gradient-to-r from-[#F59E0B] to-[#FCD34D]">Back!</span></>}
                      {tab === 'register' && <><span>Create Your </span><span className="text-transparent bg-clip-text bg-gradient-to-r from-[#F59E0B] to-[#FCD34D]">Account</span></>}
                      {tab === 'forgot' && 'Reset Password'}
                      {tab === 'reset' && 'Set New Password'}
                      {tab === 'otp-send' && 'Login with OTP'}
                      {tab === 'otp-verify' && 'Verify Code'}
                    </h3>
                    <p className="text-white/50 text-[11px] mt-0.5">
                      {tab === 'login' && 'Your bookings await — sign in to continue'}
                      {tab === 'register' && 'Join thousands of happy travellers'}
                      {tab === 'forgot' && "We'll send a reset code to your email"}
                      {tab === 'reset' && 'Enter the code sent to your email'}
                      {tab === 'otp-send' && "We'll send a 6-digit code to your email"}
                      {tab === 'otp-verify' && `Code sent to ${otpEmail}`}
                    </p>
                  </div>
                  {isLoginOrReg && (
                    <div className="flex gap-2 mt-3 flex-wrap">
                      {[
                        { icon: ShieldCheck, label: 'Safe & Verified' },
                        { icon: Star, label: '5★ Rated' },
                        { icon: Headphones, label: '24/7 Support' },
                      ].map(({ icon: Icon, label }) => (
                        <div key={label} className="flex items-center gap-1 bg-white/10 border border-white/15 rounded-full px-2.5 py-1">
                          <Icon className="w-2.5 h-2.5 text-[#F59E0B]" />
                          <span className="text-white/80 text-[9px] font-semibold">{label}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Form header (desktop) */}
              <div className="hidden lg:flex items-start justify-between px-7 pt-7 pb-5">
                <div>
                  <h3 id="auth-title" className="text-xl font-extrabold text-slate-900 tracking-tight">
                    {tab === 'login' && 'Sign In to Your Account'}
                    {tab === 'register' && 'Create Your Account'}
                    {tab === 'forgot' && 'Reset Your Password'}
                    {tab === 'reset' && 'Set New Password'}
                    {tab === 'otp-send' && 'Login with Email OTP'}
                    {tab === 'otp-verify' && 'Enter Verification Code'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {tab === 'login' && 'Welcome back — your bookings await'}
                    {tab === 'register' && 'Join thousands of happy travellers'}
                    {tab === 'forgot' && "We'll send a reset code to your email"}
                    {tab === 'reset' && 'Enter the code sent to your email'}
                    {tab === 'otp-send' && "We'll send a 6-digit code valid for 10 minutes"}
                    {tab === 'otp-verify' && `Code sent to ${otpEmail}`}
                  </p>
                </div>
                <button onClick={onClose} aria-label="Close"
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer shrink-0">
                  <X className="w-5 h-5" />
                </button>
              </div>



              {/* Scrollable form body */}
              <div className="flex-1 overflow-y-auto px-5 lg:px-7 pt-5 pb-6 space-y-4">

                {/* Tab switcher */}
                {isLoginOrReg && (
                  <div className="flex bg-slate-100 rounded-2xl p-1 gap-1">
                    {(['login', 'register'] as const).map((t) => (
                      <button key={t} type="button" onClick={() => go(t)}
                        className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                          tab === t
                            ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                            : 'text-slate-500 hover:text-slate-700'
                        }`}>
                        {t === 'login' ? 'Sign In' : 'Register'}
                      </button>
                    ))}
                  </div>
                )}

                {/* Alerts */}
                {error && (
                  <div className="flex items-start gap-2.5 p-3 bg-red-50 border border-red-100 rounded-xl text-xs text-red-700">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                    <span>{error}</span>
                  </div>
                )}
                {info && (
                  <div className="flex items-start gap-2.5 p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-xs text-emerald-700">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                    <span>{info}</span>
                  </div>
                )}

                {/* ── LOGIN FORM ── */}
                {tab === 'login' && (
                  <form onSubmit={handleLogin} className="space-y-3.5">
                    <div className="relative">
                      <FieldIcon icon={Mail} />
                      <input type="text" required autoComplete="username"
                        value={loginForm.identifier}
                        onChange={(e) => setLoginForm((f) => ({ ...f, identifier: e.target.value }))}
                        placeholder="Email Address or Username"
                        className={inputCls} />
                    </div>

                    <div className="space-y-1.5">
                      <div className="relative">
                        <FieldIcon icon={Lock} />
                        <input type={showPw ? 'text' : 'password'} required autoComplete="current-password"
                          value={loginForm.password}
                          onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))}
                          placeholder="Password"
                          className={`${inputCls} pr-11`} />
                        <button type="button" onClick={() => setShowPw((s) => !s)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-0.5">
                          {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <div className="flex justify-end">
                        <button type="button" onClick={() => go('forgot')}
                          className="text-xs text-[#D97706] font-semibold hover:text-[#F59E0B] transition-colors cursor-pointer">
                          Forgot Password?
                        </button>
                      </div>
                    </div>

                    {/* Primary CTA */}
                    <button type="submit" disabled={loading} className={btnPrimary}>
                      {loading ? <Spinner /> : <><span className="text-lg">🚗</span><span>Sign In</span><ArrowRight className="w-4 h-4" /></>}
                    </button>

                    {/* Divider */}
                    <div className="flex items-center gap-3 py-0.5">
                      <div className="flex-1 h-px bg-slate-100" />
                      <span className="text-[11px] text-slate-400 font-medium">or continue with</span>
                      <div className="flex-1 h-px bg-slate-100" />
                    </div>

                    {/* Auth options */}
                    <div className={`grid gap-2.5 ${integrations.googleOAuthConfigured ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      {integrations.googleOAuthConfigured && (
                        <button type="button" onClick={handleGoogleLogin}
                          className="py-2.5 border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 text-xs font-semibold text-slate-700">
                          <svg className="w-4 h-4" viewBox="0 0 24 24">
                            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                          </svg>
                          Google
                        </button>
                      )}
                      <button type="button" onClick={() => go('otp-send')}
                        className="py-2.5 border border-[#F59E0B]/40 hover:border-[#F59E0B] hover:bg-amber-50 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 text-xs font-semibold text-[#D97706]">
                        <Mail className="w-4 h-4" />
                        Login with OTP
                      </button>
                    </div>

                    <p className="text-center text-xs text-slate-500 pt-1">
                      No account?{' '}
                      <button type="button" onClick={() => go('register')}
                        className="text-[#D97706] font-bold hover:text-[#F59E0B] transition-colors cursor-pointer">
                        Create one →
                      </button>
                    </p>
                  </form>
                )}

                {/* ── REGISTER FORM ── */}
                {tab === 'register' && (
                  <form onSubmit={handleRegister} className="space-y-3">
                    <div className="relative">
                      <FieldIcon icon={User} />
                      <input type="text" required autoComplete="name"
                        value={regForm.fullName}
                        onChange={(e) => setRegForm((f) => ({ ...f, fullName: e.target.value }))}
                        placeholder="Full Name" className={inputCls} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="relative">
                        <FieldIcon icon={User} />
                        <input type="text" required value={regForm.username}
                          onChange={(e) => setRegForm((f) => ({ ...f, username: e.target.value }))}
                          placeholder="Username" className={inputCls} />
                      </div>
                      <div className="relative">
                        <FieldIcon icon={Phone} />
                        <input type="tel" required maxLength={18} inputMode="tel"
                          value={regForm.phone}
                          onChange={(e) => setRegForm((f) => ({ ...f, phone: e.target.value }))}
                          placeholder="10-digit mobile" className={`${inputCls} tabular-nums`} />
                      </div>
                    </div>
                    <div className="relative">
                      <FieldIcon icon={Mail} />
                      <input type="email" required autoComplete="email"
                        value={regForm.email}
                        onChange={(e) => setRegForm((f) => ({ ...f, email: e.target.value }))}
                        placeholder="Email Address" className={inputCls} />
                    </div>
                    <div className="relative">
                      <FieldIcon icon={Lock} />
                      <input type={showPw ? 'text' : 'password'} required minLength={8}
                        autoComplete="new-password"
                        value={regForm.password}
                        onChange={(e) => setRegForm((f) => ({ ...f, password: e.target.value }))}
                        placeholder="Password (min 8 characters)"
                        className={`${inputCls} pr-11`} />
                      <button type="button" onClick={() => setShowPw((s) => !s)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-0.5">
                        {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <button type="submit" disabled={loading} className={btnPrimary}>
                      {loading ? <Spinner /> : <><span>Create Account</span><ArrowRight className="w-4 h-4" /></>}
                    </button>
                    <p className="text-center text-xs text-slate-500 pt-1">
                      Already registered?{' '}
                      <button type="button" onClick={() => go('login')}
                        className="text-[#D97706] font-bold hover:text-[#F59E0B] transition-colors cursor-pointer">
                        Sign In →
                      </button>
                    </p>
                  </form>
                )}

                {/* ── OTP SEND ── */}
                {tab === 'otp-send' && (
                  <form onSubmit={handleOtpSend} className="space-y-4">
                    <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200/60 rounded-2xl">
                      <div className="w-8 h-8 bg-gradient-to-br from-[#F59E0B] to-[#D97706] rounded-xl flex items-center justify-center shrink-0">
                        <Mail className="w-4 h-4 text-white" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-amber-800 mb-0.5">Passwordless Login</div>
                        <div className="text-xs text-amber-700 leading-relaxed">
                          Enter your registered email — we'll send a 6-digit code valid for 10 minutes. No password needed!
                        </div>
                      </div>
                    </div>
                    <div className="relative">
                      <FieldIcon icon={Mail} />
                      <input type="email" required value={otpEmail}
                        onChange={(e) => setOtpEmail(e.target.value)}
                        placeholder="Enter your registered email"
                        className={inputCls} />
                    </div>
                    <button type="submit" disabled={loading} className={btnPrimary}>
                      {loading ? <Spinner /> : <><Mail className="w-4 h-4" /><span>Send OTP Code</span></>}
                    </button>
                    <button type="button" onClick={() => go('login')}
                      className="w-full text-xs text-slate-500 hover:text-slate-700 cursor-pointer py-1">
                      ← Back to Sign In
                    </button>
                  </form>
                )}

                {/* ── OTP VERIFY ── */}
                {tab === 'otp-verify' && (
                  <form onSubmit={handleOtpVerify} className="space-y-5">
                    {/* Success notice */}
                    <div className="flex items-start gap-3 p-4 bg-emerald-50 border border-emerald-200/60 rounded-2xl">
                      <div className="w-8 h-8 bg-emerald-500 rounded-xl flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-4 h-4 text-white" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-emerald-800 mb-0.5">Check Your Email</div>
                        <div className="text-xs text-emerald-700 leading-relaxed">
                          A 6-digit code was sent to <span className="font-semibold">{otpEmail}</span>. Enter it below to sign in instantly.
                        </div>
                      </div>
                    </div>

                    {/* OTP boxes */}
                    <div className="space-y-3">
                      <div className="flex gap-2 justify-center">
                        {otpCode.map((digit, i) => (
                          <input
                            key={i}
                            ref={(el) => { otpRefs.current[i] = el; }}
                            type="text" inputMode="numeric" maxLength={1}
                            value={digit}
                            onChange={(e) => handleOtpInput(i, e.target.value)}
                            onKeyDown={(e) => handleOtpKey(i, e)}
                            onFocus={(e) => e.target.select()}
                            className={`w-11 h-13 sm:w-12 sm:h-14 text-center text-xl font-extrabold rounded-2xl border-2 transition-all focus:outline-none
                              ${digit
                                ? 'border-[#F59E0B] bg-amber-50 text-[#0F172A] shadow-sm shadow-amber-100'
                                : 'border-slate-200 bg-[#F8FAFC] text-slate-800 focus:border-[#F59E0B] focus:bg-white focus:ring-2 focus:ring-[#F59E0B]/20'
                              }`}
                          />
                        ))}
                      </div>
                      <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-1.5 text-xs text-slate-400">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Expires in 10 minutes</span>
                        </div>
                        <button type="button" onClick={() => { go('otp-send'); setOtpCode(['','','','','','']); }}
                          className="text-xs text-[#D97706] font-semibold hover:text-[#F59E0B] cursor-pointer transition-colors">
                          Resend Code
                        </button>
                      </div>
                    </div>

                    <button type="submit" disabled={loading || otpCode.join('').length !== 6} className={btnPrimary}>
                      {loading ? <Spinner /> : <><span>Verify & Sign In</span><ArrowRight className="w-4 h-4" /></>}
                    </button>
                    <button type="button" onClick={() => go('login')}
                      className="w-full text-xs text-slate-500 hover:text-slate-700 cursor-pointer py-1">
                      ← Back to Sign In
                    </button>
                  </form>
                )}

                {/* ── FORGOT PASSWORD ── */}
                {tab === 'forgot' && (
                  <form onSubmit={handleForgot} className="space-y-4">
                    <div className="relative">
                      <FieldIcon icon={Mail} />
                      <input type="email" required value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="Registered email address"
                        className={inputCls} />
                    </div>
                    <button type="submit" disabled={loading} className={btnPrimary}>
                      {loading ? <Spinner /> : 'Send Reset Code'}
                    </button>
                    <div className="flex items-center justify-between pt-1">
                      <button type="button" onClick={() => go('login')}
                        className="text-xs text-slate-500 hover:text-slate-700 cursor-pointer">
                        ← Back to Sign In
                      </button>
                      <button type="button" onClick={() => go('reset')}
                        className="text-xs text-[#D97706] font-semibold hover:text-[#F59E0B] cursor-pointer">
                        Have a code?
                      </button>
                    </div>
                  </form>
                )}

                {/* ── RESET PASSWORD ── */}
                {tab === 'reset' && (
                  <form onSubmit={handleReset} className="space-y-3.5">
                    {[
                      { id: 'rs-email', label: 'Email', type: 'email', key: 'email', Icon: Mail, ph: 'name@example.com' },
                      { id: 'rs-code', label: 'Reset Code', type: 'text', key: 'resetCode', Icon: Lock, ph: 'Code from your email' },
                      { id: 'rs-pw', label: 'New Password', type: showPw ? 'text' : 'password', key: 'newPassword', Icon: Lock, ph: 'Min 8 characters' },
                    ].map(({ id, label, type, key, Icon, ph }) => (
                      <div key={id} className="space-y-1.5">
                        <label htmlFor={id} className="text-xs font-semibold text-slate-600">{label}</label>
                        <div className="relative">
                          <FieldIcon icon={Icon} />
                          <input id={id} type={type} required
                            value={resetForm[key as keyof typeof resetForm]}
                            onChange={(e) => setResetForm((f) => ({ ...f, [key]: e.target.value }))}
                            placeholder={ph} className={inputCls} />
                        </div>
                      </div>
                    ))}
                    <button type="submit" disabled={loading} className={`${btnPrimary} mt-2`}>
                      {loading ? <Spinner /> : 'Update Password'}
                    </button>
                    <button type="button" onClick={() => go('login')}
                      className="w-full text-xs text-slate-500 hover:text-slate-700 cursor-pointer py-1">
                      ← Back to Sign In
                    </button>
                  </form>
                )}

              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
