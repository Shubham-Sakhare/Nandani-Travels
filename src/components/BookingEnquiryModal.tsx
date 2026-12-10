import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, MessageCircle, Phone, Search, UserPlus } from 'lucide-react';
import type { Booking, JourneyType, Vehicle, WebsiteSettings } from '../types/index.ts';
import { buildWhatsAppLink } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { QuickBookingForm } from './QuickBookingForm.tsx';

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
  open,
  vehicles,
  settings,
  prefill,
  onClose,
  onBookingCreated,
  onOpenDashboard,
  onOpenTracker,
  onOpenCreateAccount,
}: BookingEnquiryModalProps) {
  const { customer } = useAuth();
  const [submittedBooking, setSubmittedBooking] = useState<Booking | null>(null);
  const [closePromptOpen, setClosePromptOpen] = useState(false);

  function closeBookingModal() {
    setClosePromptOpen(false);
    setSubmittedBooking(null);
    onClose();
  }

  function requestClose() {
    if (submittedBooking && !customer) {
      setClosePromptOpen(true);
      return;
    }
    closeBookingModal();
  }

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (closePromptOpen) closeBookingModal();
        else requestClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, submittedBooking, customer, closePromptOpen]);

  const directWaUrl = buildWhatsAppLink(
    settings.whatsappNumber,
    `Hello ${settings.brandName}, I would like to book a chauffeur-driven car.`
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 bg-[#09090B]/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-modal-heading"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) requestClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.985 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="bg-[#F8FAFC] border border-slate-200 rounded-[24px] w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl shadow-slate-900/40"
          >
            {/* Crisp Slate & Amber Modal Header */}
            <div className="px-5 sm:px-8 py-4 sm:py-5 bg-[#0F172A] text-white border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FFB703]">
                  {settings.brandName} · Chauffeur Dispatch
                </p>
                <h2
                  id="booking-modal-heading"
                  className="text-xl sm:text-2xl font-extrabold text-white truncate mt-0.5"
                >
                  Book Your Ride Enquiry
                </h2>
              </div>

              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <a
                  href={`tel:${settings.contactPhone.replace(/\s+/g, '')}`}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-[#FFB703] transition-colors tabular-nums whitespace-nowrap"
                >
                  <Phone className="w-3.5 h-3.5 text-[#FFB703]" />
                  <span>{settings.contactPhone}</span>
                </a>
                <a
                  href={directWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#FFD166] border border-[#FFB703]/45 hover:bg-[#FFB703]/15 rounded-full transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#FFB703]" />
                  <span>WhatsApp Desk</span>
                </a>
                <button
                  type="button"
                  onClick={requestClose}
                  aria-label="Close booking enquiry popup"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="p-4 sm:p-6 lg:p-8 overflow-y-auto flex-1">
              <QuickBookingForm
                vehicles={vehicles}
                settings={settings}
                preselectedVehicle={prefill?.vehicle || ''}
                initialJourneyType={prefill?.journeyType}
                initialPickup={prefill?.pickupLocation}
                initialDestination={prefill?.destination}
                initialPickupDate={prefill?.pickupDate}
                inModal
                onBookingCreated={(booking) => {
                  setSubmittedBooking(booking);
                  onBookingCreated?.(booking);
                }}
                onBookingReset={() => setSubmittedBooking(null)}
                onOpenDashboard={() => {
                  closeBookingModal();
                  onOpenDashboard?.();
                }}
                onOpenTracker={(bookingId) => {
                  closeBookingModal();
                  onOpenTracker?.(bookingId);
                }}
              />
            </div>
          </motion.div>
        </motion.div>
      )}
      {open && closePromptOpen && submittedBooking && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#09090B]/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-followup-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="w-full max-w-md rounded-2xl border border-[#E6E2D8] bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-[#FAF5E9] text-[#8A6A2C]">
              <UserPlus className="h-5 w-5" />
            </div>
            <h2 id="booking-followup-title" className="font-serif-display text-2xl font-semibold text-[#111113]">
              Keep track of your booking
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600">
              Your enquiry <strong className="font-mono text-[#111113]">{submittedBooking.bookingId}</strong> is saved. Create an account or sign in with the same booking email to see full details in My Dashboard. Or track as a guest using this reference and the same email or mobile number.
            </p>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  const email = submittedBooking.customerEmail;
                  closeBookingModal();
                  onOpenCreateAccount?.(email);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-[#C6A15B] px-4 py-3 text-sm font-semibold text-[#09090B] hover:bg-[#D5B26E]"
              >
                <UserPlus className="h-4 w-4" />
                Create Account
              </button>
              <button
                type="button"
                onClick={() => {
                  const bookingId = submittedBooking.bookingId;
                  closeBookingModal();
                  onOpenTracker?.(bookingId);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-[#DDD7CB] px-4 py-3 text-sm font-semibold text-[#111113] hover:border-[#111113]"
              >
                <Search className="h-4 w-4" />
                Track as Guest
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                closeBookingModal();
              }}
              className="mt-3 w-full rounded-md px-4 py-2 text-xs font-medium text-neutral-500 hover:bg-neutral-50 hover:text-neutral-800"
            >
              Close for now
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
