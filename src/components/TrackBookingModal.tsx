import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Search, AlertCircle, MessageCircle, Phone } from 'lucide-react';
import type { Booking, WebsiteSettings } from '../types/index.ts';
import { apiRequest, buildWhatsAppLink, formatBookingTimestamp } from '../lib/api.ts';
import { StatusText } from './StatusText.tsx';

interface TrackBookingModalProps {
  open: boolean;
  initialBookingId?: string;
  settings: WebsiteSettings;
  onClose: () => void;
}

export function TrackBookingModal({ open, initialBookingId = '', settings, onClose }: TrackBookingModalProps) {
  const [bookingId, setBookingId] = useState(initialBookingId);
  const [contact, setContact] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);

  useEffect(() => {
    if (initialBookingId) setBookingId(initialBookingId);
  }, [initialBookingId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBooking(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ booking: Booking }>('/api/bookings/track', {
        method: 'POST',
        body: { bookingId, contact },
      });
      setBooking(res.booking);
    } catch (err: any) {
      setError(err?.message || 'Booking could not be located.');
    } finally {
      setLoading(false);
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
          aria-labelledby="track-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 4 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="bg-white border border-[#E6E2D8] rounded-xl max-w-xl w-full overflow-hidden shadow-2xl shadow-black/40"
          >
            <div className="px-6 py-5 bg-[#09090B] text-white border-b border-[#242429] flex items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C6A15B]">
                  Live Dispatch Lookup
                </p>
                <h2 id="track-modal-title" className="font-serif-display text-2xl font-semibold mt-0.5">
                  Track Booking Status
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

            <div className="p-6 space-y-5">
              <p className="text-xs text-neutral-500">
                Enter your Booking Reference ID and the email or mobile number used during enquiry.
              </p>

              <form onSubmit={handleSearch} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="tr-id" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                      Booking Reference ID *
                    </label>
                    <input
                      id="tr-id"
                      type="text"
                      required
                      value={bookingId}
                      onChange={(e) => setBookingId(e.target.value)}
                      placeholder="NT-20261206-4821"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:bg-white focus:border-[#8A6A2C] focus:ring-2 focus:ring-[#C6A15B]/25"
                    />
                  </div>
                  <div>
                    <label htmlFor="tr-contact" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                      Registered Email or Phone *
                    </label>
                    <input
                      id="tr-contact"
                      type="text"
                      required
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      placeholder="Email or mobile number"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:bg-white focus:border-[#8A6A2C] focus:ring-2 focus:ring-[#C6A15B]/25"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#111113] hover:bg-neutral-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                >
                  <Search className="w-4 h-4 text-[#C6A15B]" />
                  <span>{loading ? 'Checking Status...' : 'Check Live Status'}</span>
                </button>
              </form>

              {error && (
                <div className="flex items-start gap-2 p-3.5 bg-red-50 border border-red-200 rounded-md text-sm text-red-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {booking && (
                <div className="border-t border-[#E6E2D8] pt-5 space-y-4 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-mono font-semibold text-[#111113] tabular-nums">{booking.bookingId}</span>
                    <StatusText status={booking.bookingStatus} />
                  </div>
                  <p className="text-xs text-neutral-500">
                    Booking placed: <strong className="font-medium text-neutral-700">{formatBookingTimestamp(booking.createdAt)}</strong>
                  </p>

                  <div className="grid grid-cols-2 gap-4 text-xs bg-[#FAF9F6] p-4 rounded-lg border border-[#EFECE5]">
                    <div>
                      <p className="text-neutral-500">Route</p>
                      <p className="font-semibold text-[#111113] mt-0.5">{booking.pickupLocation} &rarr; {booking.destination}</p>
                    </div>
                    <div>
                      <p className="text-neutral-500">Schedule</p>
                      <p className="font-semibold text-[#111113] mt-0.5 tabular-nums">{booking.pickupDate} · {booking.pickupTime}</p>
                    </div>
                    <div>
                      <p className="text-neutral-500">Vehicle</p>
                      <p className="font-semibold text-[#111113] mt-0.5">{booking.assignedVehicleName || booking.vehiclePreference}</p>
                    </div>
                    <div>
                      <p className="text-neutral-500">Estimated Fare</p>
                      <p className="font-semibold text-[#111113] mt-0.5 tabular-nums">
                        {booking.estimatedPrice ? `₹${booking.estimatedPrice.toLocaleString('en-IN')}` : 'Pending Dispatch Quote'}
                      </p>
                    </div>
                    {booking.assignedDriverName && (
                      <div className="col-span-2 pt-2 border-t border-[#E6E2D8]">
                        <p className="text-neutral-500">Assigned Chauffeur</p>
                        <p className="font-semibold text-[#111113] mt-0.5">
                          {booking.assignedDriverName} {booking.assignedDriverPhone ? `· ${booking.assignedDriverPhone}` : ''}
                        </p>
                      </div>
                    )}
                    {booking.rejectionReason && (
                      <div className="col-span-2 pt-2 border-t border-red-200 text-red-700">
                        <p className="font-semibold">Reason Provided:</p>
                        <p className="mt-0.5">{booking.rejectionReason}</p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <a
                      href={buildWhatsAppLink(
                        settings.whatsappNumber,
                        `Hello ${settings.brandName}, checking on booking ${booking.bookingId} (${booking.pickupLocation} to ${booking.destination}).`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] rounded-md transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp Dispatch</span>
                    </a>
                    <a
                      href={`tel:${settings.contactPhone.replace(/\s+/g, '')}`}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#111113] border border-[#DDD7CB] hover:border-[#111113] rounded-md transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call {settings.contactPhone}</span>
                    </a>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
