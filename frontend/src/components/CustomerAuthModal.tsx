import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X, AlertCircle, CheckCircle2, Eye, EyeOff,
  Mail, Lock, User, Phone, ArrowRight,
  ShieldCheck, Car, Star, Clock, Headphones,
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

const inputCls = 'w-full pl-10 pr-4 py-3 text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:border-[#073B4C] focus:ring-2 focus:ring-[#073B4C]/10 transition-all placeholder:text-zinc-400';

function FieldIcon({ icon: Icon }: { icon: React.ElementType }) {
  return <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none" />;
}

export function CustomerAuthModal({
  open, initialTab = 'login', initialEmail = '',
  integrations, onClose, onAuthSuccess, onSwitchToAdmin,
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
    setError(null); setInfo(null);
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
          transition={{ duration: 0.18 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog" aria-modal="true" aria-labelledby="auth-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-[860px] rounded-2xl overflow-hidden shadow-2xl shadow-black/50 flex flex-col lg:flex-row max-h-[95vh]"
          >
            {/* ── LEFT PANEL (desktop only) ── */}
            <div className="hidden lg:flex flex-col justify-between relative w-[42%] shrink-0 bg-gradient-to-br from-[#052C3A] via-[#073B4C] to-[#0A5068] p-8 overflow-hidden">
              {/* Background pattern */}
              <div className="absolute inset-0 opacity-[0.06]"
                style={{ backgroundImage: 'repeating-linear-gradient(-45deg,#ffffff 0,#ffffff 1px,transparent 0,transparent 50%)', backgroundSize: '20px 20px' }} />
              <div className="absolute bottom-0 right-0 w-72 h-72 bg-[#FFB703]/10 rounded-full blur-3xl" />

              {/* Logo */}
              <div className="relative z-10">
                <div className="flex items-center gap-2.5 mb-8">
                  <div className="w-9 h-9 bg-[#FFB703] rounded-xl flex items-center justify-center shadow-lg">
                    <Car className="w-5 h-5 text-[#073B4C]" />
                  </div>
                  <div>
                    <div className="text-white font-extrabold text-sm tracking-wide">NANDINI TRAVEL</div>
                    <div className="text-white/50 text-[10px] tracking-wider">Premium Chauffeur Service</div>
                  </div>
                </div>

                <h2 className="text-white text-2xl font-extrabold leading-tight mb-2">
                  Welcome <span className="text-[#FFB703]">Back!</span>
                </h2>
                <p className="text-white/60 text-sm mb-8">Your Journey, Our Responsibility</p>

                {/* Features */}
                <div className="space-y-4">
                  {[
                    { icon: Car, label: 'Premium Cars', desc: 'Luxury fleet for every occasion' },
                    { icon: ShieldCheck, label: 'Safe & Secure', desc: 'Verified chauffeurs only' },
                    { icon: Headphones, label: '24/7 Support', desc: 'Always here to help' },
                  ].map(({ icon: Icon, label, desc }) => (
                    <div key={label} className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-white/10 rounded-xl flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4 text-[#FFB703]" />
                      </div>
                      <div>
                        <div className="text-white text-xs font-semibold">{label}</div>
                        <div className="text-white/50 text-[11px]">{desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Rating */}
              <div className="relative z-10 mt-8">
                <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/10">
                  <div className="flex items-center gap-1 mb-1">
                    {[...Array(5)].map((_, i) => <Star key={i} className="w-3.5 h-3.5 fill-[#FFB703] text-[#FFB703]" />)}
                  </div>
                  <p className="text-white/80 text-xs italic">"Punctual, professional, immaculate vehicles every single time."</p>
                  <p className="text-white/40 text-[11px] mt-1.5">— Corporate client, Mumbai</p>
                </div>
              </div>
            </div>

            {/* ── RIGHT PANEL (form) ── */}
            <div className="flex-1 bg-white flex flex-col overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-zinc-100">
                <div>
                  <h3 id="auth-title" className="text-lg font-bold text-zinc-900">
                    {tab === 'login' && 'Sign In'}
                    {tab === 'register' && 'Create Account'}
                    {tab === 'forgot' && 'Reset Password'}
                    {tab === 'reset' && 'Enter Reset Code'}
                    {tab === 'otp-send' && 'Login with OTP'}
                    {tab === 'otp-verify' && 'Verify OTP Code'}
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {tab === 'login' && 'Continue your journey with us'}
                    {tab === 'register' && 'Join to manage your bookings'}
                    {tab === 'forgot' && "We'll send a reset code to your email"}
                    {tab === 'reset' && 'Enter the code sent to your email'}
                    {tab === 'otp-send' && 'Enter your email to receive a 6-digit code'}
                    {tab === 'otp-verify' && `Code sent to ${otpEmail}`}
                  </p>
                </div>
                <button onClick={onClose} aria-label="Close"
                  className="p-2 text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 rounded-xl transition-colors cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable form */}
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">

                {/* Tab switcher */}
                {isLoginOrReg && (
                  <div className="flex bg-zinc-100 rounded-xl p-1">
                    {(['login', 'register'] as AuthTab[]).map((t) => (
                      <button key={t} type="button" onClick={() => go(t)}
                        className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                          tab === t ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500 hover:text-zinc-700'
                        }`}>
                        {t === 'login' ? 'Customer Login' : 'New Account'}
                      </button>
                    ))}
                  </div>
                )}

                {/* Alerts */}
                {error && (
                  <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-100 rounded-xl text-xs text-red-700">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                    <span>{error}</span>
                  </div>
                )}
                {info && (
                  <div className="flex items-start gap-2 p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-xs text-emerald-700">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                    <span>{info}</span>
                  </div>
                )}

                {/* ── LOGIN ── */}
                {tab === 'login' && (
                  <form onSubmit={handleLogin} className="space-y-3.5">
                    <div className="relative">
                      <FieldIcon icon={Mail} />
                      <input type="text" required value={loginForm.identifier}
                        onChange={(e) => setLoginForm((f) => ({ ...f, identifier: e.target.value }))}
                        placeholder="Email Address or Mobile Number"
                        className={inputCls} />
                    </div>
                    <div>
                      <div className="relative">
                        <FieldIcon icon={Lock} />
                        <input type={showPw ? 'text' : 'password'} required value={loginForm.password}
                          onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))}
                          placeholder="Password"
                          className={`${inputCls} pr-10`} />
                        <button type="button" onClick={() => setShowPw((s) => !s)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer">
                          {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <div className="flex justify-end mt-1.5">
                        <button type="button" onClick={() => go('forgot')}
                          className="text-xs text-[#073B4C] font-semibold hover:underline cursor-pointer">
                          Forgot Password?
                        </button>
                      </div>
                    </div>

                    <button type="submit" disabled={loading}
                      className="w-full py-3 bg-gradient-to-r from-[#073B4C] to-[#0C5368] hover:from-[#0C5368] hover:to-[#0A6680] text-white text-sm font-bold rounded-xl transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 shadow-md">
                      {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        : <><span>Login</span><ArrowRight className="w-4 h-4" /></>}
                    </button>

                    {/* Divider */}
                    <div className="flex items-center gap-3">
                      <div className="flex-1 border-t border-zinc-100" />
                      <span className="text-xs text-zinc-400">or continue with</span>
                      <div className="flex-1 border-t border-zinc-100" />
                    </div>

                    {/* Social / OTP buttons */}
                    <div className="flex gap-2.5">
                      {integrations.googleOAuthConfigured && (
                        <button type="button" onClick={handleGoogleLogin}
                          className="flex-1 py-2.5 border border-zinc-200 hover:bg-zinc-50 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2 text-sm font-medium text-zinc-700">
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
                        className="flex-1 py-2.5 border border-zinc-200 hover:bg-zinc-50 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2 text-sm font-medium text-zinc-700">
                        <Mail className="w-4 h-4 text-[#073B4C]" />
                        Login with OTP
                      </button>
                    </div>

                    <p className="text-center text-xs text-zinc-500">
                      Don't have an account?{' '}
                      <button type="button" onClick={() => go('register')}
                        className="text-[#073B4C] font-bold hover:underline cursor-pointer">
                        Register Now →
                      </button>
                    </p>
                  </form>
                )}

                {/* ── REGISTER ── */}
                {tab === 'register' && (
                  <form onSubmit={handleRegister} className="space-y-3">
                    <div className="relative">
                      <FieldIcon icon={User} />
                      <input type="text" required value={regForm.fullName}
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
                        <input type="tel" required maxLength={18} inputMode="tel" value={regForm.phone}
                          onChange={(e) => setRegForm((f) => ({ ...f, phone: e.target.value }))}
                          placeholder="Mobile Number" className={`${inputCls} tabular-nums`} />
                      </div>
                    </div>
                    <div className="relative">
                      <FieldIcon icon={Mail} />
                      <input type="email" required value={regForm.email}
                        onChange={(e) => setRegForm((f) => ({ ...f, email: e.target.value }))}
                        placeholder="Email Address" className={inputCls} />
                    </div>
                    <div className="relative">
                      <FieldIcon icon={Lock} />
                      <input type={showPw ? 'text' : 'password'} required minLength={8} value={regForm.password}
                        onChange={(e) => setRegForm((f) => ({ ...f, password: e.target.value }))}
                        placeholder="Password (min 8 characters)"
                        className={`${inputCls} pr-10`} />
                      <button type="button" onClick={() => setShowPw((s) => !s)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer">
                        {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <button type="submit" disabled={loading}
                      className="w-full py-3 bg-gradient-to-r from-[#073B4C] to-[#0C5368] hover:from-[#0C5368] hover:to-[#0A6680] text-white text-sm font-bold rounded-xl transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 shadow-md">
                      {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        : <><span>Create Account</span><ArrowRight className="w-4 h-4" /></>}
                    </button>
                    <p className="text-center text-xs text-zinc-500">
                      Already have an account?{' '}
                      <button type="button" onClick={() => go('login')}
                        className="text-[#073B4C] font-bold hover:underline cursor-pointer">Sign In →</button>
                    </p>
                  </form>
                )}

                {/* ── OTP SEND ── */}
                {tab === 'otp-send' && (
                  <form onSubmit={handleOtpSend} className="space-y-4">
                    <div className="p-4 bg-[#F0F9FF] border border-blue-100 rounded-xl">
                      <div className="flex items-center gap-2 mb-1">
                        <Mail className="w-4 h-4 text-blue-500" />
                        <span className="text-xs font-semibold text-blue-700">Passwordless Login</span>
                      </div>
                      <p className="text-xs text-blue-600">Enter your registered email — we'll send a 6-digit code valid for 10 minutes.</p>
                    </div>
                    <div className="relative">
                      <FieldIcon icon={Mail} />
                      <input type="email" required value={otpEmail}
                        onChange={(e) => setOtpEmail(e.target.value)}
                        placeholder="Enter your registered email"
                        className={inputCls} />
                    </div>
                    <button type="submit" disabled={loading}
                      className="w-full py-3 bg-gradient-to-r from-[#073B4C] to-[#0C5368] text-white text-sm font-bold rounded-xl transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 shadow-md">
                      {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        : <><Mail className="w-4 h-4" /><span>Send OTP Code</span></>}
                    </button>
                    <button type="button" onClick={() => go('login')} className="w-full text-xs text-zinc-500 hover:text-zinc-700 cursor-pointer">← Back to Sign In</button>
                  </form>
                )}

                {/* ── OTP VERIFY ── */}
                {tab === 'otp-verify' && (
                  <form onSubmit={handleOtpVerify} className="space-y-5">
                    <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-xl">
                      <div className="flex items-center gap-2 mb-1">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        <span className="text-xs font-semibold text-emerald-700">Check Your Email</span>
                      </div>
                      <p className="text-xs text-emerald-600">
                        A 6-digit code was sent to <strong>{otpEmail}</strong>. Enter it below to sign in.
                      </p>
                    </div>

                    {/* OTP Input boxes */}
                    <div>
                      <label className="block text-xs font-semibold text-zinc-600 mb-3 text-center">Enter 6-digit OTP</label>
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
                            className="w-11 h-12 text-center text-lg font-bold border-2 border-zinc-200 rounded-xl focus:border-[#073B4C] focus:ring-2 focus:ring-[#073B4C]/10 focus:outline-none transition-all bg-zinc-50"
                          />
                        ))}
                      </div>
                      <div className="flex items-center justify-between mt-3">
                        <div className="flex items-center gap-1 text-xs text-zinc-400">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Expires in 10 minutes</span>
                        </div>
                        <button type="button" onClick={() => go('otp-send')} className="text-xs text-[#073B4C] font-semibold hover:underline cursor-pointer">
                          Resend Code
                        </button>
                      </div>
                    </div>

                    <button type="submit" disabled={loading || otpCode.join('').length !== 6}
                      className="w-full py-3 bg-gradient-to-r from-[#073B4C] to-[#0C5368] text-white text-sm font-bold rounded-xl transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 shadow-md">
                      {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        : <><span>Verify & Sign In</span><ArrowRight className="w-4 h-4" /></>}
                    </button>
                    <button type="button" onClick={() => go('login')} className="w-full text-xs text-zinc-500 hover:text-zinc-700 cursor-pointer">← Back to Sign In</button>
                  </form>
                )}

                {/* ── FORGOT ── */}
                {tab === 'forgot' && (
                  <form onSubmit={handleForgot} className="space-y-4">
                    <div className="relative">
                      <FieldIcon icon={Mail} />
                      <input type="email" required value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="Registered email address" className={inputCls} />
                    </div>
                    <button type="submit" disabled={loading}
                      className="w-full py-3 bg-gradient-to-r from-[#073B4C] to-[#0C5368] text-white text-sm font-bold rounded-xl transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 shadow-md">
                      {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : 'Send Reset Code'}
                    </button>
                    <div className="flex items-center justify-between">
                      <button type="button" onClick={() => go('login')} className="text-xs text-zinc-500 hover:text-zinc-700 cursor-pointer">← Back to Sign In</button>
                      <button type="button" onClick={() => go('reset')} className="text-xs text-[#073B4C] font-semibold hover:underline cursor-pointer">Have a code?</button>
                    </div>
                  </form>
                )}

                {/* ── RESET ── */}
                {tab === 'reset' && (
                  <form onSubmit={handleReset} className="space-y-4">
                    {[
                      { id: 'rs-email', label: 'Email', type: 'email', key: 'email', Icon: Mail, ph: 'name@example.com' },
                      { id: 'rs-code', label: 'Reset Code', type: 'text', key: 'resetCode', Icon: Lock, ph: 'Enter code from email' },
                      { id: 'rs-pw', label: 'New Password', type: showPw ? 'text' : 'password', key: 'newPassword', Icon: Lock, ph: 'Min 8 characters' },
                    ].map(({ id, label, type, key, Icon, ph }) => (
                      <div key={id} className="space-y-1">
                        <label htmlFor={id} className="text-xs font-semibold text-zinc-600">{label}</label>
                        <div className="relative">
                          <FieldIcon icon={Icon} />
                          <input id={id} type={type} required
                            value={resetForm[key as keyof typeof resetForm]}
                            onChange={(e) => setResetForm((f) => ({ ...f, [key]: e.target.value }))}
                            placeholder={ph} className={inputCls} />
                        </div>
                      </div>
                    ))}
                    <button type="submit" disabled={loading}
                      className="w-full py-3 bg-gradient-to-r from-[#073B4C] to-[#0C5368] text-white text-sm font-bold rounded-xl transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 shadow-md">
                      {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : 'Update Password'}
                    </button>
                    <button type="button" onClick={() => go('login')} className="text-xs text-zinc-500 hover:text-zinc-700 cursor-pointer">← Back to Sign In</button>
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
