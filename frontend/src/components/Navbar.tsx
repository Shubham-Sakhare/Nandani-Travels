import { useState, useEffect } from 'react';
import { Menu, X, Phone, Mail, ChevronDown, User, CalendarCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../context/AuthContext.tsx';
import nandiniLogo from '../assets/images/nandini_travels.png';

/* ── Shared logo ── */
export function NTLogo({ size = 44 }: { size?: number }) {
  return (
    <img
      src={nandiniLogo}
      alt="Nandini Travel"
      width={size}
      height={size}
      style={{ objectFit: 'contain', display: 'block', filter: 'drop-shadow(0 2px 8px rgba(0,0,0,0.3))' }}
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
  brandName, contactPhone, contactEmail,
  onNavigateHome, onOpenCustomerAuth, onOpenCustomerDashboard, onScrollToBooking,
}: NavbarProps) {
  const { customer } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeHash, setActiveHash] = useState('');

  useEffect(() => {
    // Scroll state
    const onScroll = () => setScrolled(window.scrollY > 60);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // Desktop breakpoint
    const mq = window.matchMedia('(min-width: 1024px)');
    const onResize = (e: MediaQueryListEvent | MediaQueryList) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onResize);

    // Active hash tracking
    const onHash = () => setActiveHash(window.location.hash);
    window.addEventListener('hashchange', onHash);
    setActiveHash(window.location.hash);

    return () => {
      window.removeEventListener('scroll', onScroll);
      mq.removeEventListener('change', onResize);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  // Close mobile menu on resize to desktop
  useEffect(() => { if (isDesktop) setMobileOpen(false); }, [isDesktop]);

  const navLinks = [
    { label: 'Our Fleet', href: '#vehicles' },
    { label: 'How it works', href: '#how-it-works' },
    { label: 'Services', href: '#services' },
    { label: 'Contact', href: '#contact' },
  ];

  // Desktop pill bg: transparent when not scrolled, white glass when scrolled
  const desktopScrolled = isDesktop && scrolled;

  // Mobile: subtle glass only when menu is open (so panel matches)
  const mobilePillBg = mobileOpen ? 'rgba(255,255,255,0.12)' : 'transparent';

  return (
    <header className="fixed top-0 inset-x-0 z-40">
      <div className="max-w-[1200px] mx-auto px-4 pt-3">
        <div
          className="flex items-center h-[60px] rounded-full overflow-hidden transition-all duration-300"
          style={{
            background: desktopScrolled ? 'rgba(255,255,255,0.98)' : 'transparent',
            backdropFilter: desktopScrolled ? 'blur(24px) saturate(2)' : 'none',
            WebkitBackdropFilter: desktopScrolled ? 'blur(24px) saturate(2)' : 'none',
            border: desktopScrolled ? '1px solid rgba(0,0,0,0.06)' : 'none',
            boxShadow: desktopScrolled
              ? '0 4px 6px -1px rgba(0,0,0,0.07), 0 10px 30px -5px rgba(0,0,0,0.12), 0 0 0 1px rgba(245,158,11,0.08)'
              : 'none',
          }}
        >
          {/* ── Logo ── */}
          <a
            href="#home"
            onClick={(e) => { e.preventDefault(); onNavigateHome(); window.scrollTo({ top: 0, behavior: 'smooth' }); setMobileOpen(false); }}
            className="flex items-center gap-2.5 pl-3 pr-4 h-full shrink-0 group"
            aria-label="Nandini Travel — home"
          >
            <div className="transition-transform duration-200 group-hover:scale-105">
              <NTLogo size={44} />
            </div>
            <div className="hidden sm:flex flex-col leading-none">
              <span className={`font-black text-sm tracking-tight transition-colors ${desktopScrolled ? 'text-[#0D2347]' : 'text-white drop-shadow-sm'}`}>
                {brandName}
              </span>
              <span className={`text-[9px] font-semibold mt-0.5 uppercase tracking-widest transition-colors ${desktopScrolled ? 'text-[#F59E0B]' : 'text-white/55'}`}>
                Premium Chauffeur
              </span>
            </div>
          </a>

          {/* ── Desktop nav links ── */}
          <nav className="hidden lg:flex items-center gap-0.5 px-3 flex-1" aria-label="Primary">
            {navLinks.map((link) => {
              const isActive = activeHash === link.href;
              return (
                <a key={link.href} href={link.href}
                  className={`relative flex items-center gap-0.5 px-3.5 py-1.5 text-[13px] font-semibold rounded-full transition-all whitespace-nowrap ${
                    desktopScrolled
                      ? isActive
                        ? 'text-[#D97706] bg-amber-50'
                        : 'text-slate-700 hover:text-[#0D2347] hover:bg-slate-100'
                      : isActive
                        ? 'text-[#FFC300] bg-white/15'
                        : 'text-white/80 hover:text-white hover:bg-white/12'
                  }`}>
                  {link.label}
                  {/* Active underline dot */}
                  {isActive && (
                    <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#F59E0B]" />
                  )}
                </a>
              );
            })}
          </nav>

          {/* ── Desktop right: amber zone ── */}
          <div className="hidden lg:flex items-center gap-2.5 px-4 h-full shrink-0 rounded-r-full"
            style={{ background: 'linear-gradient(105deg, #FFC300 0%, #F59E0B 55%, #EA8A00 100%)' }}>

            {/* Email — only on xl */}
            <a href={`mailto:${contactEmail}`}
              className="hidden xl:flex items-center gap-1.5 text-[11px] font-semibold text-[#1a1a2e]/80 hover:text-[#1a1a2e] transition-colors whitespace-nowrap">
              <Mail className="w-3.5 h-3.5" />
              {contactEmail}
            </a>
            <div className="hidden xl:block w-px h-4 bg-[#1a1a2e]/20" />

            {/* Phone */}
            <a href={`tel:${contactPhone.replace(/\s+/g, '')}`}
              className="flex items-center gap-1.5 text-[11px] font-bold text-[#1a1a2e] hover:opacity-80 transition-opacity whitespace-nowrap tabular-nums">
              <Phone className="w-3.5 h-3.5" />
              {contactPhone}
            </a>
            <div className="w-px h-4 bg-[#1a1a2e]/20" />

            {/* Sign In / My Portal */}
            <button type="button"
              onClick={customer ? onOpenCustomerDashboard : onOpenCustomerAuth}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black text-white cursor-pointer transition-all hover:scale-105 active:scale-95 whitespace-nowrap"
              style={{ background: '#0D2347', boxShadow: '0 2px 10px rgba(0,0,0,0.3)' }}>
              <User className="w-3.5 h-3.5" />
              {customer ? 'My Portal' : 'Sign In'}
            </button>

            {/* Book Now — only on scroll */}
            {scrolled && (
              <button type="button" onClick={onScrollToBooking}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11px] font-black text-[#EA8A00] cursor-pointer transition-all hover:scale-105 active:scale-95 whitespace-nowrap"
                style={{ background: '#0D2347', boxShadow: '0 2px 10px rgba(0,0,0,0.3)' }}>
                <CalendarCheck className="w-3.5 h-3.5" />
                Book Now
              </button>
            )}
          </div>

          {/* ── Mobile hamburger — ONLY mobile, never desktop ── */}
          <button type="button" onClick={() => setMobileOpen((p) => !p)}
            className="lg:hidden ml-auto mr-3 w-10 h-10 rounded-full cursor-pointer transition-all hover:scale-105 active:scale-95 btn-amber-pill flex items-center justify-center"
            style={{ color: '#111827', display: isDesktop ? 'none' : 'flex' }}
            aria-label="Toggle menu" aria-expanded={mobileOpen}>
            <AnimatePresence mode="wait" initial={false}>
              {mobileOpen
                ? <motion.span key="x" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.15 }}>
                    <X className="w-5 h-5" />
                  </motion.span>
                : <motion.span key="menu" initial={{ rotate: 90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: -90, opacity: 0 }} transition={{ duration: 0.15 }}>
                    <Menu className="w-5 h-5" />
                  </motion.span>
              }
            </AnimatePresence>
          </button>
        </div>
      </div>

      {/* ── Mobile slide-down panel — ONLY mobile ── */}
      <AnimatePresence>
        {mobileOpen && !isDesktop && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="lg:hidden mx-4 mt-2 rounded-2xl shadow-2xl overflow-hidden"
            style={{
              background: 'rgba(255,255,255,0.97)',
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
              border: '1px solid rgba(255,255,255,0.6)',
            }}
          >
            {/* Logo row */}
            <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-100">
              <NTLogo size={34} />
              <div>
                <p className="font-black text-[#0D2347] text-sm leading-tight">{brandName}</p>
                <p className="text-[9px] text-[#F59E0B] font-bold uppercase tracking-widest mt-0.5">Premium Chauffeur</p>
              </div>
            </div>

            {/* Nav links */}
            <nav className="px-3 py-2">
              {navLinks.map((link, i) => (
                <motion.a
                  key={link.href}
                  href={link.href}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center justify-between px-3 py-3 text-sm font-semibold rounded-xl transition-all ${
                    activeHash === link.href
                      ? 'text-[#D97706] bg-amber-50'
                      : 'text-slate-700 hover:text-[#0D2347] hover:bg-slate-50'
                  }`}>
                  {link.label}
                  {activeHash === link.href && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" />
                  )}
                </motion.a>
              ))}
            </nav>

            {/* Bottom actions */}
            <div className="px-5 py-4 border-t border-slate-100 space-y-2.5">
              <a href={`tel:${contactPhone.replace(/\s+/g, '')}`}
                className="flex items-center gap-2 text-xs font-semibold text-slate-600 tabular-nums py-1">
                <Phone className="w-4 h-4 text-[#F59E0B]" />
                {contactPhone}
              </a>
              <div className="grid grid-cols-2 gap-2">
                <button type="button"
                  onClick={() => { setMobileOpen(false); customer ? onOpenCustomerDashboard() : onOpenCustomerAuth(); }}
                  className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold text-white rounded-full cursor-pointer transition-all hover:opacity-90"
                  style={{ background: '#0D2347' }}>
                  <User className="w-3.5 h-3.5" />
                  {customer ? 'My Portal' : 'Sign In'}
                </button>
                <button type="button"
                  onClick={() => { setMobileOpen(false); onScrollToBooking(); }}
                  className="btn-amber-pill flex items-center justify-center gap-1.5 py-2.5 text-xs font-black rounded-full cursor-pointer"
                  style={{ color: '#111827' }}>
                  <CalendarCheck className="w-3.5 h-3.5" />
                  Book Now
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
