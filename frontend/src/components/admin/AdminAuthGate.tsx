import React, { useState, useEffect } from 'react';
import { ShieldCheck, AlertCircle, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import type { CustomerUser } from '../../types/index.ts';

interface AdminAuthGateProps {
  brandName: string;
  onBackToSite: () => void;
}

export function AdminAuthGate({ brandName, onBackToSite }: AdminAuthGateProps) {
  const { setAdminSession } = useAuth();
  const [checking, setChecking] = useState(true);
  const [requiresClaim, setRequiresClaim] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [loginForm, setLoginForm] = useState({ identifier: '', password: '' });
  const [claimForm, setClaimForm] = useState({
    fullName: 'Nandini Travel Owner',
    username: 'admin',
    email: 'admin@nandinitravel.com',
    password: '',
  });

  useEffect(() => {
    apiRequest<{ envConfigured: boolean; requiresClaim: boolean }>('/api/admin/auth/status')
      .then((res) => setRequiresClaim(res.requiresClaim))
      .catch(() => setError('Unable to verify administrator configuration.'))
      .finally(() => setChecking(false));
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; admin: CustomerUser }>('/api/admin/auth/login', {
        method: 'POST',
        body: loginForm,
      });
      setAdminSession(res.token, res.admin);
    } catch (err: any) {
      setError(err?.message || 'Invalid administrator credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleClaim(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; admin: CustomerUser }>('/api/admin/auth/claim', {
        method: 'POST',
        body: claimForm,
      });
      setAdminSession(res.token, res.admin);
    } catch (err: any) {
      setError(err?.message || 'Unable to claim administrator account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#09090B] bg-[radial-gradient(ellipse_at_top,_rgba(198,161,91,0.10),_transparent_55%)] text-white flex flex-col justify-center items-center px-6 py-12">
      <div className="w-full max-w-md space-y-7">
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center justify-center gap-2.5 mb-1">
            <span
              aria-hidden="true"
              className="w-11 h-11 rounded-lg border border-[#C6A15B]/60 bg-[#121216] flex items-center justify-center font-serif-display text-lg font-semibold tracking-wider text-[#C6A15B] shadow-lg shadow-black/40"
            >
              NT
            </span>
          </div>
          <p className="font-serif-display text-3xl font-semibold tracking-[0.16em]">{brandName}</p>
          <p className="inline-flex items-center gap-1.5 text-xs font-medium tracking-wide text-neutral-400">
            <ShieldCheck className="w-3.5 h-3.5 text-[#C6A15B]" />
            <span>
              {requiresClaim
                ? 'Initial Dispatch Owner Account Setup'
                : 'Administrator & Fleet Dispatch Console'}
            </span>
          </p>
        </div>

        <div className="bg-[#111115] border border-[#24242D] rounded-xl p-7 sm:p-8 space-y-5 shadow-2xl shadow-black/50">
          {checking ? (
            <div className="space-y-3 py-6">
              <div className="h-3 bg-[#1E1E24] rounded w-2/3 mx-auto animate-pulse" />
              <div className="h-10 bg-[#1E1E24] rounded animate-pulse" />
              <div className="h-10 bg-[#1E1E24] rounded animate-pulse" />
            </div>
          ) : (
            <>
              {error && (
                <div className="flex items-start gap-2.5 p-3.5 bg-red-950/60 border border-red-800/80 rounded-md text-xs text-red-200" role="alert">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {requiresClaim ? (
                <form onSubmit={handleClaim} className="space-y-4">
                  <div className="text-xs text-neutral-300 leading-relaxed pb-3 border-b border-[#24242C]">
                    Create your owner login to unlock the dispatch dashboard, WhatsApp settings, and two-way Strapi sync. You can also configure <code className="text-[#C6A15B]">ADMIN_PASSWORD</code> in environment secrets anytime.
                  </div>
                  <div>
                    <label htmlFor="adm-claim-name" className="block text-xs font-medium text-neutral-300 mb-1.5">
                      Owner Full Name
                    </label>
                    <input
                      id="adm-claim-name"
                      type="text"
                      required
                      value={claimForm.fullName}
                      onChange={(e) => setClaimForm((f) => ({ ...f, fullName: e.target.value }))}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#09090B] border border-[#2E2E38] rounded-md text-white focus:outline-none focus:border-[#C6A15B] transition-colors"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="adm-claim-user" className="block text-xs font-medium text-neutral-300 mb-1.5">
                        Username
                      </label>
                      <input
                        id="adm-claim-user"
                        type="text"
                        required
                        value={claimForm.username}
                        onChange={(e) => setClaimForm((f) => ({ ...f, username: e.target.value }))}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#09090B] border border-[#2E2E38] rounded-md text-white focus:outline-none focus:border-[#C6A15B] transition-colors"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-claim-email" className="block text-xs font-medium text-neutral-300 mb-1.5">
                        Admin Email
                      </label>
                      <input
                        id="adm-claim-email"
                        type="email"
                        required
                        value={claimForm.email}
                        onChange={(e) => setClaimForm((f) => ({ ...f, email: e.target.value }))}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#09090B] border border-[#2E2E38] rounded-md text-white focus:outline-none focus:border-[#C6A15B] transition-colors"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="adm-claim-pass" className="block text-xs font-medium text-neutral-300 mb-1.5">
                      Admin Password (min 8 characters)
                    </label>
                    <div className="relative">
                      <input
                        id="adm-claim-pass"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={claimForm.password}
                        onChange={(e) => setClaimForm((f) => ({ ...f, password: e.target.value }))}
                        placeholder="Create a strong password"
                        className="w-full pl-3.5 pr-11 py-2.5 text-sm bg-[#09090B] border border-[#2E2E38] rounded-md text-white focus:outline-none focus:border-[#C6A15B] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-neutral-400 hover:text-white cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 text-sm font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                  >
                    {submitting ? 'Setting Up Admin Portal...' : 'Create Owner Account & Sign In'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label htmlFor="adm-login-id" className="block text-xs font-medium text-neutral-300 mb-1.5">
                      Admin Email or Username
                    </label>
                    <input
                      id="adm-login-id"
                      type="text"
                      required
                      value={loginForm.identifier}
                      onChange={(e) => setLoginForm((f) => ({ ...f, identifier: e.target.value }))}
                      placeholder="admin or admin@nandinitravel.com"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#09090B] border border-[#2E2E38] rounded-md text-white focus:outline-none focus:border-[#C6A15B] transition-colors"
                    />
                  </div>
                  <div>
                    <label htmlFor="adm-login-pass" className="block text-xs font-medium text-neutral-300 mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="adm-login-pass"
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={loginForm.password}
                        onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))}
                        className="w-full pl-3.5 pr-11 py-2.5 text-sm bg-[#09090B] border border-[#2E2E38] rounded-md text-white focus:outline-none focus:border-[#C6A15B] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-neutral-400 hover:text-white cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 text-sm font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                  >
                    {submitting ? 'Signing In...' : 'Sign In to Admin Console'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>

        <div className="text-center">
          <button
            type="button"
            onClick={onBackToSite}
            className="inline-flex items-center gap-2 text-xs text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to {brandName} Website</span>
          </button>
        </div>
      </div>
    </div>
  );
}
