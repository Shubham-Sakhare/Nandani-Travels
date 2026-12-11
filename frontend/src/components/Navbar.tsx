import { useState, useEffect } from 'react';
import { Menu, X, ShieldCheck, Phone, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface NavbarProps {
  brandName: string;
  contactPhone: string;
  contactEmail: string;
  onNavigateHome: () => void;
  onOpenCustomerAuth: () => void;
  onOpenCustomerDashboard: () => void;
  onOpenAdminPortal: () => void;
  onScrollToBooking: () => void;
}

export function Navbar({
  brandName,
  contactPhone,
  contactEmail,
  onNavigateHome,
  onOpenCustomerAuth,
  onOpenCustomerDashboard,
  onOpenAdminPortal,
  onScrollToBooking,
}: NavbarProps) {
  const { customer } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navLinks = [
    { label: 'Our Fleet', href: '#vehicles' },
    { label: 'How it works', href: '#how-it-works' },
    { label: 'Services', href: '#services' },
    { label: 'Contact', href: '#contact' },
  ];

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transition-all duration-200 ${
        scrolled
          ? 'bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-[0_8px_30px_rgba(15,23,42,0.06)]'
          : 'bg-transparent'
      }`}
    >
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-4">
        {/* Zone 1: Clean Modern Brand Lockup */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            onNavigateHome();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex flex-col leading-none shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] rounded-sm"
        >
          <span
            className={`text-lg sm:text-xl font-extrabold tracking-tight transition-colors ${
              scrolled ? 'text-[#0F172A]' : 'text-white'
            }`}
          >
            {brandName}
          </span>
          <span
            className={`text-[10px] font-medium tracking-wide mt-0.5 transition-colors ${
              scrolled ? 'text-slate-500' : 'text-white/80'
            }`}
          >
            Premium Chauffeur &amp; Car Rental
          </span>
        </a>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="hidden lg:flex items-center gap-7" aria-label="Primary navigation">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className={`text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                scrolled
                  ? 'text-slate-700 hover:text-[#D97706]'
                  : link.href === '#contact'
                    ? 'text-slate-900 hover:text-slate-700'
                    : 'text-white/95 hover:text-[#FFE599]'
              }`}
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Direct Contact & Portal Actions (dark ink over golden-amber hero right side, dark ink on scrolled white header) */}
        <div className="hidden lg:flex items-center gap-4 shrink-0">
          <a
            href={`mailto:${contactEmail}`}
            className="hidden xl:inline-flex items-center gap-1.5 text-xs font-semibold text-[#111827] hover:text-[#0F172A]/75 transition-colors whitespace-nowrap shrink-0"
          >
            <Mail className="w-3.5 h-3.5 text-[#111827]" />
            <span>{contactEmail}</span>
          </a>
          <a
            href={`tel:${contactPhone.replace(/\s+/g, '')}`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#111827] hover:text-[#0F172A]/75 transition-colors whitespace-nowrap shrink-0 tabular-nums"
          >
            <Phone className="w-3.5 h-3.5 text-[#111827]" />
            <span>{contactPhone}</span>
          </a>

          <span aria-hidden="true" className="h-4 w-px bg-[#111827]/20" />

          {customer ? (
            <button
              type="button"
              onClick={onOpenCustomerDashboard}
              className="text-xs font-bold text-[#111827] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              My Portal
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenCustomerAuth}
              className="text-xs font-bold text-[#111827] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAdminPortal}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#111827] hover:opacity-75 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Admin</span>
          </button>

          {scrolled && (
            <button
              type="button"
              onClick={onScrollToBooking}
              className="btn-amber-pill px-5 py-2 text-xs font-bold rounded-full whitespace-nowrap shrink-0 cursor-pointer"
            >
              Book Now
            </button>
          )}
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className={`lg:hidden p-2 rounded-lg transition-colors cursor-pointer ${
            scrolled
              ? 'text-[#0F172A] hover:bg-slate-100'
              : 'text-white bg-black/20 backdrop-blur-xs hover:bg-black/30'
          }`}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Slide-Down Panel */}
      {mobileOpen && (
        <div className="lg:hidden bg-white border-t border-slate-100 shadow-xl px-6 py-5 space-y-4">
          <nav className="flex flex-col space-y-2.5">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="text-sm font-semibold text-slate-800 hover:text-[#D97706] py-1.5"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="pt-3 border-t border-slate-100 flex flex-col gap-2.5">
            <a
              href={`tel:${contactPhone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 tabular-nums py-1"
            >
              <Phone className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>{contactPhone}</span>
            </a>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  if (customer) onOpenCustomerDashboard();
                  else onOpenCustomerAuth();
                }}
                className="py-2.5 px-4 text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors cursor-pointer"
              >
                {customer ? 'My Portal' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenAdminPortal();
                }}
                className="py-2.5 px-4 text-xs font-bold text-slate-800 border border-slate-200 hover:border-[#F59E0B] rounded-full transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>Admin Panel</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onScrollToBooking();
              }}
              className="btn-amber-pill w-full py-3 px-4 text-xs font-bold rounded-full cursor-pointer"
            >
              Book a Car Now
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
