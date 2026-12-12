import { useState, useEffect } from 'react';
import { Menu, X, Phone, Mail, ChevronDown, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import nandiniLogo from '../assets/images/nandini_travels.png';

/* ── Shared logo component — used in Navbar + BookingModal ── */
export function NTLogo({ size = 44 }: { size?: number }) {
  return (
    <img
      src={nandiniLogo}
      alt="Nandini Travel"
      width={size}
      height={size}
      style={{ objectFit: 'contain', display: 'block', filter: 'drop-shadow(0 2px 8px rgba(0,0,0,0.35))' }}
    />
  );
}

interface NavbarProps {
  brandName: string;
  contactPhone: string;
  contactEmail: string;
  onNavigateHome: () => void;
  onOpenCustomerAuth: () => void;
  onOpenCustomerDashboard: () => void;
  onScrollToBooking: () => void;
}

export function Navbar({
  brandName,
  contactPhone,
  contactEmail,
  onNavigateHome,
  onOpenCustomerAuth,
  onOpenCustomerDashboard,
  onScrollToBooking,
}: NavbarProps) {
  const { customer } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    // Track scroll
    const onScroll = () => setScrolled(window.scrollY > 36);
    window.addEventListener('scroll', onScroll, { passive: true });

    // Track desktop breakpoint (lg = 1024px)
    const mq = window.matchMedia('(min-width: 1024px)');
    const onResize = (e: MediaQueryListEvent | MediaQueryList) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onResize);

    return () => {
      window.removeEventListener('scroll', onScroll);
      mq.removeEventListener('change', onResize);
    };
  }, []);

  const navLinks = [
    { label: 'Our Fleet', href: '#vehicles' },
    { label: 'How it works', href: '#how-it-works' },
    { label: 'Services', href: '#services' },
    { label: 'Contact', href: '#contact' },
  ];

  return (
    <header className="fixed top-0 inset-x-0 z-40">
      <div className="max-w-[1200px] mx-auto px-4 pt-3">
        <div
          className="flex items-center h-[60px] rounded-full overflow-hidden"
          style={{
            /* Always transparent on mobile.
               On desktop (lg+): white glass on scroll, transparent otherwise. */
            background: (isDesktop && scrolled) ? 'rgba(255,255,255,0.97)' : 'transparent',
            backdropFilter: (isDesktop && scrolled) ? 'blur(20px) saturate(1.8)' : 'none',
            WebkitBackdropFilter: (isDesktop && scrolled) ? 'blur(20px) saturate(1.8)' : 'none',
            border: (isDesktop && scrolled) ? '1px solid rgba(0,0,0,0.08)' : 'none',
            boxShadow: (isDesktop && scrolled) ? '0 8px 32px rgba(0,0,0,0.18)' : 'none',
          }}
        >
          {/* ── LEFT: Logo zone ── */}
          <a
            href="#home"
            onClick={(e) => { e.preventDefault(); onNavigateHome(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            className="flex items-center gap-2.5 pl-3 pr-4 h-full shrink-0"
            style={{
              background: (isDesktop && scrolled)
                ? 'linear-gradient(105deg, #E0EFFF 0%, #EBF4FF 60%, rgba(255,255,255,0) 100%)'
                : 'transparent',
              borderRight: (isDesktop && scrolled)
                ? '1px solid rgba(99,160,255,0.2)'
                : 'none',
            }}
            aria-label="Nandini Travel — go to homepage"
          >
            <NTLogo size={44} />
            <div className="hidden sm:flex flex-col leading-none">
              <span className={`font-black text-sm tracking-tight ${scrolled ? 'text-[#0D2347]' : 'text-white'}`}>{brandName}</span>
              <span className={`text-[9px] font-medium mt-0.5 ${scrolled ? 'text-slate-500' : 'text-white/60'}`}>Premium Chauffeur</span>
            </div>
          </a>

          {/* ── CENTER: Nav links ── */}
          <nav className="hidden lg:flex items-center gap-1 px-4 flex-1" aria-label="Primary">
            {navLinks.map((link) => (
              <a key={link.href} href={link.href}
                className={`flex items-center gap-0.5 px-3 py-1.5 text-[13px] font-semibold rounded-full transition-all whitespace-nowrap ${
                  scrolled
                    ? 'text-slate-700 hover:text-[#1D4ED8] hover:bg-blue-50'
                    : 'text-white/85 hover:text-white hover:bg-white/15'
                }`}>
                {link.label}
                {(link.label === 'Our Fleet' || link.label === 'Services') && (
                  <ChevronDown className="w-3 h-3 opacity-50" />
                )}
              </a>
            ))}
          </nav>

          {/* ── RIGHT: Amber gradient zone ── */}
          <div className="hidden lg:flex items-center gap-3 px-4 h-full shrink-0 rounded-r-full"
            style={{ background: 'linear-gradient(105deg, #FFC300, #F59E0B, #EA8A00)' }}>
            <a href={`mailto:${contactEmail}`}
              className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1a1a2e] hover:opacity-75 transition-opacity whitespace-nowrap">
              <Mail className="w-3.5 h-3.5" />
              {contactEmail}
            </a>
            <div className="w-px h-5 bg-[#1a1a2e]/20" />
            <a href={`tel:${contactPhone.replace(/\s+/g, '')}`}
              className="flex items-center gap-1.5 text-[11px] font-bold text-[#1a1a2e] hover:opacity-75 transition-opacity whitespace-nowrap tabular-nums">
              <Phone className="w-3.5 h-3.5" />
              {contactPhone}
            </a>
            <div className="w-px h-5 bg-[#1a1a2e]/20" />
            <button type="button"
              onClick={customer ? onOpenCustomerDashboard : onOpenCustomerAuth}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black text-white cursor-pointer transition-all hover:scale-105 active:scale-95"
              style={{ background: '#0D2347', boxShadow: '0 2px 8px rgba(0,0,0,0.25)' }}>
              <User className="w-3.5 h-3.5" />
              {customer ? 'My Portal' : 'Sign In'}
              {!customer && <ChevronDown className="w-3 h-3 opacity-70" />}
            </button>
          </div>

          {/* Mobile trigger — yellow gradient pill */}
          <button type="button" onClick={() => setMobileOpen((p) => !p)}
            className="lg:hidden ml-auto mr-3 p-2.5 rounded-full cursor-pointer transition-all hover:scale-105 active:scale-95 btn-amber-pill"
            style={{ color: '#111827', minWidth: 40, minHeight: 40, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            aria-label="Toggle menu" aria-expanded={mobileOpen}>
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile panel — clean white, no teal bg */}
      {mobileOpen && (
        <div className="lg:hidden mx-4 mt-2 rounded-2xl border border-white/60 shadow-2xl px-5 py-4 space-y-4"
          style={{
            background: 'rgba(255,255,255,0.97)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
          }}>
          {/* Logo row */}
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
            <NTLogo size={36} />
            <div>
              <p className="font-black text-[#0D2347] text-sm">{brandName}</p>
              <p className="text-[9px] text-slate-400 font-medium">Premium Chauffeur</p>
            </div>
          </div>
          <nav className="flex flex-col gap-1">
            {navLinks.map((link) => (
              <a key={link.href} href={link.href}
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2.5 text-sm font-semibold text-slate-700 hover:text-[#1D4ED8] hover:bg-blue-50 rounded-xl transition-all">
                {link.label}
              </a>
            ))}
          </nav>
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <a href={`tel:${contactPhone.replace(/\s+/g, '')}`}
              className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-700 tabular-nums">
              <Phone className="w-4 h-4 text-[#F59E0B]" />{contactPhone}
            </a>
            <button type="button"
              onClick={() => { setMobileOpen(false); customer ? onOpenCustomerDashboard() : onOpenCustomerAuth(); }}
              className="w-full py-2.5 px-4 text-sm font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-full cursor-pointer transition-colors">
              {customer ? 'My Portal' : 'Sign In'}
            </button>
            <button type="button"
              onClick={() => { setMobileOpen(false); onScrollToBooking(); }}
              className="btn-amber-pill w-full py-3 text-sm font-bold rounded-full cursor-pointer">
              Book a Car Now
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
