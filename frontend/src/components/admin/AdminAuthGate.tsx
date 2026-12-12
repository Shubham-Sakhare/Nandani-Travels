import React, { useState, useEffect } from 'react';
import { ShieldCheck, AlertCircle, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import type { CustomerUser } from '../../types/index.ts';
import { NTLogo } from '../Navbar.tsx';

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

  /* shared input class */
  const inp =
    'w-full px-3.5 py-3 text-sm bg-white/[0.06] border border-white/[0.12] rounded-xl ' +
    'text-white placeholder:text-white/30 ' +
    'focus:outline-none focus:border-[#F59E0B]/60 focus:ring-2 focus:ring-[#F59E0B]/20 ' +
    'transition-all';

  return (
    <div
      className="min-h-screen flex flex-col justify-center items-center px-5 py-12"
      style={{
        background: 'linear-gradient(145deg, #060D1C 0%, #0C1E40 40%, #0F2550 70%, #060D1C 100%)',
      }}
    >
      {/* Ambient glows */}
      <div className="fixed top-0 left-1/4 w-96 h-64 rounded-full pointer-events-none opacity-20"
        style={{ background: 'radial-gradient(ellipse, rgba(245,158,11,0.4) 0%, transparent 70%)', filter: 'blur(60px)' }} />
      <div className="fixed bottom-0 right-1/4 w-72 h-56 rounded-full pointer-events-none opacity-15"
        style={{ background: 'radial-gradient(ellipse, rgba(59,130,246,0.4) 0%, transparent 70%)', filter: 'blur(60px)' }} />
      {/* Dot grid */}
      <div className="fixed inset-0 pointer-events-none opacity-[0.04]"
        style={{ backgroundImage: 'radial-gradient(circle, rgba(255,255,255,1) 1px, transparent 1px)', backgroundSize: '28px 28px' }} />

      <div className="relative w-full max-w-sm space-y-6">

        {/* ── Brand header ── */}
        <div className="text-center space-y-3">
          {/* Amber shimmer line */}
          <div className="mx-auto w-16 h-[2px] rounded-full mb-4"
            style={{ background: 'linear-gradient(90deg, transparent, #F59E0B, #FFC300, #F59E0B, transparent)' }} />

          <div className="flex justify-center">
            <div className="relative">
              <div className="absolute inset-0 rounded-full blur-xl opacity-50"
                style={{ background: 'rgba(245,158,11,0.3)', transform: 'scale(0.8)' }} />
              <NTLogo size={64} />
            </div>
          </div>

          <div className="pt-1">
            <h1 className="text-2xl font-black text-white tracking-tight">{brandName}</h1>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] mt-1"
              style={{ color: 'rgba(245,158,11,0.75)' }}>
              {requiresClaim ? 'Owner Account Setup' : 'Dispatch Console'}
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full"
            style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <ShieldCheck className="w-3.5 h-3.5" style={{ color: '#F59E0B' }} />
            <span className="text-[11px] font-semibold text-white/60">
              {requiresClaim ? 'Initial Setup' : 'Administrator Access'}
            </span>
          </div>
        </div>

        {/* ── Card ── */}
        <div className="rounded-3xl overflow-hidden"
          style={{
            background: 'rgba(255,255,255,0.05)',
            backdropFilter: 'blur(20px)',
            border: '1px solid rgba(255,255,255,0.1)',
            boxShadow: '0 32px 80px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.08)',
          }}>

          {/* Card amber top line */}
          <div className="h-[2px]"
            style={{ background: 'linear-gradient(90deg, transparent, #F59E0B 30%, #FFC300 50%, #F59E0B 70%, transparent)' }} />

          <div className="px-6 py-7 space-y-5">
            {checking ? (
              <div className="space-y-3 py-4">
                <div className="h-3 bg-white/[0.08] rounded-full w-2/3 mx-auto animate-pulse" />
                <div className="h-11 bg-white/[0.06] rounded-xl animate-pulse" />
                <div className="h-11 bg-white/[0.06] rounded-xl animate-pulse" />
                <div className="h-11 bg-white/[0.1] rounded-xl animate-pulse" />
              </div>
            ) : (
              <>
                {error && (
                  <div className="flex items-start gap-2.5 p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-300" role="alert">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                    <span>{error}</span>
                  </div>
                )}

                {requiresClaim ? (
                  /* ── CLAIM FORM ── */
                  <form onSubmit={handleClaim} className="space-y-4">
                    <div className="text-xs text-white/40 leading-relaxed pb-3 border-b border-white/[0.08]">
                      Create your owner login to unlock the dispatch dashboard.{' '}
                      <code className="text-[#F59E0B]/70 font-mono">ADMIN_PASSWORD</code> can be set in env anytime.
                    </div>

                    <div>
                      <label htmlFor="adm-claim-name" className="block text-[11px] font-bold text-white/50 uppercase tracking-wider mb-1.5">Owner Name</label>
                      <input id="adm-claim-name" type="text" required autoComplete="name"
                        value={claimForm.fullName}
                        onChange={(e) => setClaimForm((f) => ({ ...f, fullName: e.target.value }))}
                        className={inp} />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="adm-claim-user" className="block text-[11px] font-bold text-white/50 uppercase tracking-wider mb-1.5">Username</label>
                        <input id="adm-claim-user" type="text" required
                          value={claimForm.username}
                          onChange={(e) => setClaimForm((f) => ({ ...f, username: e.target.value }))}
                          className={inp} />
                      </div>
                      <div>
                        <label htmlFor="adm-claim-email" className="block text-[11px] font-bold text-white/50 uppercase tracking-wider mb-1.5">Email</label>
                        <input id="adm-claim-email" type="email" required
                          value={claimForm.email}
                          onChange={(e) => setClaimForm((f) => ({ ...f, email: e.target.value }))}
                          className={inp} />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="adm-claim-pass" className="block text-[11px] font-bold text-white/50 uppercase tracking-wider mb-1.5">Password (min 8 chars)</label>
                      <div className="relative">
                        <input id="adm-claim-pass" type={showPassword ? 'text' : 'password'} required minLength={8}
                          value={claimForm.password}
                          onChange={(e) => setClaimForm((f) => ({ ...f, password: e.target.value }))}
                          placeholder="Create a strong password"
                          className={inp + ' pr-11'} />
                        <button type="button" onClick={() => setShowPassword((s) => !s)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-white/40 hover:text-white cursor-pointer transition-colors">
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button type="submit" disabled={submitting}
                      className="w-full py-3 px-4 text-sm font-black rounded-2xl cursor-pointer transition-all hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 btn-amber-pill"
                      style={{ color: '#111827' }}>
                      {submitting ? 'Setting Up...' : 'Create Account & Sign In'}
                    </button>
                  </form>
                ) : (
                  /* ── LOGIN FORM ── */
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                      <label htmlFor="adm-login-id" className="block text-[11px] font-bold text-white/50 uppercase tracking-wider mb-1.5">Email or Username</label>
                      <input id="adm-login-id" type="text" required autoComplete="username"
                        value={loginForm.identifier}
                        onChange={(e) => setLoginForm((f) => ({ ...f, identifier: e.target.value }))}
                        placeholder="admin or nandinimh2463@gmail.com"
                        className={inp} />
                    </div>

                    <div>
                      <label htmlFor="adm-login-pass" className="block text-[11px] font-bold text-white/50 uppercase tracking-wider mb-1.5">Password</label>
                      <div className="relative">
                        <input id="adm-login-pass" type={showPassword ? 'text' : 'password'} required autoComplete="current-password"
                          value={loginForm.password}
                          onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))}
                          placeholder="Enter your password"
                          className={inp + ' pr-11'} />
                        <button type="button" onClick={() => setShowPassword((s) => !s)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-white/40 hover:text-white cursor-pointer transition-colors">
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button type="submit" disabled={submitting}
                      className="w-full py-3.5 px-4 text-sm font-black rounded-2xl cursor-pointer transition-all hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 btn-amber-pill"
                      style={{ color: '#111827' }}>
                      {submitting ? 'Signing In...' : 'Sign In to Dispatch Console'}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>

        {/* ── Back link ── */}
        <div className="text-center">
          <button type="button" onClick={onBackToSite}
            className="inline-flex items-center gap-2 text-xs text-white/35 hover:text-white/70 transition-colors cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to {brandName} Website
          </button>
        </div>
      </div>
    </div>
  );
}
