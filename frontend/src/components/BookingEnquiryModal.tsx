import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, MessageCircle, Phone, Search, UserPlus } from 'lucide-react';
import type { Booking, JourneyType, Vehicle, WebsiteSettings } from '../types/index.ts';
import { buildWhatsAppLink } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { QuickBookingForm } from './QuickBookingForm.tsx';
import { NTLogo } from './Navbar.tsx';

export interface BookingModalPrefill {
  vehicle?: string;
  journeyType?: JourneyType;
  pickupLocation?: string;
  destination?: string;
  pickupDate?: string;
}

interface BookingEnquiryModalProps {
  open: boolean;
  vehicles: Vehicle[];
  settings: WebsiteSettings;
  prefill?: BookingModalPrefill;
  onClose: () => void;
  onBookingCreated?: (booking: Booking) => void;
  onOpenDashboard?: () => void;
  onOpenTracker?: (bookingId: string) => void;
  onOpenCreateAccount?: (email: string) => void;
}

export function BookingEnquiryModal({
  open, vehicles, settings, prefill,
  onClose, onBookingCreated, onOpenDashboard, onOpenTracker, onOpenCreateAccount,
}: BookingEnquiryModalProps) {
  const { customer } = useAuth();
  const [submittedBooking, setSubmittedBooking] = useState<Booking | null>(null);
  const [closePromptOpen, setClosePromptOpen] = useState(false);

  function closeBookingModal() { setClosePromptOpen(false); setSubmittedBooking(null); onClose(); }
  function requestClose() {
    if (submittedBooking && !customer) { setClosePromptOpen(true); return; }
    closeBookingModal();
  }

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { if (closePromptOpen) closeBookingModal(); else requestClose(); }
    };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [open, onClose, submittedBooking, customer, closePromptOpen]);

  const directWaUrl = buildWhatsAppLink(
    settings.whatsappNumber,
    `Hello ${settings.brandName}, I would like to book a chauffeur-driven car.`
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
          style={{ background: 'rgba(5,10,25,0.82)', backdropFilter: 'blur(12px)' }}
          role="dialog" aria-modal="true" aria-labelledby="bm-heading"
          onMouseDown={(e) => { if (e.target === e.currentTarget) requestClose(); }}
        >
          <motion.div
            initial={{ opacity: 0, y: 32, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-6xl max-h-[95vh] flex flex-col overflow-hidden"
            style={{
              borderRadius: '24px',
              background: 'linear-gradient(160deg, #F8F9FF 0%, #FFFFFF 50%, #F5F7FF 100%)',
              boxShadow: '0 40px 100px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.15)',
            }}
          >
            {/* ═══ HEADER ═══ */}
            {/* ═══ PREMIUM HEADER ═══ */}
            <div className="relative shrink-0 overflow-hidden" style={{ borderRadius: '24px 24px 0 0' }}>

              {/* ── Layered background ── */}
              <div className="absolute inset-0" style={{ background: 'linear-gradient(120deg, #060D1C 0%, #0B1D3A 30%, #0E2550 55%, #091830 80%, #060D1C 100%)' }} />
              {/* Diagonal blue shimmer */}
              <div className="absolute inset-0 pointer-events-none" style={{ background: 'linear-gradient(108deg, transparent 15%, rgba(56,120,255,0.1) 45%, rgba(100,160,255,0.06) 60%, transparent 80%)' }} />
              {/* Amber shimmer top */}
              <div className="absolute top-0 left-0 right-0 h-[3px]" style={{ background: 'linear-gradient(90deg, transparent 0%, #EA8A00 15%, #FFC300 40%, #F5C842 50%, #FFC300 60%, #EA8A00 85%, transparent 100%)' }} />
              {/* Bottom hairline */}
              <div className="absolute bottom-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent 5%, rgba(245,158,11,0.3) 50%, transparent 95%)' }} />
              {/* Left warm radial behind logo */}
              <div className="absolute -left-10 top-1/2 -translate-y-1/2 w-48 h-48 rounded-full pointer-events-none" style={{ background: 'radial-gradient(ellipse, rgba(245,158,11,0.14) 0%, transparent 65%)' }} />
              {/* Right cool radial */}
              <div className="absolute right-0 top-0 h-full w-72 pointer-events-none" style={{ background: 'radial-gradient(ellipse at 90% 50%, rgba(59,130,246,0.11) 0%, transparent 60%)' }} />
              {/* Fine dot grid */}
              <div className="absolute inset-0 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.05) 1px, transparent 1px)', backgroundSize: '20px 20px' }} />

              {/* ── Content ── */}
              <div className="relative z-10 flex items-stretch h-[72px]">

                {/* LOGO ZONE */}
                <a href="#" onClick={(e) => e.preventDefault()}
                  className="flex items-center gap-3 px-5 shrink-0 transition-opacity hover:opacity-90"
                  style={{ borderRight: '1px solid rgba(255,255,255,0.07)', background: 'linear-gradient(105deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.01) 100%)' }}
                  aria-label="Nandini Travel">
                  {/* Logo with subtle glow plate */}
                  <div className="relative">
                    <div className="absolute inset-0 rounded-full blur-md" style={{ background: 'rgba(245,158,11,0.25)', transform: 'scale(0.85)' }} />
                    <NTLogo size={48} />
                  </div>
                  <div className="hidden sm:flex flex-col leading-none gap-1">
                    <span id="bm-heading" className="font-black text-white leading-none" style={{ fontSize: 'clamp(14px,1.8vw,18px)', letterSpacing: '-0.01em' }}>
                      {settings.brandName}
                    </span>
                    <span className="text-[9.5px] font-semibold tracking-wider uppercase" style={{ color: 'rgba(245,158,11,0.65)' }}>
                      Premium Chauffeur Service
                    </span>
                  </div>
                </a>

                {/* BLUE ACCENT STRIPE */}
                <div className="w-[3px] self-stretch my-3 rounded-full shrink-0" style={{ background: 'linear-gradient(to bottom, #93C5FD, #3B82F6, #1D4ED8)' }} />

                {/* CENTER — title */}
                <div className="flex-1 min-w-0 flex flex-col justify-center px-5 hidden md:flex">
                  <div className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: '#FFC300', boxShadow: '0 0 8px rgba(255,195,0,0.9)' }} />
                    <span className="text-[10px] font-black uppercase tracking-[0.2em]" style={{ color: 'rgba(255,195,0,0.9)' }}>
                      Chauffeur Dispatch
                    </span>
                    <span className="text-white/15 select-none">|</span>
                    <span className="text-[11px] font-semibold text-white/40 truncate">
                      Book Your Ride Enquiry
                    </span>
                  </div>
                </div>

                {/* RIGHT ACTIONS — amber zone matching navbar */}
                <div className="flex items-center gap-2.5 px-4 shrink-0 ml-auto"
                  style={{ background: 'linear-gradient(to left, rgba(255,195,0,0.07) 0%, transparent 100%)', borderLeft: '1px solid rgba(255,255,255,0.06)' }}>

                  {/* Phone pill */}
                  <a href={`tel:${settings.contactPhone.replace(/\s+/g, '')}`}
                    className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[11.5px] font-semibold whitespace-nowrap transition-all hover:bg-white/10 active:scale-95"
                    style={{ background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.75)', border: '1px solid rgba(255,255,255,0.1)' }}>
                    <Phone className="w-3.5 h-3.5 shrink-0" style={{ color: '#FFC300' }} />
                    {settings.contactPhone}
                  </a>

                  {/* WhatsApp — full amber pill */}
                  <a href={directWaUrl} target="_blank" rel="noopener noreferrer"
                    className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[11.5px] font-black whitespace-nowrap btn-amber-pill transition-all hover:scale-105 active:scale-95"
                    style={{ color: '#111827' }}>
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    WhatsApp Desk
                  </a>

                  {/* Close */}
                  <button type="button" onClick={requestClose} aria-label="Close"
                    className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-all hover:bg-white/12 hover:scale-105 active:scale-95"
                    style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.5)' }}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>


            {/* ══ BODY ══ */}
            <div className="flex-1 overflow-y-auto" style={{ background: '#EEF1FA' }}>
              <div className="p-4 sm:p-5 lg:p-6">
                <QuickBookingForm
                  vehicles={vehicles} settings={settings}
                  preselectedVehicle={prefill?.vehicle || ''}
                  initialJourneyType={prefill?.journeyType}
                  initialPickup={prefill?.pickupLocation}
                  initialDestination={prefill?.destination}
                  initialPickupDate={prefill?.pickupDate}
                  inModal
                  onBookingCreated={(b) => { setSubmittedBooking(b); onBookingCreated?.(b); }}
                  onBookingReset={() => setSubmittedBooking(null)}
                  onOpenDashboard={() => { closeBookingModal(); onOpenDashboard?.(); }}
                  onOpenTracker={(id) => { closeBookingModal(); onOpenTracker?.(id); }}
                />
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}

      {/* ══ CLOSE PROMPT ══ */}
      {open && closePromptOpen && submittedBooking && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog" aria-modal="true" aria-labelledby="followup-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl"
            style={{ border: '1px solid rgba(212,175,55,0.3)', boxShadow: '0 24px 60px rgba(0,0,0,0.3)' }}
          >
            <div className="mb-5 w-12 h-12 rounded-2xl flex items-center justify-center btn-amber-pill">
              <UserPlus className="h-5 w-5" style={{ color: '#111827' }} />
            </div>
            <h2 id="followup-title" className="text-xl font-black text-slate-900">Keep track of your booking</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-500">
              Enquiry <strong className="font-mono text-slate-800">{submittedBooking.bookingId}</strong> is saved. Sign in with the same email to track in My Dashboard, or use the reference ID as a guest.
            </p>
            <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
              <button type="button"
                onClick={() => { closeBookingModal(); onOpenCreateAccount?.(submittedBooking.customerEmail); }}
                className="inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-black cursor-pointer transition-all hover:-translate-y-0.5 btn-amber-pill"
                style={{ color: '#111827' }}>
                <UserPlus className="h-4 w-4" /> Create Account
              </button>
              <button type="button"
                onClick={() => { const id = submittedBooking.bookingId; closeBookingModal(); onOpenTracker?.(id); }}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold text-slate-700 cursor-pointer transition-colors hover:border-slate-400"
                style={{ borderColor: '#E2E8F0' }}>
                <Search className="h-4 w-4" /> Track as Guest
              </button>
            </div>
            <button type="button" onClick={closeBookingModal}
              className="mt-3 w-full rounded-xl px-4 py-2 text-xs font-medium text-slate-400 hover:text-slate-600 cursor-pointer transition-colors">
              Close for now
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
