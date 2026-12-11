import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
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

const inputClass =
  'w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:bg-white focus:border-[#8A6A2C] focus:ring-2 focus:ring-[#C6A15B]/25';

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
  const [regForm, setRegForm] = useState({
    fullName: '',
    username: '',
    email: '',
    phone: '',
    password: '',
  });
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetForm, setResetForm] = useState({ email: '', resetCode: '', newPassword: '' });

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    if (initialTab === 'register' && initialEmail) {
      setRegForm((form) => ({ ...form, email: initialEmail }));
    }
    setError(null);
    setInfo(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, initialTab, initialEmail]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: CustomerUser }>('/api/auth/login', {
        method: 'POST',
        body: loginForm,
      });
      setCustomerSession(res.token, res.user);
      onAuthSuccess();
    } catch (err: any) {
      setError(err?.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const phone = normalizeIndianMobileNumber(regForm.phone);
    if (!phone) {
      setError('Enter a valid 10-digit Indian mobile number (starting with 6, 7, 8, or 9).');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: CustomerUser }>('/api/auth/register', {
        method: 'POST',
        body: { ...regForm, phone },
      });
      setCustomerSession(res.token, res.user);
      onAuthSuccess();
    } catch (err: any) {
      setError(err?.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; smtpConfigured: boolean }>('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: forgotEmail },
      });
      setInfo(res.message);
      setResetForm((r) => ({ ...r, email: forgotEmail }));
    } catch (err: any) {
      setError(err?.message || 'Unable to process password reset.');
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: resetForm,
      });
      setInfo(res.message);
      setTab('login');
    } catch (err: any) {
      setError(err?.message || 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError(null);
    setInfo(null);
    if (!integrations.googleOAuthConfigured) {
      setInfo('Google Sign-In activates once GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are added in environment secrets. You can register or sign in immediately with email/username below.');
      return;
    }
    try {
      const res = await apiRequest<{ url: string }>('/api/auth/google/url');
      if (res.url) {
        window.location.href = res.url;
      }
    } catch (err: any) {
      setError(err?.message || 'Google Sign-In is not configured.');
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 bg-[#09090B]/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 4 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="bg-white border border-[#E6E2D8] rounded-xl max-w-md w-full overflow-hidden shadow-2xl shadow-black/45"
          >
            <div className="px-6 py-5 bg-[#09090B] text-white border-b border-[#242429] flex items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C6A15B]">
                  Customer Portal
                </p>
                <h2 id="auth-modal-title" className="font-serif-display text-2xl font-semibold mt-0.5">
                  {tab === 'login' && 'Welcome Back'}
                  {tab === 'register' && 'Create Your Account'}
                  {tab === 'forgot' && 'Reset Password'}
                  {tab === 'reset' && 'Enter Reset Code'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="p-2 text-neutral-400 hover:text-white hover:bg-white/10 rounded-md transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
              {(tab === 'login' || tab === 'register') && (
                <div className="grid grid-cols-2 p-1 bg-[#F2EFE9] border border-[#E6E2D8] rounded-lg">
                  <button
                    type="button"
                    onClick={() => { setTab('login'); setError(null); setInfo(null); }}
                    className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      tab === 'login' ? 'bg-[#111113] text-white shadow-xs' : 'text-neutral-700 hover:text-[#111113]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => { setTab('register'); setError(null); setInfo(null); }}
                    className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      tab === 'register' ? 'bg-[#111113] text-white shadow-xs' : 'text-neutral-700 hover:text-[#111113]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {info && (
                <div className="flex items-start gap-2 p-3 bg-[#FAF9F6] border border-[#C6A15B]/60 rounded-md text-xs text-[#111113]">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#8A6A2C]" />
                  <span>{info}</span>
                </div>
              )}

              {tab === 'login' && (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label htmlFor="auth-id" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                      Email or Username
                    </label>
                    <input
                      id="auth-id"
                      type="text"
                      required
                      value={loginForm.identifier}
                      onChange={(e) => setLoginForm((f) => ({ ...f, identifier: e.target.value }))}
                      placeholder="name@example.com or username"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="auth-pw" className="text-xs font-semibold text-neutral-700">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => { setTab('forgot'); setError(null); setInfo(null); }}
                        className="text-xs font-medium text-[#8A6A2C] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="auth-pw"
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={loginForm.password}
                        onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))}
                        className={`${inputClass} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-neutral-400 hover:text-[#111113] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                  >
                    {loading ? 'Signing In...' : 'Sign In to Portal'}
                  </button>

                  <div className="relative py-1.5">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-[#E6E2D8]" />
                    </div>
                    <div className="relative flex justify-center text-xs">
                      <span className="bg-white px-2.5 text-neutral-400">or</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    className="w-full py-2.5 px-4 text-sm font-medium text-[#111113] border border-[#DDD7CB] hover:border-[#111113] rounded-md transition-colors cursor-pointer"
                  >
                    Continue with Google
                  </button>
                </form>
              )}

              {tab === 'register' && (
                <form onSubmit={handleRegister} className="space-y-3.5">
                  <div>
                    <label htmlFor="reg-name" className="block text-xs font-semibold text-neutral-700 mb-1">Full Name *</label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={regForm.fullName}
                      onChange={(e) => setRegForm((f) => ({ ...f, fullName: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="reg-user" className="block text-xs font-semibold text-neutral-700 mb-1">Username *</label>
                      <input
                        id="reg-user"
                        type="text"
                        required
                        value={regForm.username}
                        onChange={(e) => setRegForm((f) => ({ ...f, username: e.target.value }))}
                        placeholder="aarav.sharma"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-phone" className="block text-xs font-semibold text-neutral-700 mb-1">Mobile Number *</label>
                      <input
                        id="reg-phone"
                        type="tel"
                        required
                        maxLength={18}
                        inputMode="tel"
                        autoComplete="tel"
                        value={regForm.phone}
                        onChange={(e) => setRegForm((f) => ({ ...f, phone: e.target.value }))}
                        placeholder="10-digit number or +91 prefix"
                        className={`${inputClass} tabular-nums`}
                      />
                      <p className="mt-1 text-[11px] text-neutral-500">Enter exactly 10 valid Indian mobile digits; +91 prefix is accepted.</p>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reg-email" className="block text-xs font-semibold text-neutral-700 mb-1">Email Address *</label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={regForm.email}
                      onChange={(e) => setRegForm((f) => ({ ...f, email: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-pw" className="block text-xs font-semibold text-neutral-700 mb-1">Password (min 8 characters) *</label>
                    <div className="relative">
                      <input
                        id="reg-pw"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={regForm.password}
                        onChange={(e) => setRegForm((f) => ({ ...f, password: e.target.value }))}
                        className={`${inputClass} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-neutral-400 hover:text-[#111113] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                  >
                    {loading ? 'Creating Account...' : 'Create Account'}
                  </button>
                </form>
              )}

              {tab === 'forgot' && (
                <form onSubmit={handleForgot} className="space-y-4">
                  <div>
                    <label htmlFor="fg-email" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                      Registered Email Address
                    </label>
                    <input
                      id="fg-email"
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#111113] hover:bg-neutral-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                  >
                    {loading ? 'Processing...' : 'Request Password Reset'}
                  </button>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <button type="button" onClick={() => setTab('login')} className="text-neutral-600 hover:text-[#111113] cursor-pointer">
                      &larr; Back to Sign In
                    </button>
                    <button type="button" onClick={() => setTab('reset')} className="text-[#8A6A2C] font-medium hover:underline cursor-pointer">
                      Have a reset code?
                    </button>
                  </div>
                </form>
              )}

              {tab === 'reset' && (
                <form onSubmit={handleReset} className="space-y-4">
                  <div>
                    <label htmlFor="rs-email" className="block text-xs font-semibold text-neutral-700 mb-1">Email</label>
                    <input
                      id="rs-email"
                      type="email"
                      required
                      value={resetForm.email}
                      onChange={(e) => setResetForm((f) => ({ ...f, email: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="rs-code" className="block text-xs font-semibold text-neutral-700 mb-1">Reset Code</label>
                    <input
                      id="rs-code"
                      type="text"
                      required
                      value={resetForm.resetCode}
                      onChange={(e) => setResetForm((f) => ({ ...f, resetCode: e.target.value }))}
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label htmlFor="rs-pw" className="block text-xs font-semibold text-neutral-700 mb-1">New Password</label>
                    <input
                      id="rs-pw"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={resetForm.newPassword}
                      onChange={(e) => setResetForm((f) => ({ ...f, newPassword: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#111113] hover:bg-neutral-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                  >
                    Update Password
                  </button>
                  <button type="button" onClick={() => setTab('login')} className="text-xs text-neutral-600 hover:text-[#111113] cursor-pointer">
                    &larr; Back to Sign In
                  </button>
                </form>
              )}

              <div className="pt-4 border-t border-[#EFECE5] text-center">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSwitchToAdmin();
                  }}
                  className="text-xs text-neutral-500 hover:text-[#8A6A2C] transition-colors cursor-pointer"
                >
                  Dispatch Owner / Administrator? Access Admin Console &rarr;
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
