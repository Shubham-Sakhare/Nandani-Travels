import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X, AlertCircle, CheckCircle2, Eye, EyeOff,
  Mail, Lock, User, Phone, ArrowRight,
  Car, Clock, UserPlus,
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

const BANNER_IMG = '/src/assets/images/hero_luxury_chauffeur_1796588332177.jpg';

function Field({
  id, icon: Icon, label, type, value, onChange, placeholder, children, hint,
}: {
  id: string; icon: React.ElementType; label?: string; type: string;
  value: string; onChange: (v: string) => void; placeholder: string;
  children?: React.ReactNode; hint?: string;
}) {
  return (
    <div>
      {label && <label htmlFor={id} className="block text-xs font-semibold text-zinc-600 mb-1.5">{label}</label>}
      <div className="relative">
        <Icon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none" />
        <input
          id={id} type={type} required value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full pl-11 pr-4 py-3.5 text-sm bg-zinc-50 border border-zinc-200 rounded-2xl focus:outline-none focus:border-[#073B4C] focus:bg-white focus:ring-2 focus:ring-[#073B4C]/10 transition-all placeholder:text-zinc-400"
        />
        {children}
      </div>
      {hint && <p className="mt-1 text-[11px] text-zinc-400">{hint}</p>}
    </div>
  );
}

function SubmitBtn({ loading, label }: { loading: boolean; label: string }) {
  return (
    <button type="submit" disabled={loading}
      className="w-full relative py-4 bg-gradient-to-r from-[#052C3A] via-[#073B4C] to-[#0A5068] text-white text-sm font-bold rounded-2xl transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg shadow-[#073B4C]/30 overflow-hidden group">
      <div className="absolute inset-0 bg-gradient-to-r from-[#FFB703]/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
      {loading
        ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
        : <><span>{label}</span><ArrowRight className="w-4 h-4" /></>}
    </button>
  );
}

export function CustomerAuthModal({
  open, initialTab = 'login', initialEmail = '',
  onClose, onAuthSuccess,
}: CustomerAuthModalProps) {
  const { setCustomerSession } = useAuth();
  const [tab, setTab] = useState<AuthTab>('login');
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const [loginId, setLoginId] = useState('');
  const [loginPw, setLoginPw] = useState('');
  const [reg, setReg] = useState({ fullName: '', username: '', email: '', phone: '', password: '' });
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetForm, setResetForm] = useState({ email: '', resetCode: '', newPassword: '' });
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState(['', '', '', '', '', '']);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab); setShowPw(false); setError(null); setInfo(null);
    if (initialTab === 'register' && initialEmail) setReg((f) => ({ ...f, email: initialEmail }));
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [open, onClose, initialTab, initialEmail]);

  const go = (t: AuthTab) => { setTab(t); setError(null); setInfo(null); setShowPw(false); };

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault(); setError(null); setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: CustomerUser }>('/api/auth/login', {
        method: 'POST', body: { identifier: loginId, password: loginPw },
      });
      setCustomerSession(res.token, res.user); onAuthSuccess();
    } catch (err: any) { setError(err?.message || 'Sign in failed.'); }
    finally { setLoading(false); }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const phone = normalizeIndianMobileNumber(reg.phone);
    if (!phone) { setError('Enter a valid 10-digit Indian mobile number.'); return; }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: CustomerUser }>('/api/auth/register', {
        method: 'POST', body: { ...reg, phone },
      });
      setCustomerSession(res.token, res.user); onAuthSuccess();
    } catch (err: any) { setError(err?.message || 'Registration failed.'); }
    finally { setLoading(false); }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault(); setError(null); setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', { method: 'POST', body: { email: forgotEmail } });
      setInfo(res.message); setResetForm((r) => ({ ...r, email: forgotEmail }));
    } catch (err: any) { setError(err?.message || 'Unable to process.'); }
    finally { setLoading(false); }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault(); setError(null); setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', { method: 'POST', body: resetForm });
      setInfo(res.message); go('login');
    } catch (err: any) { setError(err?.message || 'Reset failed.'); }
    finally { setLoading(false); }
  }

  async function handleOtpSend(e: React.FormEvent) {
    e.preventDefault(); setError(null); setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/otp/send', { method: 'POST', body: { email: otpEmail } });
      setOtpCode(['', '', '', '', '', '']);
      go('otp-verify');
      setInfo(res.message);
    } catch (err: any) { setError(err?.message || 'Failed to send code.'); }
    finally { setLoading(false); }
  }

  async function handleOtpVerify(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const otp = otpCode.join('');
    if (otp.length !== 6) { setError('Enter all 6 digits.'); return; }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: CustomerUser }>('/api/auth/otp/verify', {
        method: 'POST', body: { email: otpEmail, otp },
      });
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

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          role="dialog" aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, y: 60 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="w-full sm:max-w-[400px] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl shadow-black/60 max-h-[96vh] flex flex-col bg-white"
          >
            {/* ── TOP BANNER ── */}
            <div className="relative h-48 sm:h-52 shrink-0 overflow-hidden">
              <img
                src={BANNER_IMG}
                alt="Nandini Travel luxury car"
                className="w-full h-full object-cover object-center"
                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
              {/* Dark gradient overlay */}
              <div className="absolute inset-0 bg-gradient-to-b from-[#052C3A]/50 via-[#073B4C]/60 to-[#052C3A]/90" />

              {/* Close button */}
              <button onClick={onClose} aria-label="Close"
                className="absolute top-4 right-4 w-8 h-8 bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-full flex items-center justify-center text-white transition-colors cursor-pointer">
                <X className="w-4 h-4" />
              </button>

              {/* Brand */}
              <div className="absolute top-4 left-4 flex items-center gap-2">
                <div className="w-8 h-8 bg-[#FFB703] rounded-xl flex items-center justify-center shadow-lg">
                  <Car className="w-4 h-4 text-[#073B4C]" />
                </div>
                <div>
                  <div className="text-white font-extrabold text-sm tracking-wide leading-none">NANDINI TRAVEL</div>
                  <div className="text-white/60 text-[9px] tracking-wider">Premium Chauffeur Service</div>
                </div>
              </div>

              {/* Welcome text */}
              <div className="absolute bottom-4 left-5">
                <h2 className="text-white text-2xl font-extrabold leading-tight">
                  Welcome <span className="text-[#FFB703]">Back!</span>
                </h2>
                <p className="text-white/70 text-xs mt-0.5">Your Journey, Our Responsibility</p>
              </div>

              {/* Tab switcher overlay — login/register only */}
              {(tab === 'login' || tab === 'register') && (
                <div className="absolute bottom-0 left-0 right-0 translate-y-1/2 px-5">
                  <div className="flex bg-white rounded-2xl p-1 shadow-xl">
                    <button type="button" onClick={() => go('login')}
                      className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        tab === 'login'
                          ? 'bg-[#073B4C] text-white shadow-md'
                          : 'text-zinc-500 hover:text-zinc-700'
                      }`}>
                      <User className="w-3.5 h-3.5" />
                      Customer Login
                    </button>
                    <button type="button" onClick={() => go('register')}
                      className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        tab === 'register'
                          ? 'bg-[#073B4C] text-white shadow-md'
                          : 'text-zinc-500 hover:text-zinc-700'
                      }`}>
                      <UserPlus className="w-3.5 h-3.5" />
                      Register
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* ── FORM AREA ── */}
            <div className={`flex-1 overflow-y-auto px-5 pb-6 ${(tab === 'login' || tab === 'register') ? 'pt-10' : 'pt-5'}`}>

              {/* Sub-title for other tabs */}
              {tab !== 'login' && tab !== 'register' && (
                <div className="mb-5">
                  <h3 className="text-lg font-bold text-zinc-900">
                    {tab === 'forgot' && 'Reset Password'}
                    {tab === 'reset' && 'Enter Reset Code'}
                    {tab === 'otp-send' && 'Login with OTP'}
                    {tab === 'otp-verify' && 'Verify Your Code'}
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {tab === 'forgot' && "Enter your email to receive a reset code"}
                    {tab === 'reset' && "Enter the code sent to your email"}
                    {tab === 'otp-send' && "We'll send a 6-digit code to your email"}
                    {tab === 'otp-verify' && `Code sent to ${otpEmail}`}
                  </p>
                </div>
              )}

              {/* Alerts */}
              <div className="space-y-3 mb-4">
                {error && (
                  <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-100 rounded-2xl text-xs text-red-700">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                    <span>{error}</span>
                  </div>
                )}
                {info && (
                  <div className="flex items-start gap-2 p-3 bg-emerald-50 border border-emerald-100 rounded-2xl text-xs text-emerald-700">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                    <span>{info}</span>
                  </div>
                )}
              </div>

              {/* ── LOGIN ── */}
              {tab === 'login' && (
                <form onSubmit={handleLogin} className="space-y-3.5">
                  <Field id="auth-id" icon={Mail} type="text" value={loginId}
                    onChange={setLoginId} placeholder="Email Address or Mobile Number" />

                  <div>
                    <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none" />
                      <input id="auth-pw" type={showPw ? 'text' : 'password'} required value={loginPw}
                        onChange={(e) => setLoginPw(e.target.value)} placeholder="Password"
                        className="w-full pl-11 pr-11 py-3.5 text-sm bg-zinc-50 border border-zinc-200 rounded-2xl focus:outline-none focus:border-[#073B4C] focus:bg-white focus:ring-2 focus:ring-[#073B4C]/10 transition-all placeholder:text-zinc-400" />
                      <button type="button" onClick={() => setShowPw((s) => !s)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer">
                        {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <div className="flex justify-end mt-2">
                      <button type="button" onClick={() => go('forgot')}
                        className="text-xs text-[#073B4C] font-semibold hover:underline cursor-pointer">
                        Forgot Password?
                      </button>
                    </div>
                  </div>

                  <SubmitBtn loading={loading} label="Login" />

                  {/* OTP Option */}
                  <div className="flex items-center gap-3">
                    <div className="flex-1 border-t border-zinc-100" />
                    <span className="text-[11px] text-zinc-400 whitespace-nowrap">or continue with</span>
                    <div className="flex-1 border-t border-zinc-100" />
                  </div>

                  <button type="button" onClick={() => go('otp-send')}
                    className="w-full py-3.5 border-2 border-zinc-200 hover:border-[#073B4C] bg-white rounded-2xl transition-colors cursor-pointer flex items-center justify-center gap-2 text-sm font-semibold text-zinc-700 hover:text-[#073B4C]">
                    <Mail className="w-4 h-4 text-[#073B4C]" />
                    Login with OTP
                  </button>

                  <div className="text-center pt-1">
                    <span className="text-xs text-zinc-500">Don't have an account? </span>
                    <button type="button" onClick={() => go('register')}
                      className="text-xs text-[#073B4C] font-bold hover:underline cursor-pointer">
                      Register Now →
                    </button>
                  </div>
                </form>
              )}

              {/* ── REGISTER ── */}
              {tab === 'register' && (
                <form onSubmit={handleRegister} className="space-y-3">
                  <Field id="reg-name" icon={User} type="text" value={reg.fullName}
                    onChange={(v) => setReg((f) => ({ ...f, fullName: v }))} placeholder="Full Name" />
                  <div className="grid grid-cols-2 gap-3">
                    <Field id="reg-user" icon={User} type="text" value={reg.username}
                      onChange={(v) => setReg((f) => ({ ...f, username: v }))} placeholder="Username" />
                    <Field id="reg-phone" icon={Phone} type="tel" value={reg.phone}
                      onChange={(v) => setReg((f) => ({ ...f, phone: v }))} placeholder="Mobile No." />
                  </div>
                  <Field id="reg-email" icon={Mail} type="email" value={reg.email}
                    onChange={(v) => setReg((f) => ({ ...f, email: v }))} placeholder="Email Address" />
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none" />
                    <input type={showPw ? 'text' : 'password'} required minLength={8} value={reg.password}
                      onChange={(e) => setReg((f) => ({ ...f, password: e.target.value }))}
                      placeholder="Password (min 8 characters)"
                      className="w-full pl-11 pr-11 py-3.5 text-sm bg-zinc-50 border border-zinc-200 rounded-2xl focus:outline-none focus:border-[#073B4C] focus:bg-white focus:ring-2 focus:ring-[#073B4C]/10 transition-all placeholder:text-zinc-400" />
                    <button type="button" onClick={() => setShowPw((s) => !s)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer">
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <SubmitBtn loading={loading} label="Create Account" />
                  <div className="text-center">
                    <span className="text-xs text-zinc-500">Already have an account? </span>
                    <button type="button" onClick={() => go('login')}
                      className="text-xs text-[#073B4C] font-bold hover:underline cursor-pointer">Sign In →</button>
                  </div>
                </form>
              )}

              {/* ── OTP SEND ── */}
              {tab === 'otp-send' && (
                <form onSubmit={handleOtpSend} className="space-y-4">
                  <div className="p-4 bg-blue-50 border border-blue-100 rounded-2xl">
                    <p className="text-xs text-blue-700">
                      Enter your registered email — we'll send a <strong>6-digit OTP</strong> valid for 10 minutes. No password needed!
                    </p>
                  </div>
                  <Field id="otp-email" icon={Mail} type="email" value={otpEmail}
                    onChange={setOtpEmail} placeholder="Enter your registered email" />
                  <SubmitBtn loading={loading} label="Send OTP Code" />
                  <button type="button" onClick={() => go('login')}
                    className="w-full text-xs text-zinc-500 hover:text-zinc-700 cursor-pointer">← Back to Sign In</button>
                </form>
              )}

              {/* ── OTP VERIFY ── */}
              {tab === 'otp-verify' && (
                <form onSubmit={handleOtpVerify} className="space-y-5">
                  <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl">
                    <div className="flex items-center gap-2 mb-1">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      <span className="text-xs font-semibold text-emerald-700">Check Your Email Inbox</span>
                    </div>
                    <p className="text-xs text-emerald-600">
                      A 6-digit code was sent to <strong>{otpEmail}</strong>. Enter it below to sign in instantly.
                    </p>
                  </div>

                  {/* OTP boxes */}
                  <div>
                    <label className="block text-xs font-semibold text-zinc-600 mb-3 text-center">Enter 6-digit OTP</label>
                    <div className="flex gap-2 justify-center">
                      {otpCode.map((digit, i) => (
                        <input key={i}
                          ref={(el) => { otpRefs.current[i] = el; }}
                          type="text" inputMode="numeric" maxLength={1} value={digit}
                          onChange={(e) => handleOtpInput(i, e.target.value)}
                          onKeyDown={(e) => handleOtpKey(i, e)}
                          onFocus={(e) => e.target.select()}
                          className={`w-11 h-12 text-center text-xl font-bold border-2 rounded-2xl focus:outline-none transition-all bg-zinc-50 ${
                            digit ? 'border-[#073B4C] bg-[#073B4C]/5 text-[#073B4C]' : 'border-zinc-200 focus:border-[#073B4C]'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center justify-between mt-3">
                      <div className="flex items-center gap-1 text-[11px] text-zinc-400">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Expires in 10 minutes</span>
                      </div>
                      <button type="button" onClick={() => { setOtpCode(['','','','','','']); go('otp-send'); }}
                        className="text-xs text-[#073B4C] font-semibold hover:underline cursor-pointer">
                        Resend Code
                      </button>
                    </div>
                  </div>

                  <SubmitBtn loading={loading} label="Verify & Sign In" />
                  <button type="button" onClick={() => go('login')}
                    className="w-full text-xs text-zinc-500 hover:text-zinc-700 cursor-pointer">← Back to Sign In</button>
                </form>
              )}

              {/* ── FORGOT ── */}
              {tab === 'forgot' && (
                <form onSubmit={handleForgot} className="space-y-4">
                  <Field id="fg-email" icon={Mail} type="email" value={forgotEmail}
                    onChange={setForgotEmail} placeholder="Registered email address" />
                  <SubmitBtn loading={loading} label="Send Reset Code" />
                  <div className="flex items-center justify-between">
                    <button type="button" onClick={() => go('login')} className="text-xs text-zinc-500 hover:text-zinc-700 cursor-pointer">← Back</button>
                    <button type="button" onClick={() => go('reset')} className="text-xs text-[#073B4C] font-semibold hover:underline cursor-pointer">Have a code?</button>
                  </div>
                </form>
              )}

              {/* ── RESET ── */}
              {tab === 'reset' && (
                <form onSubmit={handleReset} className="space-y-4">
                  <Field id="rs-email" icon={Mail} type="email" value={resetForm.email}
                    onChange={(v) => setResetForm((f) => ({ ...f, email: v }))} placeholder="Your email" />
                  <Field id="rs-code" icon={Lock} type="text" value={resetForm.resetCode}
                    onChange={(v) => setResetForm((f) => ({ ...f, resetCode: v }))} placeholder="Reset code from email" />
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none" />
                    <input type={showPw ? 'text' : 'password'} required minLength={8}
                      value={resetForm.newPassword}
                      onChange={(e) => setResetForm((f) => ({ ...f, newPassword: e.target.value }))}
                      placeholder="New password (min 8 chars)"
                      className="w-full pl-11 pr-11 py-3.5 text-sm bg-zinc-50 border border-zinc-200 rounded-2xl focus:outline-none focus:border-[#073B4C] focus:bg-white focus:ring-2 focus:ring-[#073B4C]/10 transition-all placeholder:text-zinc-400" />
                    <button type="button" onClick={() => setShowPw((s) => !s)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer">
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <SubmitBtn loading={loading} label="Update Password" />
                  <button type="button" onClick={() => go('login')} className="w-full text-xs text-zinc-500 hover:text-zinc-700 cursor-pointer">← Back to Sign In</button>
                </form>
              )}

            </div>

            {/* Bottom safe area */}
            <div className="h-safe-b bg-white shrink-0" />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
