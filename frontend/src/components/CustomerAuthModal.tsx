import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, AlertCircle, CheckCircle2, Eye, EyeOff, Mail, Lock, User, Phone, ArrowRight, Car } from 'lucide-react';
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

type AuthTab = 'login' | 'register' | 'forgot' | 'reset';

export function CustomerAuthModal({
  open,
  initialTab = 'login',
  initialEmail = '',
  integrations,
  onClose,
  onAuthSuccess,
  onSwitchToAdmin,
}: CustomerAuthModalProps) {
  const { setCustomerSession } = useAuth();
  const [tab, setTab] = useState<AuthTab>('login');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const [loginForm, setLoginForm] = useState({ identifier: '', password: '' });
  const [regForm, setRegForm] = useState({ fullName: '', username: '', email: '', phone: '', password: '' });
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetForm, setResetForm] = useState({ email: '', resetCode: '', newPassword: '' });

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setShowPassword(false);
    if (initialTab === 'register' && initialEmail) {
      setRegForm((f) => ({ ...f, email: initialEmail }));
    }
    setError(null);
    setInfo(null);
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, initialTab, initialEmail]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setInfo(null); setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: CustomerUser }>('/api/auth/login', { method: 'POST', body: loginForm });
      setCustomerSession(res.token, res.user);
      onAuthSuccess();
    } catch (err: any) { setError(err?.message || 'Sign in failed.'); }
    finally { setLoading(false); }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setInfo(null);
    const phone = normalizeIndianMobileNumber(regForm.phone);
    if (!phone) { setError('Enter a valid 10-digit Indian mobile number.'); return; }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: CustomerUser }>('/api/auth/register', { method: 'POST', body: { ...regForm, phone } });
      setCustomerSession(res.token, res.user);
      onAuthSuccess();
    } catch (err: any) { setError(err?.message || 'Registration failed.'); }
    finally { setLoading(false); }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setInfo(null); setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', { method: 'POST', body: { email: forgotEmail } });
      setInfo(res.message);
      setResetForm((r) => ({ ...r, email: forgotEmail }));
    } catch (err: any) { setError(err?.message || 'Unable to process password reset.'); }
    finally { setLoading(false); }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setInfo(null); setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', { method: 'POST', body: resetForm });
      setInfo(res.message);
      setTab('login');
    } catch (err: any) { setError(err?.message || 'Unable to reset password.'); }
    finally { setLoading(false); }
  }

  async function handleGoogleLogin() {
    setError(null); setInfo(null);
    if (!integrations.googleOAuthConfigured) {
      setInfo('Google Sign-In is not configured yet. Please use email/password login.');
      return;
    }
    try {
      const res = await apiRequest<{ url: string }>('/api/auth/google/url');
      if (res.url) window.location.href = res.url;
    } catch (err: any) { setError(err?.message || 'Google Sign-In unavailable.'); }
  }

  const switchTab = (t: AuthTab) => { setTab(t); setError(null); setInfo(null); setShowPassword(false); };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-[420px] overflow-hidden rounded-2xl shadow-2xl shadow-black/50"
          >
            {/* Top Brand Strip */}
            <div className="relative bg-gradient-to-br from-[#073B4C] via-[#0C5368] to-[#0A4D5E] px-6 pt-8 pb-6">
              {/* Close Button */}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="absolute top-4 right-4 p-1.5 text-white/50 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Brand Icon */}
              <div className="w-10 h-10 bg-[#FFB703] rounded-xl flex items-center justify-center mb-4 shadow-lg">
                <Car className="w-5 h-5 text-[#073B4C]" />
              </div>

              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#FFE082] mb-1">
                Nandini Travel
              </p>
              <h2 id="auth-modal-title" className="text-xl font-bold text-white">
                {tab === 'login' && 'Welcome Back'}
                {tab === 'register' && 'Create Account'}
                {tab === 'forgot' && 'Reset Password'}
                {tab === 'reset' && 'Enter Reset Code'}
              </h2>
              <p className="text-xs text-white/60 mt-1">
                {tab === 'login' && 'Sign in to track and manage your bookings'}
                {tab === 'register' && 'Join to manage all your bookings in one place'}
                {tab === 'forgot' && 'We\'ll send a reset code to your email'}
                {tab === 'reset' && 'Enter the code sent to your email'}
              </p>
            </div>

            {/* Form Area */}
            <div className="bg-white px-6 py-6 max-h-[70vh] overflow-y-auto">

              {/* Tab Toggle — only for login/register */}
              {(tab === 'login' || tab === 'register') && (
                <div className="flex bg-[#F4F4F5] rounded-xl p-1 mb-5">
                  <button
                    type="button"
                    onClick={() => switchTab('login')}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                      tab === 'login'
                        ? 'bg-white text-[#073B4C] shadow-sm'
                        : 'text-zinc-500 hover:text-zinc-700'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTab('register')}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                      tab === 'register'
                        ? 'bg-white text-[#073B4C] shadow-sm'
                        : 'text-zinc-500 hover:text-zinc-700'
                    }`}
                  >
                    New Account
                  </button>
                </div>
              )}

              {/* Error / Info */}
              {error && (
                <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-100 rounded-xl mb-4 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                  <span>{error}</span>
                </div>
              )}
              {info && (
                <div className="flex items-start gap-2 p-3 bg-emerald-50 border border-emerald-100 rounded-xl mb-4 text-xs text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                  <span>{info}</span>
                </div>
              )}

              {/* LOGIN */}
              {tab === 'login' && (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-1">
                    <label htmlFor="auth-id" className="text-xs font-semibold text-zinc-600">
                      Email or Username
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                      <input
                        id="auth-id"
                        type="text"
                        required
                        value={loginForm.identifier}
                        onChange={(e) => setLoginForm((f) => ({ ...f, identifier: e.target.value }))}
                        placeholder="name@example.com"
                        className="w-full pl-9 pr-4 py-2.5 text-sm bg-[#FAFAFA] border border-zinc-200 rounded-xl focus:outline-none focus:border-[#0C5368] focus:ring-2 focus:ring-[#0C5368]/10 transition-all"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label htmlFor="auth-pw" className="text-xs font-semibold text-zinc-600">Password</label>
                      <button type="button" onClick={() => switchTab('forgot')} className="text-xs text-[#0C5368] hover:underline cursor-pointer font-medium">
                        Forgot?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                      <input
                        id="auth-pw"
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={loginForm.password}
                        onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))}
                        className="w-full pl-9 pr-10 py-2.5 text-sm bg-[#FAFAFA] border border-zinc-200 rounded-xl focus:outline-none focus:border-[#0C5368] focus:ring-2 focus:ring-[#0C5368]/10 transition-all"
                      />
                      <button type="button" onClick={() => setShowPassword((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer">
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 px-4 bg-[#073B4C] hover:bg-[#0C5368] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>Sign In <ArrowRight className="w-4 h-4" /></>
                    )}
                  </button>

                  {integrations.googleOAuthConfigured && (
                    <>
                      <div className="relative">
                        <div className="absolute inset-0 flex items-center">
                          <div className="w-full border-t border-zinc-100" />
                        </div>
                        <div className="relative flex justify-center">
                          <span className="bg-white px-3 text-xs text-zinc-400">or continue with</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleGoogleLogin}
                        className="w-full py-2.5 px-4 text-sm font-medium text-zinc-700 border border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
                      >
                        <svg className="w-4 h-4" viewBox="0 0 24 24">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                        </svg>
                        Continue with Google
                      </button>
                    </>
                  )}
                </form>
              )}

              {/* REGISTER */}
              {tab === 'register' && (
                <form onSubmit={handleRegister} className="space-y-3.5">
                  <div className="space-y-1">
                    <label htmlFor="reg-name" className="text-xs font-semibold text-zinc-600">Full Name</label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                      <input
                        id="reg-name" type="text" required
                        value={regForm.fullName}
                        onChange={(e) => setRegForm((f) => ({ ...f, fullName: e.target.value }))}
                        placeholder="Priya Sharma"
                        className="w-full pl-9 pr-4 py-2.5 text-sm bg-[#FAFAFA] border border-zinc-200 rounded-xl focus:outline-none focus:border-[#0C5368] focus:ring-2 focus:ring-[#0C5368]/10 transition-all"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="reg-user" className="text-xs font-semibold text-zinc-600">Username</label>
                      <input
                        id="reg-user" type="text" required
                        value={regForm.username}
                        onChange={(e) => setRegForm((f) => ({ ...f, username: e.target.value }))}
                        placeholder="priya.sharma"
                        className="w-full px-3 py-2.5 text-sm bg-[#FAFAFA] border border-zinc-200 rounded-xl focus:outline-none focus:border-[#0C5368] focus:ring-2 focus:ring-[#0C5368]/10 transition-all"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="reg-phone" className="text-xs font-semibold text-zinc-600">Mobile</label>
                      <div className="relative">
                        <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                        <input
                          id="reg-phone" type="tel" required maxLength={18} inputMode="tel"
                          value={regForm.phone}
                          onChange={(e) => setRegForm((f) => ({ ...f, phone: e.target.value }))}
                          placeholder="9876543210"
                          className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#FAFAFA] border border-zinc-200 rounded-xl focus:outline-none focus:border-[#0C5368] focus:ring-2 focus:ring-[#0C5368]/10 transition-all tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="reg-email" className="text-xs font-semibold text-zinc-600">Email Address</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                      <input
                        id="reg-email" type="email" required
                        value={regForm.email}
                        onChange={(e) => setRegForm((f) => ({ ...f, email: e.target.value }))}
                        placeholder="priya@example.com"
                        className="w-full pl-9 pr-4 py-2.5 text-sm bg-[#FAFAFA] border border-zinc-200 rounded-xl focus:outline-none focus:border-[#0C5368] focus:ring-2 focus:ring-[#0C5368]/10 transition-all"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="reg-pw" className="text-xs font-semibold text-zinc-600">Password <span className="text-zinc-400 font-normal">(min 8 chars)</span></label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                      <input
                        id="reg-pw" type={showPassword ? 'text' : 'password'} required minLength={8}
                        value={regForm.password}
                        onChange={(e) => setRegForm((f) => ({ ...f, password: e.target.value }))}
                        className="w-full pl-9 pr-10 py-2.5 text-sm bg-[#FAFAFA] border border-zinc-200 rounded-xl focus:outline-none focus:border-[#0C5368] focus:ring-2 focus:ring-[#0C5368]/10 transition-all"
                      />
                      <button type="button" onClick={() => setShowPassword((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer">
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit" disabled={loading}
                    className="w-full py-3 px-4 bg-[#073B4C] hover:bg-[#0C5368] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>Create Account <ArrowRight className="w-4 h-4" /></>
                    )}
                  </button>
                </form>
              )}

              {/* FORGOT PASSWORD */}
              {tab === 'forgot' && (
                <form onSubmit={handleForgot} className="space-y-4">
                  <div className="space-y-1">
                    <label htmlFor="fg-email" className="text-xs font-semibold text-zinc-600">Registered Email</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                      <input
                        id="fg-email" type="email" required
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full pl-9 pr-4 py-2.5 text-sm bg-[#FAFAFA] border border-zinc-200 rounded-xl focus:outline-none focus:border-[#0C5368] focus:ring-2 focus:ring-[#0C5368]/10 transition-all"
                      />
                    </div>
                  </div>
                  <button type="submit" disabled={loading}
                    className="w-full py-3 px-4 bg-[#073B4C] hover:bg-[#0C5368] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2">
                    {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : 'Send Reset Code'}
                  </button>
                  <div className="flex items-center justify-between pt-1">
                    <button type="button" onClick={() => switchTab('login')} className="text-xs text-zinc-500 hover:text-zinc-700 cursor-pointer">← Back to Sign In</button>
                    <button type="button" onClick={() => switchTab('reset')} className="text-xs text-[#0C5368] font-medium hover:underline cursor-pointer">Have a code?</button>
                  </div>
                </form>
              )}

              {/* RESET PASSWORD */}
              {tab === 'reset' && (
                <form onSubmit={handleReset} className="space-y-4">
                  {[
                    { id: 'rs-email', label: 'Email', type: 'email', key: 'email', icon: Mail, placeholder: 'name@example.com' },
                    { id: 'rs-code', label: 'Reset Code', type: 'text', key: 'resetCode', icon: Lock, placeholder: '••••••••' },
                    { id: 'rs-pw', label: 'New Password', type: showPassword ? 'text' : 'password', key: 'newPassword', icon: Lock, placeholder: 'Min 8 characters' },
                  ].map(({ id, label, type, key, icon: Icon, placeholder }) => (
                    <div key={id} className="space-y-1">
                      <label htmlFor={id} className="text-xs font-semibold text-zinc-600">{label}</label>
                      <div className="relative">
                        <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                        <input
                          id={id} type={type} required
                          value={resetForm[key as keyof typeof resetForm]}
                          onChange={(e) => setResetForm((f) => ({ ...f, [key]: e.target.value }))}
                          placeholder={placeholder}
                          className="w-full pl-9 pr-4 py-2.5 text-sm bg-[#FAFAFA] border border-zinc-200 rounded-xl focus:outline-none focus:border-[#0C5368] focus:ring-2 focus:ring-[#0C5368]/10 transition-all"
                        />
                      </div>
                    </div>
                  ))}
                  <button type="submit" disabled={loading}
                    className="w-full py-3 px-4 bg-[#073B4C] hover:bg-[#0C5368] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2">
                    {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : 'Update Password'}
                  </button>
                  <button type="button" onClick={() => switchTab('login')} className="text-xs text-zinc-500 hover:text-zinc-700 cursor-pointer">← Back to Sign In</button>
                </form>
              )}

            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
