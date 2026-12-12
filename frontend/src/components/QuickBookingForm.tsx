import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar, CheckCircle2, ArrowRight, MessageCircle, MessageSquare,
  Search, AlertCircle, Database, Mail, Copy, Check, Minus, Plus,
  Shield, Send, Car,
} from 'lucide-react';
import {
  JOURNEY_TYPES,
  type Booking, type BookingDispatchReport, type JourneyType,
  type Vehicle, type WebsiteSettings,
} from '../types/index.ts';
import {
  apiRequest, buildSmsLink, buildWhatsAppLink,
  formatBookingTimestamp, normalizeIndianMobileNumber,
} from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { PlaceAutocompleteInput } from './maps/PlaceAutocompleteInput.tsx';
import { RouteMapPreview, type ComputedRouteSummary } from './maps/RouteMapPreview.tsx';

interface QuickBookingFormProps {
  vehicles: Vehicle[];
  settings: WebsiteSettings;
  preselectedVehicle: string;
  initialJourneyType?: JourneyType;
  initialPickup?: string;
  initialDestination?: string;
  initialPickupDate?: string;
  onBookingCreated?: (booking: Booking) => void;
  onBookingReset?: () => void;
  onOpenDashboard?: () => void;
  onOpenTracker?: (bookingId: string) => void;
  compact?: boolean;
  inModal?: boolean;
}

function getDateOffset(days: number): string {
  const d = new Date(); d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// ── Design tokens ────────────────────────────────────────────────────────────
const GOLD = '#D4AF37';
const GOLD_LIGHT = '#F5C842';
const NAVY = '#0A1628';
const BLUE_MID = '#1A3A6E';

const card = [
  'bg-white rounded-2xl p-5 space-y-4',
  'border border-white/80',
  'shadow-[0_2px_16px_rgba(10,22,40,0.07)]',
].join(' ');

const label = 'block text-[10px] font-black uppercase tracking-[0.14em] text-slate-400 mb-1.5';

const input = [
  'w-full px-3.5 py-2.5 text-sm bg-white rounded-xl',
  'border border-slate-200 text-slate-800 placeholder:text-slate-400',
  'focus:outline-none focus:border-[#1A3A6E] focus:ring-2 focus:ring-[#1A3A6E]/10',
  'transition-all shadow-[0_1px_3px_rgba(0,0,0,0.06)]',
].join(' ');

// ── Section header ────────────────────────────────────────────────────────────
function SectionHead({ n, title, right }: { n: number; title: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <div className="flex items-center gap-2.5">
        <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 shadow-sm"
          style={{ background: `linear-gradient(135deg, ${NAVY}, ${BLUE_MID})` }}>
          <span className="text-white font-black text-[11px]">{n}</span>
        </div>
        <span className="text-sm font-black text-slate-700">{title}</span>
      </div>
      {right}
    </div>
  );
}

export function QuickBookingForm({
  vehicles, settings, preselectedVehicle,
  initialJourneyType, initialPickup, initialDestination, initialPickupDate,
  onBookingCreated, onBookingReset, onOpenDashboard, onOpenTracker,
  compact = false, inModal = false,
}: QuickBookingFormProps) {
  const { customer, customerToken } = useAuth();
  const today = getDateOffset(0);
  const tomorrow = getDateOffset(1);

  const [customerName, setCustomerName] = useState(customer?.fullName || '');
  const [customerPhone, setCustomerPhone] = useState(customer?.phone || '');
  const [customerEmail, setCustomerEmail] = useState(customer?.email || '');
  const [pickupLocation, setPickupLocation] = useState(initialPickup || '');
  const [pickupCoords, setPickupCoords] = useState<google.maps.LatLngLiteral | null>(null);
  const [destination, setDestination] = useState(initialDestination || '');
  const [destinationCoords, setDestinationCoords] = useState<google.maps.LatLngLiteral | null>(null);
  const [journeyType, setJourneyType] = useState<JourneyType>(initialJourneyType || 'Outstation');
  const [pickupDate, setPickupDate] = useState(initialPickupDate || today);
  const [pickupTime, setPickupTime] = useState('09:00');
  const [returnDate, setReturnDate] = useState('');
  const [passengers, setPassengers] = useState(2);
  const [vehiclePreference, setVehiclePreference] = useState(preselectedVehicle || 'Innova Crysta');
  const [additionalRequirements, setAdditionalRequirements] = useState('');
  const [routeSummary, setRouteSummary] = useState<ComputedRouteSummary | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedBooking, setSubmittedBooking] = useState<Booking | null>(null);
  const [dispatchReport, setDispatchReport] = useState<BookingDispatchReport | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (customer) {
      setCustomerName((p) => p || customer.fullName);
      setCustomerPhone((p) => p || customer.phone);
      setCustomerEmail((p) => p || customer.email);
    }
  }, [customer]);

  useEffect(() => { if (preselectedVehicle) setVehiclePreference(preselectedVehicle); }, [preselectedVehicle]);
  useEffect(() => { if (initialJourneyType) setJourneyType(initialJourneyType); }, [initialJourneyType]);
  useEffect(() => { if (initialPickup) setPickupLocation(initialPickup); }, [initialPickup]);
  useEffect(() => { if (initialDestination) setDestination(initialDestination); }, [initialDestination]);
  useEffect(() => { if (initialPickupDate) setPickupDate(initialPickupDate); }, [initialPickupDate]);

  const showReturnDate = journeyType === 'Round Trip' || journeyType === 'Outstation';

  const vehicleOptions = useMemo(() =>
    Array.from(new Set([
      ...vehicles.map((v) => `${v.name} (${v.categoryName})`),
      'Sedan', 'SUV', 'Innova', 'Innova Crysta', 'Tempo Traveller', 'Luxury Cars',
    ])), [vehicles]);

  const selectedVehicleObj = useMemo(() => {
    const lower = vehiclePreference.toLowerCase();
    return vehicles.find((v) =>
      `${v.name} (${v.categoryName})`.toLowerCase() === lower ||
      v.name.toLowerCase() === lower ||
      v.categoryName.toLowerCase() === lower
    ) || null;
  }, [vehicles, vehiclePreference]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const normalizedPhone = normalizeIndianMobileNumber(customerPhone);
    if (!normalizedPhone) { setError('Enter a valid 10-digit Indian mobile number.'); return; }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ booking: Booking; dispatchReport?: BookingDispatchReport }>(
        '/api/bookings', {
          method: 'POST', token: customerToken,
          body: {
            customerName, customerPhone: normalizedPhone, customerEmail,
            pickupLocation, destination, journeyType, pickupDate, pickupTime,
            returnDate: showReturnDate && returnDate ? returnDate : null,
            passengers: Number(passengers), vehiclePreference,
            distanceKm: routeSummary?.distanceKm ?? null,
            durationText: routeSummary?.durationText ?? null,
            estimatedPrice: routeSummary?.estimatedPrice ?? null,
            additionalRequirements: additionalRequirements.trim() || null,
          },
        }
      );
      setSubmittedBooking(res.booking);
      setDispatchReport(res.dispatchReport || null);
      onBookingCreated?.(res.booking);
    } catch (err: any) {
      setError(err?.message || 'Unable to submit enquiry. Please check all fields.');
    } finally { setSubmitting(false); }
  }

  function resetForm() {
    setSubmittedBooking(null); setDispatchReport(null); onBookingReset?.();
    setPickupLocation(''); setPickupCoords(null);
    setDestination(''); setDestinationCoords(null);
    setReturnDate(''); setAdditionalRequirements('');
    setRouteSummary(null); setError(null);
  }

  async function copyBookingRef(refId: string) {
    try { await navigator.clipboard.writeText(refId); setCopiedId(true); setTimeout(() => setCopiedId(false), 2000); }
    catch { /* ignore */ }
  }

  // ── Success screen ────────────────────────────────────────────────────────
  if (submittedBooking) {
    const adminWA = settings.whatsappNumber || settings.adminNotificationPhone;
    const adminSms = settings.adminNotificationPhone || settings.contactPhone;
    const alertMsg = [
      `NEW BOOKING ENQUIRY — ${settings.brandName}`,
      `Ref: ${submittedBooking.bookingId}`,
      `Customer: ${submittedBooking.customerName} (${submittedBooking.customerPhone})`,
      `Route: ${submittedBooking.pickupLocation} -> ${submittedBooking.destination}`,
      `Journey: ${submittedBooking.journeyType} | ${submittedBooking.pickupDate} at ${submittedBooking.pickupTime}`,
      `Vehicle: ${submittedBooking.vehiclePreference} | Pax: ${submittedBooking.passengers}`,
      submittedBooking.distanceKm ? `Distance: ${submittedBooking.distanceKm} km` : '',
      submittedBooking.estimatedPrice ? `Fare: INR ${submittedBooking.estimatedPrice.toLocaleString('en-IN')}` : '',
    ].filter(Boolean).join('\n');

    const autoReplyText =
      dispatchReport?.customerAutoReply?.messageText ||
      `Namaste ${submittedBooking.customerName}, thank you for choosing ${settings.brandName}! Your enquiry ${submittedBooking.bookingId} has been received. Our dispatch desk will confirm shortly.`;

    const chLabel = (s?: 'sent' | 'not_configured' | 'failed') =>
      s === 'sent' ? { t: 'Sent', c: 'text-emerald-600' } :
      s === 'failed' ? { t: 'Failed', c: 'text-red-500' } :
      { t: 'Pending', c: 'text-amber-600' };

    return (
      <div className="space-y-4">
        {/* Success banner */}
        <div className="rounded-2xl p-6 border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 to-green-50 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-emerald-700 text-sm font-bold">
                <CheckCircle2 className="w-5 h-5" /> Booking Enquiry Submitted
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-2xl font-black text-slate-900">
                  Ref: <span className="font-mono" style={{ color: BLUE_MID }}>{submittedBooking.bookingId}</span>
                </h3>
                <button type="button" onClick={() => void copyBookingRef(submittedBooking.bookingId)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:border-slate-400 rounded-lg cursor-pointer transition-colors">
                  {copiedId ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  {copiedId ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="text-sm text-slate-600 max-w-xl leading-relaxed">
                Saved as <strong>New Enquiry</strong>. WhatsApp our dispatch desk at{' '}
                <span className="font-semibold tabular-nums">{settings.contactPhone}</span> for instant confirmation.
              </p>
              <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Calendar className="h-3.5 w-3.5" style={{ color: GOLD }} />
                {formatBookingTimestamp(submittedBooking.createdAt)}
              </p>
            </div>
            <button type="button" onClick={resetForm}
              className="text-xs font-bold px-3.5 py-2 rounded-xl border cursor-pointer transition-all hover:-translate-y-0.5 whitespace-nowrap shrink-0 self-start btn-amber-pill"
              style={{ color: '#111827' }}>
              + New Enquiry
            </button>
          </div>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            { label: 'Route', primary: `${submittedBooking.pickupLocation} → ${submittedBooking.destination}`, secondary: `${submittedBooking.journeyType} · ${submittedBooking.passengers} Pax${submittedBooking.distanceKm ? ` · ${submittedBooking.distanceKm} km` : ''}` },
            { label: 'Schedule', primary: `${submittedBooking.pickupDate} · ${submittedBooking.pickupTime}`, secondary: submittedBooking.returnDate ? `Return: ${submittedBooking.returnDate}` : submittedBooking.durationText ?? '' },
            { label: 'Vehicle & Fare', primary: submittedBooking.vehiclePreference, secondary: submittedBooking.estimatedPrice ? `Est. ₹${submittedBooking.estimatedPrice.toLocaleString('en-IN')}` : submittedBooking.customerEmail, gold: !!submittedBooking.estimatedPrice },
          ].map(({ label: lbl, primary, secondary, gold }) => (
            <div key={lbl} className={card}>
              <p className="text-[9px] font-black uppercase tracking-[0.16em] text-slate-400">{lbl}</p>
              <p className="font-bold text-slate-900 text-sm leading-snug mt-1">{primary}</p>
              {secondary && <p className={`text-xs mt-0.5 ${gold ? 'font-black font-mono' : 'text-slate-500'}`} style={gold ? { color: GOLD } : {}}>{secondary}</p>}
            </div>
          ))}
        </div>

        {/* Auto-reply panel */}
        <div className={card + ' !space-y-3'}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Auto-Reply Status</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              {[{ icon: Mail, lbl: 'Email', st: chLabel(dispatchReport?.customerAutoReply?.email.status) },
                { icon: MessageCircle, lbl: 'WA', st: chLabel(dispatchReport?.customerAutoReply?.whatsapp.status) },
                { icon: MessageSquare, lbl: 'SMS', st: chLabel(dispatchReport?.customerAutoReply?.sms.status) },
              ].map(({ icon: Icon, lbl, st }) => (
                <span key={lbl} className="inline-flex items-center gap-1">
                  <Icon className="w-3 h-3" style={{ color: BLUE_MID }} />
                  {lbl}: <strong className={st.c}>{st.t}</strong>
                </span>
              ))}
            </div>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed bg-slate-50 rounded-xl px-4 py-3 border border-slate-100 whitespace-pre-line">{autoReplyText}</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold"><Database className="w-3 h-3" /> Admin Panel Saved</span>
            <span>· WA Alert: <strong className={dispatchReport?.adminWhatsApp.status === 'sent' ? 'text-emerald-600' : 'text-amber-600'}>{dispatchReport?.adminWhatsApp.status === 'sent' ? 'Delivered' : 'Ready'}</strong></span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-3">
          <a href={buildWhatsAppLink(adminWA, alertMsg)} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-black rounded-2xl transition-all hover:-translate-y-0.5 whitespace-nowrap btn-amber-pill"
            style={{ color: '#111827' }}>
            <MessageCircle className="w-4 h-4" /> Confirm on WhatsApp
          </a>
          <a href={buildSmsLink(adminSms, alertMsg)}
            className="inline-flex items-center gap-2 px-5 py-3 text-sm font-bold bg-white border border-slate-200 hover:border-slate-400 text-slate-700 rounded-2xl transition-colors whitespace-nowrap shadow-sm">
            <MessageSquare className="w-4 h-4" style={{ color: BLUE_MID }} /> Admin SMS
          </a>
          {customer && onOpenDashboard ? (
            <button type="button" onClick={onOpenDashboard}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-bold rounded-2xl border cursor-pointer transition-all hover:-translate-y-0.5 whitespace-nowrap bg-white shadow-sm"
              style={{ color: BLUE_MID, borderColor: `${BLUE_MID}30` }}>
              Dashboard <ArrowRight className="w-4 h-4" />
            </button>
          ) : onOpenTracker ? (
            <button type="button" onClick={() => onOpenTracker(submittedBooking.bookingId)}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-bold rounded-2xl border cursor-pointer transition-all hover:-translate-y-0.5 whitespace-nowrap bg-white shadow-sm"
              style={{ color: BLUE_MID, borderColor: `${BLUE_MID}30` }}>
              <Search className="w-4 h-4" /> Track Booking
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  // ── Form ─────────────────────────────────────────────────────────────────
  const form = (
    <form onSubmit={handleSubmit} className={compact ? 'space-y-5' : 'space-y-4'}>
      {/* Standalone header */}
      {!compact && !inModal && (
        <div className="pb-4 space-y-1">
          <p className="text-xs font-black uppercase tracking-widest" style={{ color: GOLD }}>Reserve Your Chauffeur</p>
          <h2 className="text-3xl font-black text-slate-900">Quick Booking Enquiry</h2>
          <p className="text-sm text-slate-500">Live route, fare preview, and instant auto-reply.</p>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-2xl text-sm text-red-700 bg-red-50 border border-red-200" role="alert">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />{error}
        </div>
      )}

      {/* ── 01 Trip Type & Route ── */}
      <div className={card}>
        <SectionHead n={1} title="Trip Type & Vehicle"
          right={
            <div className="flex flex-wrap gap-1.5">
              {JOURNEY_TYPES.map((t) => (
                <button key={t} type="button" onClick={() => setJourneyType(t)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                    journeyType === t ? 'btn-amber-pill' : ''
                  }`}
                  style={journeyType === t
                    ? { color: '#111827' }
                    : { background: '#F1F4FF', color: '#475569', border: '1px solid #E2E8F0' }}>
                  {t}
                </button>
              ))}
            </div>
          }
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <PlaceAutocompleteInput
            id="bk-pickup" label="Pickup Location *" required value={pickupLocation}
            placeholder="Airport, Hotel, Railway Station..."
            onChangeText={(t) => { setPickupLocation(t); setPickupCoords(null); }}
            onPlaceSelected={(p) => { setPickupLocation(p.address); setPickupCoords(p.location); }}
          />
          <PlaceAutocompleteInput
            id="bk-dest" label="Drop / Destination *" required value={destination}
            placeholder="City, Resort, Office, or Airport"
            onChangeText={(t) => { setDestination(t); setDestinationCoords(null); }}
            onPlaceSelected={(p) => { setDestination(p.address); setDestinationCoords(p.location); }}
          />
        </div>
      </div>

      {/* ── 02 Date, Time, Vehicle ── */}
      <div className={card}>
        <SectionHead n={2} title="Date, Passenger & Time"
          right={
            <div className="flex gap-1.5">
              {[{ l: 'Today', v: today }, { l: 'Tomorrow', v: tomorrow }].map(({ l, v }) => (
                <button key={l} type="button" onClick={() => setPickupDate(v)}
                  className={`px-3 py-1.5 text-xs font-black rounded-full border transition-all cursor-pointer ${pickupDate === v ? 'btn-amber-pill border-transparent' : ''}`}
                  style={pickupDate === v
                    ? { color: '#111827' }
                    : { background: 'white', color: '#64748B', borderColor: '#E2E8F0' }}>
                  {l}
                </button>
              ))}
            </div>
          }
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="bk-date" className={label}>Pickup Date *</label>
            <input id="bk-date" type="date" required min={today} value={pickupDate}
              onChange={(e) => setPickupDate(e.target.value)} className={input + ' tabular-nums'} />
          </div>
          <div>
            <label htmlFor="bk-time" className={label}>Pickup Time *</label>
            <input id="bk-time" type="time" required value={pickupTime}
              onChange={(e) => setPickupTime(e.target.value)} className={input + ' tabular-nums'} />
          </div>
          <div>
            <label htmlFor="bk-vehicle" className={label}>Vehicle Type *</label>
            <select id="bk-vehicle" required value={vehiclePreference}
              onChange={(e) => setVehiclePreference(e.target.value)} className={input}>
              {vehicleOptions.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Passengers stepper */}
          <div>
            <span className={label}>Passengers *</span>
            <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl h-[42px] px-2 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
              <button type="button" onClick={() => setPassengers((p) => Math.max(1, p - 1))}
                aria-label="Less" className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer transition-colors">
                <Minus className="w-4 h-4" />
              </button>
              <span className="font-mono font-black text-slate-900 tabular-nums">{passengers}</span>
              <button type="button" onClick={() => setPassengers((p) => Math.min(40, p + 1))}
                aria-label="More" className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer transition-colors">
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="bk-return" className={label}>
              Return Date {journeyType === 'Round Trip' ? '*' : '(Optional)'}
            </label>
            <input id="bk-return" type="date" min={pickupDate || today}
              required={journeyType === 'Round Trip'} disabled={!showReturnDate}
              value={showReturnDate ? returnDate : ''} onChange={(e) => setReturnDate(e.target.value)}
              className={input + ' tabular-nums disabled:opacity-40 disabled:cursor-not-allowed'} />
          </div>
        </div>
      </div>

      {/* ── 03 Contact Details ── */}
      <div className={card}>
        <SectionHead n={3} title="Your Contact Details · Instant Auto-Reply" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="bk-name" className={label}>Full Name *</label>
            <input id="bk-name" type="text" required value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Aarav Sharma" className={input} />
          </div>
          <div>
            <label htmlFor="bk-phone" className={label}>Mobile / WhatsApp *</label>
            <input id="bk-phone" type="tel" required value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              maxLength={18} inputMode="tel" autoComplete="tel"
              placeholder="+91 90963 37434" className={input + ' tabular-nums'} />
            <p className="mt-1 text-[10px] text-slate-400">Valid 10-digit Indian mobile; +91 prefix accepted.</p>
          </div>
          <div>
            <label htmlFor="bk-email" className={label}>Email Address *</label>
            <input id="bk-email" type="email" required maxLength={160} autoComplete="email"
              spellCheck={false} value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              placeholder="name@example.com" className={input} />
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500 pt-1">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: BLUE_MID }} />
          We'll use this to send booking updates and confirmations.
        </div>
        <div>
          <label htmlFor="bk-notes" className={label}>Special Instructions (Optional)</label>
          <input id="bk-notes" type="text" value={additionalRequirements}
            onChange={(e) => setAdditionalRequirements(e.target.value)}
            placeholder="Flight number, child seat, AC preference, multiple stops..."
            className={input} />
        </div>
      </div>

      {/* ── Footer / Submit ── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-[0_2px_16px_rgba(10,22,40,0.07)] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: `linear-gradient(135deg, ${NAVY}15, ${BLUE_MID}20)` }}>
            <Shield className="w-4 h-4" style={{ color: BLUE_MID }} />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-700">Your information is secure with us.</p>
            <p className="text-[10px] text-slate-400 mt-0.5">We never share your details with third parties.</p>
          </div>
        </div>
        <button type="submit" disabled={submitting}
          className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 text-sm font-black rounded-2xl transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 hover:-translate-y-0.5 active:scale-[0.98] btn-amber-pill"
          style={{ color: '#111827' }}>
          <Send className="w-4 h-4" />
          <span>{submitting ? 'Submitting...' : 'Submit Booking Enquiry'}</span>
          {!submitting && <ArrowRight className="w-4 h-4" />}
        </button>
      </div>
    </form>
  );

  if (compact) return form;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-7">{form}</div>
      <div className="lg:col-span-5 sticky top-4">
        <RouteMapPreview
          pickupText={pickupLocation} pickupLocation={pickupCoords}
          destinationText={destination} destinationLocation={destinationCoords}
          journeyType={journeyType} selectedVehicle={selectedVehicleObj}
          onRouteComputed={setRouteSummary}
        />
      </div>
    </div>
  );
}
