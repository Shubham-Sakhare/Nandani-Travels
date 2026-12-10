import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  CheckCircle2,
  ArrowRight,
  MessageCircle,
  MessageSquare,
  Search,
  AlertCircle,
  Database,
  Mail,
  Copy,
  Check,
  Minus,
  Plus,
} from 'lucide-react';
import {
  JOURNEY_TYPES,
  type Booking,
  type BookingDispatchReport,
  type JourneyType,
  type Vehicle,
  type WebsiteSettings,
} from '../types/index.ts';
import {
  apiRequest,
  buildSmsLink,
  buildWhatsAppLink,
  formatBookingTimestamp,
  normalizeIndianMobileNumber,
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
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function QuickBookingForm({
  vehicles,
  settings,
  preselectedVehicle,
  initialJourneyType,
  initialPickup,
  initialDestination,
  initialPickupDate,
  onBookingCreated,
  onBookingReset,
  onOpenDashboard,
  onOpenTracker,
  compact = false,
  inModal = false,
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
      setCustomerName((prev) => prev || customer.fullName);
      setCustomerPhone((prev) => prev || customer.phone);
      setCustomerEmail((prev) => prev || customer.email);
    }
  }, [customer]);

  useEffect(() => {
    if (preselectedVehicle) {
      setVehiclePreference(preselectedVehicle);
    }
  }, [preselectedVehicle]);

  useEffect(() => {
    if (initialJourneyType) setJourneyType(initialJourneyType);
  }, [initialJourneyType]);

  useEffect(() => {
    if (initialPickup) setPickupLocation(initialPickup);
  }, [initialPickup]);

  useEffect(() => {
    if (initialDestination) setDestination(initialDestination);
  }, [initialDestination]);

  useEffect(() => {
    if (initialPickupDate) setPickupDate(initialPickupDate);
  }, [initialPickupDate]);

  const showReturnDate = journeyType === 'Round Trip' || journeyType === 'Outstation';

  const vehicleOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...vehicles.map((v) => `${v.name} (${v.categoryName})`),
          'Sedan',
          'SUV',
          'Innova',
          'Innova Crysta',
          'Tempo Traveller',
          'Luxury Cars',
        ])
      ),
    [vehicles]
  );

  const selectedVehicleObj = useMemo(() => {
    const lower = vehiclePreference.toLowerCase();
    return (
      vehicles.find(
        (v) =>
          `${v.name} (${v.categoryName})`.toLowerCase() === lower ||
          v.name.toLowerCase() === lower ||
          v.categoryName.toLowerCase() === lower
      ) || null
    );
  }, [vehicles, vehiclePreference]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const normalizedPhone = normalizeIndianMobileNumber(customerPhone);
    if (!normalizedPhone) {
      setError('Enter a valid 10-digit Indian mobile number (starting with 6, 7, 8, or 9).');
      return;
    }
    setSubmitting(true);

    try {
      const res = await apiRequest<{
        booking: Booking;
        dispatchReport?: BookingDispatchReport;
      }>('/api/bookings', {
        method: 'POST',
        token: customerToken,
        body: {
          customerName,
          customerPhone: normalizedPhone,
          customerEmail,
          pickupLocation,
          destination,
          journeyType,
          pickupDate,
          pickupTime,
          returnDate: showReturnDate && returnDate ? returnDate : null,
          passengers: Number(passengers),
          vehiclePreference,
          distanceKm: routeSummary?.distanceKm ?? null,
          durationText: routeSummary?.durationText ?? null,
          estimatedPrice: routeSummary?.estimatedPrice ?? null,
          additionalRequirements: additionalRequirements.trim() || null,
        },
      });

      setSubmittedBooking(res.booking);
      setDispatchReport(res.dispatchReport || null);
      onBookingCreated?.(res.booking);
    } catch (err: any) {
      setError(err?.message || 'Unable to submit booking enquiry. Please review all required fields.');
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
    setSubmittedBooking(null);
    setDispatchReport(null);
    onBookingReset?.();
    setPickupLocation('');
    setPickupCoords(null);
    setDestination('');
    setDestinationCoords(null);
    setReturnDate('');
    setAdditionalRequirements('');
    setRouteSummary(null);
    setError(null);
  }

  async function copyBookingRef(refId: string) {
    try {
      await navigator.clipboard.writeText(refId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // Ignore if clipboard API restricted
    }
  }

  if (submittedBooking) {
    const adminWhatsAppTarget = settings.whatsappNumber || settings.adminNotificationPhone;
    const adminSmsTarget = settings.adminNotificationPhone || settings.contactPhone;

    const alertMessage = [
      `NEW BOOKING ENQUIRY — ${settings.brandName}`,
      `Ref: ${submittedBooking.bookingId}`,
      `Customer: ${submittedBooking.customerName} (${submittedBooking.customerPhone})`,
      `Route: ${submittedBooking.pickupLocation} -> ${submittedBooking.destination}`,
      `Journey: ${submittedBooking.journeyType} | ${submittedBooking.pickupDate} at ${submittedBooking.pickupTime}`,
      `Vehicle: ${submittedBooking.vehiclePreference} | Pax: ${submittedBooking.passengers}`,
      submittedBooking.distanceKm
        ? `Distance: ${submittedBooking.distanceKm} km${submittedBooking.durationText ? ` (${submittedBooking.durationText})` : ''}`
        : '',
      submittedBooking.estimatedPrice
        ? `Indicative Fare: INR ${submittedBooking.estimatedPrice.toLocaleString('en-IN')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    const autoReplyText =
      dispatchReport?.customerAutoReply?.messageText ||
      `Namaste ${submittedBooking.customerName}, thank you for choosing ${settings.brandName}! Your booking enquiry ${submittedBooking.bookingId} (${submittedBooking.pickupLocation} to ${submittedBooking.destination} on ${submittedBooking.pickupDate} at ${submittedBooking.pickupTime}) has been received. Our dispatch desk will confirm shortly.`;

    const channelLabel = (status?: 'sent' | 'not_configured' | 'failed') => {
      if (status === 'sent') return { text: 'Sent Automatically', tone: 'text-emerald-700' };
      if (status === 'failed') return { text: 'Delivery Retry Needed', tone: 'text-red-700' };
      return { text: 'Logged (Gateway Pending)', tone: 'text-[#8A6A2C]' };
    };

    const emailSt = channelLabel(dispatchReport?.customerAutoReply?.email.status);
    const waSt = channelLabel(dispatchReport?.customerAutoReply?.whatsapp.status);
    const smsSt = channelLabel(dispatchReport?.customerAutoReply?.sms.status);

    return (
      <div className="bg-white border border-[#E6E2D8] rounded-lg p-6 sm:p-8 lg:p-10 space-y-6">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 pb-6 border-b border-[#E6E2D8]">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-emerald-700 text-sm font-semibold">
              <CheckCircle2 className="w-5 h-5" />
              <span>Booking Enquiry Submitted Successfully</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="font-serif-display text-3xl font-semibold text-[#111113]">
                Reference{' '}
                <span className="font-mono text-2xl tabular-nums text-[#8A6A2C]">
                  {submittedBooking.bookingId}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => void copyBookingRef(submittedBooking.bookingId)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-neutral-700 border border-[#DDD7CB] hover:border-[#111113] rounded transition-colors cursor-pointer"
              >
                {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedId ? 'Copied' : 'Copy ID'}</span>
              </button>
            </div>
            <p className="text-sm text-neutral-600 max-w-2xl leading-relaxed">
              Your request is saved in our Admin Panel as <strong>New Enquiry</strong>. Tap WhatsApp below to chat directly with our dispatch desk at <span className="font-semibold text-[#111113] tabular-nums">{settings.contactPhone}</span> for fastest confirmation.
            </p>
            <div className="max-w-2xl rounded-md border border-[#E6E2D8] bg-[#FAF9F6] px-3.5 py-3 text-xs leading-relaxed text-neutral-700">
              <strong>Want to see full booking details later?</strong> Create an account or sign in with the same email entered in this booking to see it in My Dashboard. If you continue as a guest, use the Booking Reference ID above and the same email or mobile number in Track Booking.
            </div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500">
              <Calendar className="h-3.5 w-3.5 text-[#8A6A2C]" />
              Booking placed: {formatBookingTimestamp(submittedBooking.createdAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={resetForm}
            className="text-sm font-medium text-neutral-600 hover:text-[#111113] underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer self-start"
          >
            New Enquiry
          </button>
        </div>

        {/* Route & Itinerary Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pb-6 text-sm border-b border-[#EFECE5]">
          <div>
            <p className="text-xs text-neutral-500 mb-1">Route &amp; Journey</p>
            <p className="font-semibold text-[#111113]">
              {submittedBooking.pickupLocation} &rarr; {submittedBooking.destination}
            </p>
            <p className="text-neutral-600 mt-0.5 tabular-nums">
              {submittedBooking.journeyType} · {submittedBooking.passengers} Passengers
              {submittedBooking.distanceKm ? ` · ${submittedBooking.distanceKm} km` : ''}
            </p>
          </div>
          <div>
            <p className="text-xs text-neutral-500 mb-1">Pickup Schedule</p>
            <p className="font-semibold text-[#111113] tabular-nums">
              {submittedBooking.pickupDate} at {submittedBooking.pickupTime}
            </p>
            {submittedBooking.returnDate && (
              <p className="text-neutral-600 mt-0.5 tabular-nums">Return: {submittedBooking.returnDate}</p>
            )}
            {submittedBooking.durationText && (
              <p className="text-neutral-500 text-xs mt-0.5">Est. Drive Time: {submittedBooking.durationText}</p>
            )}
          </div>
          <div>
            <p className="text-xs text-neutral-500 mb-1">Selected Vehicle &amp; Estimate</p>
            <p className="font-semibold text-[#111113]">{submittedBooking.vehiclePreference}</p>
            {submittedBooking.estimatedPrice ? (
              <p className="text-[#8A6A2C] font-mono font-semibold mt-0.5 tabular-nums">
                Est. ₹{submittedBooking.estimatedPrice.toLocaleString('en-IN')}
              </p>
            ) : (
              <p className="text-neutral-600 mt-0.5">{submittedBooking.customerEmail}</p>
            )}
          </div>
        </div>

        {/* Instant Customer Auto-Reply Confirmation */}
        <div className="bg-[#FAF9F6] border border-[#E6E2D8] rounded-lg p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <p className="text-xs font-semibold tracking-[0.14em] text-[#8A6A2C]">
              Customer Auto-Reply Confirmation
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600">
              <span className="inline-flex items-center gap-1">
                <Mail className="w-3.5 h-3.5 text-[#8A6A2C]" />
                <span>Email:</span>
                <strong className={emailSt.tone}>{emailSt.text}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <MessageCircle className="w-3.5 h-3.5 text-[#8A6A2C]" />
                <span>WhatsApp:</span>
                <strong className={waSt.tone}>{waSt.text}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <MessageSquare className="w-3.5 h-3.5 text-[#8A6A2C]" />
                <span>SMS:</span>
                <strong className={smsSt.tone}>{smsSt.text}</strong>
              </span>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-neutral-700 whitespace-pre-line leading-relaxed bg-white border border-[#EFECE5] rounded-md p-4">
            {autoReplyText}
          </p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
              <Database className="w-3.5 h-3.5" />
              <span>Admin Panel &amp; Backend Entry Saved</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Admin WhatsApp Alert:{' '}
              <strong className={dispatchReport?.adminWhatsApp.status === 'sent' ? 'text-emerald-700' : 'text-[#8A6A2C]'}>
                {dispatchReport?.adminWhatsApp.status === 'sent' ? 'Delivered' : '1-Click WhatsApp Ready'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Admin SMS Alert:{' '}
              <strong className={dispatchReport?.adminSms.status === 'sent' ? 'text-emerald-700' : 'text-[#8A6A2C]'}>
                {dispatchReport?.adminSms.status === 'sent' ? 'Delivered' : '1-Click SMS Ready'}
              </strong>
            </span>
          </div>
        </div>

        {/* Instant Customer & Admin Actions */}
        <div className="pt-2 flex flex-wrap items-center gap-3">
          <a
            href={buildWhatsAppLink(adminWhatsAppTarget, alertMessage)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] rounded-md transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Confirm on WhatsApp ({settings.contactPhone})</span>
          </a>

          <a
            href={buildSmsLink(adminSmsTarget, alertMessage)}
            className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#111113] hover:bg-neutral-800 rounded-md transition-colors whitespace-nowrap"
          >
            <MessageSquare className="w-4 h-4 text-[#C6A15B]" />
            <span>Send Admin SMS</span>
          </a>

          {customer && onOpenDashboard ? (
            <button
              type="button"
              onClick={onOpenDashboard}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#111113] border border-[#DDD7CB] hover:border-[#111113] rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>View in My Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : onOpenTracker ? (
            <button
              type="button"
              onClick={() => onOpenTracker(submittedBooking.bookingId)}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#111113] border border-[#DDD7CB] hover:border-[#111113] rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span>Track Booking Status</span>
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  const formContent = (
    <form
      onSubmit={handleSubmit}
      className={
        compact
          ? 'space-y-6'
          : 'bg-white border border-[#E6E2D8] rounded-lg p-5 sm:p-7 space-y-6 h-full flex flex-col justify-between'
      }
    >
      <div className="space-y-6">
        {!compact && !inModal && (
          <div className="pb-5 border-b border-[#E6E2D8] space-y-1.5">
            <p className="text-xs font-semibold tracking-[0.18em] text-[#8A6A2C]">
              Reserve Your Chauffeur
            </p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#111113]">
              Quick Booking Enquiry
            </h2>
            <p className="text-sm text-neutral-600">
              Simple 3-part enquiry with live route distance, fare preview, and instant customer auto-reply.
            </p>
          </div>
        )}

        {error && (
          <div
            className="flex items-start gap-2.5 p-4 bg-red-50 border border-red-200 rounded-md text-sm text-red-800"
            role="alert"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Section 01: Route & Journey */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#111113]">
              <span className="font-mono text-[#8A6A2C] mr-1.5">01.</span>
              Trip Type &amp; Route
            </p>
            <div className="inline-flex flex-wrap gap-1 p-1 bg-[#F2EFE9] rounded-md">
              {JOURNEY_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setJourneyType(type)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                    journeyType === type
                      ? 'bg-[#111113] text-[#E5C989]'
                      : 'text-neutral-700 hover:text-[#111113]'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <PlaceAutocompleteInput
              id="bk-pickup"
              label="Pickup Location *"
              required
              value={pickupLocation}
              placeholder="Airport, Hotel, Railway Station, or Address"
              onChangeText={(txt) => {
                setPickupLocation(txt);
                setPickupCoords(null);
              }}
              onPlaceSelected={(place) => {
                setPickupLocation(place.address);
                setPickupCoords(place.location);
              }}
            />
            <PlaceAutocompleteInput
              id="bk-dest"
              label="Drop / Destination *"
              required
              value={destination}
              placeholder="City, Resort, Office, or Airport"
              onChangeText={(txt) => {
                setDestination(txt);
                setDestinationCoords(null);
              }}
              onPlaceSelected={(place) => {
                setDestination(place.address);
                setDestinationCoords(place.location);
              }}
            />
          </div>
        </div>

        {/* Section 02: Date, Time & Vehicle */}
        <div className="space-y-4 pt-5 border-t border-[#EFECE5]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#111113]">
              <span className="font-mono text-[#8A6A2C] mr-1.5">02.</span>
              Date, Passengers &amp; Vehicle
            </p>
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setPickupDate(today)}
                className={`px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                  pickupDate === today
                    ? 'bg-[#111113] text-white border-[#111113]'
                    : 'bg-[#FAF9F6] text-neutral-700 border-[#DDD7CB] hover:border-[#111113]'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setPickupDate(tomorrow)}
                className={`px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                  pickupDate === tomorrow
                    ? 'bg-[#111113] text-white border-[#111113]'
                    : 'bg-[#FAF9F6] text-neutral-700 border-[#DDD7CB] hover:border-[#111113]'
                }`}
              >
                Tomorrow
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="bk-date" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Pickup Date *
              </label>
              <input
                id="bk-date"
                type="date"
                required
                min={today}
                value={pickupDate}
                onChange={(e) => setPickupDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md text-[#111113] focus:outline-none focus:border-[#8A6A2C] focus:bg-white tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="bk-time" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Pickup Time *
              </label>
              <input
                id="bk-time"
                type="time"
                required
                value={pickupTime}
                onChange={(e) => setPickupTime(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md text-[#111113] focus:outline-none focus:border-[#8A6A2C] focus:bg-white tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="bk-return" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Return Date {journeyType === 'Round Trip' ? '*' : '(Optional)'}
              </label>
              <input
                id="bk-return"
                type="date"
                min={pickupDate || today}
                required={journeyType === 'Round Trip'}
                disabled={!showReturnDate}
                value={showReturnDate ? returnDate : ''}
                onChange={(e) => setReturnDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md text-[#111113] disabled:opacity-45 focus:outline-none focus:border-[#8A6A2C] focus:bg-white tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <span className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Passengers *
              </span>
              <div className="flex items-center justify-between bg-[#FAF9F6] border border-[#DDD7CB] rounded-md h-[42px] px-1.5">
                <button
                  type="button"
                  onClick={() => setPassengers((p) => Math.max(1, p - 1))}
                  aria-label="Decrease passengers"
                  className="w-8 h-8 inline-flex items-center justify-center rounded text-neutral-700 hover:bg-[#EFECE5] cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="font-mono text-sm font-semibold text-[#111113] tabular-nums">
                  {passengers}
                </span>
                <button
                  type="button"
                  onClick={() => setPassengers((p) => Math.min(40, p + 1))}
                  aria-label="Increase passengers"
                  className="w-8 h-8 inline-flex items-center justify-center rounded text-neutral-700 hover:bg-[#EFECE5] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="bk-vehicle" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Preferred Car / Fleet *
              </label>
              <select
                id="bk-vehicle"
                required
                value={vehiclePreference}
                onChange={(e) => setVehiclePreference(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md text-[#111113] focus:outline-none focus:border-[#8A6A2C] focus:bg-white"
              >
                {vehicleOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Section 03: Customer Contact Details */}
        <div className="space-y-4 pt-5 border-t border-[#EFECE5]">
          <p className="text-xs font-semibold text-[#111113]">
            <span className="font-mono text-[#8A6A2C] mr-1.5">03.</span>
            Your Contact Details (for Instant Auto-Reply)
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="bk-name" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Full Name *
              </label>
              <input
                id="bk-name"
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md text-[#111113] placeholder:text-neutral-400 focus:outline-none focus:border-[#8A6A2C] focus:bg-white transition-colors"
              />
            </div>
            <div>
              <label htmlFor="bk-phone" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Mobile / WhatsApp *
              </label>
              <input
                id="bk-phone"
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                maxLength={18}
                inputMode="tel"
                autoComplete="tel"
                placeholder="9096337434 or +91 90963 37434"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md text-[#111113] placeholder:text-neutral-400 focus:outline-none focus:border-[#8A6A2C] focus:bg-white transition-colors tabular-nums"
              />
              <p className="mt-1 text-[11px] text-neutral-500">Enter exactly 10 valid Indian mobile digits; +91 prefix is accepted.</p>
            </div>
            <div>
              <label htmlFor="bk-email" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Email Address *
              </label>
              <input
                id="bk-email"
                type="email"
                required
                maxLength={160}
                autoComplete="email"
                spellCheck={false}
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md text-[#111113] placeholder:text-neutral-400 focus:outline-none focus:border-[#8A6A2C] focus:bg-white transition-colors"
              />
            </div>
          </div>

          <div>
            <label htmlFor="bk-notes" className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Special Instructions (Optional)
            </label>
            <input
              id="bk-notes"
              type="text"
              value={additionalRequirements}
              onChange={(e) => setAdditionalRequirements(e.target.value)}
              placeholder="Flight number, extra luggage, child seat, or multiple stops..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md text-[#111113] placeholder:text-neutral-400 focus:outline-none focus:border-[#8A6A2C] focus:bg-white transition-colors"
            />
          </div>
        </div>
      </div>

      <div className="pt-4 border-t border-[#EFECE5] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs text-neutral-500 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#8A6A2C] shrink-0" />
            <span>Zero advance needed. Instant auto-reply &amp; WhatsApp confirmation.</span>
          </p>
          <p className="max-w-2xl text-[11px] leading-relaxed text-neutral-500">
            For My Dashboard, sign in or create an account with the same email used for this booking. Guest users can track with the Booking Reference ID and booking email or mobile.
          </p>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-2 px-7 py-3 text-sm font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] disabled:opacity-60 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{submitting ? 'Submitting Enquiry...' : 'Submit Booking Enquiry'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </form>
  );

  if (compact) {
    return formContent;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-7">{formContent}</div>
      <div className="lg:col-span-5">
        <RouteMapPreview
          pickupText={pickupLocation}
          pickupLocation={pickupCoords}
          destinationText={destination}
          destinationLocation={destinationCoords}
          journeyType={journeyType}
          selectedVehicle={selectedVehicleObj}
          onRouteComputed={setRouteSummary}
        />
      </div>
    </div>
  );
}
