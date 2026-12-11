import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  X,
  CheckCircle2,
  XCircle,
  Phone,
  Mail,
  MessageCircle,
  MessageSquare,
  AlertCircle,
  MapPin,
  Calendar,
  Car,
  UserCheck,
  Navigation,
  Bell,
  BellOff,
  Clock,
  Printer,
  Download,
} from 'lucide-react';
import {
  BOOKING_STATUSES,
  type Booking,
  type BookingStatus,
  type Driver,
  type Vehicle,
  type WebsiteSettings,
} from '../../types/index.ts';
import { apiRequest, buildSmsLink, buildWhatsAppLink } from '../../lib/api.ts';
import { StatusText } from '../StatusText.tsx';

interface AdminBookingInspectorProps {
  booking: Booking;
  vehicles: Vehicle[];
  drivers: Driver[];
  adminToken: string;
  brandName: string;
  settings: WebsiteSettings;
  onUpdated: (updated: Booking, message?: string) => void;
  onClose: () => void;
}

export function AdminBookingInspector({
  booking,
  vehicles,
  drivers,
  adminToken,
  brandName,
  settings,
  onUpdated,
  onClose,
}: AdminBookingInspectorProps) {
  const [status, setStatus] = useState<BookingStatus>(booking.bookingStatus);
  const [assignedVehicleId, setAssignedVehicleId] = useState<string>(
    booking.assignedVehicleId ? String(booking.assignedVehicleId) : ''
  );
  const [assignedDriverId, setAssignedDriverId] = useState<string>(
    booking.assignedDriverId ? String(booking.assignedDriverId) : ''
  );
  const [estimatedPrice, setEstimatedPrice] = useState<string>(
    booking.estimatedPrice !== null ? String(booking.estimatedPrice) : ''
  );
  const [adminNotes, setAdminNotes] = useState<string>(booking.adminNotes || '');
  const [rejectionReason, setRejectionReason] = useState<string>(booking.rejectionReason || '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remindersStopped, setRemindersStopped] = useState<boolean>(Boolean(booking.remindersStopped));
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderNotice, setReminderNotice] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  function handleVehicleChange(nextVehId: string) {
    setAssignedVehicleId(nextVehId);
    // Auto-calculate indicative fare if fare is empty and distanceKm is available
    if (nextVehId && !estimatedPrice && booking.distanceKm) {
      const veh = vehicles.find((v) => String(v.id) === nextVehId);
      if (veh) {
        const computed = Math.max(veh.baseFare, Math.round(booking.distanceKm * veh.ratePerKm));
        setEstimatedPrice(String(computed));
      }
    }
  }

  async function downloadInvoicePdf() {
    setError(null);
    try {
      const response = await fetch(`/api/invoices/${booking.id}/pdf`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({ error: 'Unable to download invoice.' }));
        throw new Error(payload.error || 'Unable to download invoice.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Nandini-Travel-Invoice-${booking.bookingId}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to download invoice.');
    }
  }

  function printBookingInvoice() {
    const escapeHtml = (value: unknown) =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    const price = estimatedPrice ? `INR ${Number(estimatedPrice).toLocaleString('en-IN')}` : 'To be confirmed';
    const issuedOn = new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeZone: 'Asia/Kolkata',
    }).format(new Date());
    const printWindow = window.open('', '_blank', 'width=900,height=700');
    if (!printWindow) {
      setError('Pop-up blocked. Allow pop-ups to print the invoice.');
      return;
    }
    const detailRows = [
      ['Journey type', booking.journeyType],
      ['Pickup', `${booking.pickupDate} at ${booking.pickupTime}`],
      ...(booking.returnDate ? [['Return date', booking.returnDate] as [string, string]] : []),
      ['Passengers', String(booking.passengers)],
      ['Requested vehicle', booking.vehiclePreference],
      ['Assigned vehicle', booking.assignedVehicleName || 'Not recorded'],
      ['Chauffeur', `${booking.assignedDriverName || 'Not recorded'}${booking.assignedDriverPhone ? ` · ${booking.assignedDriverPhone}` : ''}`],
      ...(booking.distanceKm ? [['Distance', `${booking.distanceKm} km`] as [string, string]] : []),
      ...(booking.durationText ? [['Estimated duration', booking.durationText] as [string, string]] : []),
      ...(booking.additionalRequirements ? [['Customer trip notes', booking.additionalRequirements] as [string, string]] : []),
    ];
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(booking.bookingId)} - Invoice</title>
      <style>*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#172033;margin:0;background:#f4f4f5}.page{max-width:820px;margin:32px auto;background:#fff;box-shadow:0 8px 30px #0001}.hero{background:#111827;color:#fff;padding:30px 36px}.eyebrow{color:#d6b66f;font-size:11px;font-weight:bold;letter-spacing:2px}.hero h1{margin:10px 0 5px;font-size:28px}.muted{color:#64748b;font-size:12px}.content{padding:30px 36px}.summary{display:flex;justify-content:space-between;gap:20px;padding:16px;background:#faf9f6;border:1px solid #e8e4da;border-radius:8px}.columns{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin:18px 0}.box{border:1px solid #e5e7eb;padding:18px;border-radius:8px}.box h2{font-size:13px;margin:0 0 12px;color:#8a6a2c;text-transform:uppercase;letter-spacing:.8px}.route{font-size:16px;font-weight:bold;line-height:1.6}.row{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid #eee;font-size:13px}.row span:first-child{color:#64748b}.row span:last-child{text-align:right;font-weight:600}.total{display:flex;justify-content:space-between;align-items:center;margin-top:18px;padding:20px;background:#111827;color:#fff;border-radius:8px;font-size:20px}.fine{margin-top:20px;padding:12px;background:#fff8e6;border:1px solid #f1dfb8;border-radius:6px;color:#775d2b;font-size:11px;line-height:1.6}.footer{margin-top:20px;color:#64748b;font-size:11px}@media(max-width:600px){.page{margin:0}.hero,.content{padding:22px}.columns{grid-template-columns:1fr}.summary{display:block}.total{font-size:17px}}@media print{body{background:#fff}.page{max-width:none;margin:0;box-shadow:none}.hero{-webkit-print-color-adjust:exact;print-color-adjust:exact}.total{background:#111827!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style>
      </head><body><main class="page"><header class="hero"><div class="eyebrow">TRIP COMPLETION INVOICE / FARE SUMMARY</div><h1>${escapeHtml(brandName)}</h1><div>${escapeHtml(settings.businessAddress)}</div><div>${escapeHtml(settings.contactPhone)} · ${escapeHtml(settings.contactEmail)}</div></header>
      <section class="content"><div class="summary"><div><div class="muted">INVOICE / BOOKING REFERENCE</div><strong>${escapeHtml(booking.bookingId)}</strong></div><div><div class="muted">ISSUED</div><strong>${escapeHtml(issuedOn)}</strong></div><div><div class="muted">BOOKING STATUS</div><strong>${escapeHtml(status)}</strong></div></div>
      <div class="columns"><section class="box"><h2>Customer</h2><strong>${escapeHtml(booking.customerName)}</strong><div class="row"><span>Phone</span><span>${escapeHtml(booking.customerPhone)}</span></div><div class="row"><span>Email</span><span>${escapeHtml(booking.customerEmail)}</span></div></section>
      <section class="box"><h2>Route</h2><div class="route">${escapeHtml(booking.pickupLocation)}<br>↓<br>${escapeHtml(booking.destination)}</div></section></div>
      <section class="box"><h2>Trip & vehicle details</h2>${detailRows.map(([label, value]) => `<div class="row"><span>${escapeHtml(label)}</span><span>${escapeHtml(value)}</span></div>`).join('')}</section>
      <div class="total"><span>Fare summary</span><strong>${escapeHtml(price)}</strong></div>
      <div class="fine"><strong>Payment status:</strong> Not recorded in the booking system.<br>This is a trip fare summary, not a GST tax invoice. GST/tax and payment processing are not configured.</div>
      <div class="footer">For trip support, contact ${escapeHtml(settings.contactPhone)} or ${escapeHtml(settings.contactEmail)}.</div></section></main><script>window.onload=()=>window.print()<\\/script></body></html>`);
    printWindow.document.close();
  }

  async function saveChanges(overrideStatus?: BookingStatus) {
    setError(null);
    const nextStatus = overrideStatus || status;
    if (nextStatus === 'Completed' && (!estimatedPrice || Number(estimatedPrice) <= 0)) {
      setError('Enter a final fare greater than INR 0 before marking this booking as Completed.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest<{
        booking: Booking;
        invoiceDelivery?: {
          email: { status: 'sent' | 'not_configured' | 'failed'; note: string };
          whatsapp: { status: 'sent' | 'not_configured' | 'failed'; note: string };
        };
      }>(`/api/admin/bookings/${booking.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: {
          bookingStatus: nextStatus,
          assignedVehicleId: assignedVehicleId ? Number(assignedVehicleId) : null,
          assignedDriverId: assignedDriverId ? Number(assignedDriverId) : null,
          estimatedPrice: estimatedPrice !== '' ? Number(estimatedPrice) : null,
          adminNotes: adminNotes.trim() || null,
          rejectionReason: nextStatus === 'Rejected' ? rejectionReason.trim() || null : null,
        },
      });
      setStatus(res.booking.bookingStatus);
      const invoiceMessage = res.invoiceDelivery
        ? `Completion invoice — Email: ${res.invoiceDelivery.email.status}; WhatsApp: ${res.invoiceDelivery.whatsapp.status}.`
        : undefined;
      onUpdated(
        res.booking,
        invoiceMessage || `Booking ${res.booking.bookingId} updated to ${res.booking.bookingStatus}.`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to update booking.');
    } finally {
      setSaving(false);
    }
  }

  async function handleReminderChoice(choice: 'remind_later' | 'dont_remind') {
    setReminderBusy(true);
    setReminderNotice(null);
    setError(null);
    try {
      const res = await apiRequest<{ summary: string }>(`/api/admin/reminders/${booking.id}/respond`, {
        method: 'POST',
        token: adminToken,
        body: { choice },
      });
      setRemindersStopped(choice === 'dont_remind');
      setReminderNotice(res.summary);
    } catch (err: any) {
      setError(err?.message || 'Unable to update reminder preference.');
    } finally {
      setReminderBusy(false);
    }
  }

  const requestedVehicle = booking.vehiclePreference.trim().toLowerCase();
  const matchingAvailableVehicles = vehicles.filter((vehicle) => {
    if (!vehicle.isAvailable) return false;
    return [
      vehicle.name,
      `${vehicle.name} (${vehicle.categoryName})`,
      vehicle.categoryName,
    ].some((option) => option.toLowerCase() === requestedVehicle);
  });
  const assignedVehicleObj = vehicles.find((v) => String(v.id) === assignedVehicleId);
  const currentVehicleMatchesRequest = matchingAvailableVehicles.some(
    (vehicle) => String(vehicle.id) === assignedVehicleId
  );
  const assignedDriverObj = drivers.find((d) => String(d.id) === assignedDriverId);

  const customerReplyMsg = [
    `Namaste ${booking.customerName}, update from ${brandName} regarding booking ${booking.bookingId}.`,
    `Status: ${status}`,
    `Route: ${booking.pickupLocation} to ${booking.destination} on ${booking.pickupDate} at ${booking.pickupTime}.`,
    assignedVehicleObj ? `Vehicle: ${assignedVehicleObj.name} (${assignedVehicleObj.model})` : '',
    assignedDriverObj ? `Chauffeur: ${assignedDriverObj.fullName} (${assignedDriverObj.phone})` : '',
    estimatedPrice ? `Estimated Fare: INR ${Number(estimatedPrice).toLocaleString('en-IN')}` : '',
    status === 'Rejected' && rejectionReason ? `Reason: ${rejectionReason}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  // Contextual next workflow action
  const nextStepAction: { label: string; next: BookingStatus } | null =
    booking.bookingStatus === 'Accepted'
      ? { label: 'Mark Confirmed', next: 'Confirmed' }
      : booking.bookingStatus === 'Confirmed'
      ? { label: 'Start Trip (In Progress)', next: 'In Progress' }
      : booking.bookingStatus === 'In Progress'
      ? { label: 'Mark Completed', next: 'Completed' }
      : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#09090B]/70 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inspector-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="bg-white border-l border-[#E6E2D8] w-full max-w-2xl h-full flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Obsidian Drawer Header */}
        <div className="px-6 py-5 bg-[#09090B] text-white flex items-center justify-between gap-4 shrink-0 border-b border-[#242429]">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-[#C6A15B]">
              Dispatch Inspector
            </p>
            <div className="flex items-center gap-3 mt-1">
              <h2 id="inspector-title" className="font-mono text-xl font-semibold tabular-nums">
                {booking.bookingId}
              </h2>
              <StatusText status={booking.bookingStatus} />
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 inline-flex items-center justify-center rounded-md text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close booking inspector"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6 text-sm">
          {error && (
            <div className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-800" role="alert">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Quick Decision & Progression Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-[#EFECE5]">
            <div>
              <p className="text-xs font-semibold text-[#111113]">Quick Dispatch Action</p>
              <p className="text-xs text-neutral-500 mt-0.5">
                Updates booking status, syncs to Strapi, and dispatches customer alerts.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(booking.bookingStatus === 'New Enquiry' || booking.bookingStatus === 'Pending') && (
                <>
                  <button
                    type="button"
                    disabled={saving || (status === 'Completed' && (!estimatedPrice || Number(estimatedPrice) <= 0))}
                    onClick={() => void saveChanges('Accepted')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Accept Booking</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void saveChanges('Rejected')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Reject</span>
                  </button>
                </>
              )}
              {nextStepAction && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveChanges(nextStepAction.next)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{nextStepAction.label}</span>
                </button>
              )}
            </div>
          </div>

          {/* WhatsApp Pickup Reminder Controls (1 hr · 30 min · 15 min · 5 min) */}
          <div className="p-4 bg-[#FAF9F6] border border-[#E6E2D8] rounded-md space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {remindersStopped ? (
                  <BellOff className="w-4 h-4 text-emerald-700 shrink-0" />
                ) : (
                  <Bell className="w-4 h-4 text-[#8A6A2C] shrink-0" />
                )}
                <div>
                  <p className="text-xs font-semibold text-[#111113]">
                    WhatsApp Pickup Reminders (1 hr · 30 min · 15 min · 5 min)
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    {remindersStopped
                      ? "Stopped — Admin chose Don't Remind Me. No further reminders will be sent."
                      : 'Active — Admin will be alerted at 1 hr, 30 min, 15 min, and 5 min before pickup.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={reminderBusy}
                  onClick={() => void handleReminderChoice('remind_later')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#111113] bg-white border border-[#DDD7CB] hover:border-[#111113] rounded cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Clock className="w-3 h-3 text-[#8A6A2C]" />
                  <span>Remind Me Later</span>
                </button>
                <button
                  type="button"
                  disabled={reminderBusy || remindersStopped}
                  onClick={() => void handleReminderChoice('dont_remind')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] disabled:opacity-50 rounded cursor-pointer whitespace-nowrap"
                >
                  <BellOff className="w-3 h-3" />
                  <span>{remindersStopped ? 'Stopped' : "Don't Remind Me"}</span>
                </button>
              </div>
            </div>
            {reminderNotice && (
              <p className="text-[11px] font-medium text-emerald-700">{reminderNotice}</p>
            )}
          </div>

          {/* Customer & Route Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-6 border-b border-[#EFECE5]">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-neutral-500">Customer Contact</p>
              <p className="font-semibold text-[#111113] text-base">{booking.customerName}</p>
              <p className="text-xs text-neutral-700 tabular-nums">{booking.customerPhone}</p>
              <p className="text-xs text-neutral-700 break-all">{booking.customerEmail}</p>
              <div className="flex flex-wrap gap-2 pt-2">
                <a
                  href={`tel:${booking.customerPhone.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111113] bg-[#FAF9F6] border border-[#DDD7CB] hover:border-[#111113] rounded transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 text-[#8A6A2C]" />
                  <span>Call</span>
                </a>
                <a
                  href={buildWhatsAppLink(booking.customerPhone, customerReplyMsg)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111113] bg-[#FAF9F6] border border-[#DDD7CB] hover:border-[#111113] rounded transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#8A6A2C]" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href={buildSmsLink(booking.customerPhone, customerReplyMsg)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111113] bg-[#FAF9F6] border border-[#DDD7CB] hover:border-[#111113] rounded transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#8A6A2C]" />
                  <span>SMS</span>
                </a>
                <a
                  href={`mailto:${booking.customerEmail}?subject=${encodeURIComponent(`Booking ${booking.bookingId} — ${brandName}`)}&body=${encodeURIComponent(customerReplyMsg)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111113] bg-[#FAF9F6] border border-[#DDD7CB] hover:border-[#111113] rounded transition-colors"
                >
                  <Mail className="w-3.5 h-3.5 text-[#8A6A2C]" />
                  <span>Email</span>
                </a>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-neutral-500">Trip Details</p>
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#8A6A2C] shrink-0 mt-0.5" />
                <p className="font-semibold text-[#111113] leading-snug">
                  {booking.pickupLocation} &rarr; {booking.destination}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-neutral-700 tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                <span>
                  {booking.journeyType} · {booking.pickupDate} at {booking.pickupTime}
                  {booking.returnDate ? ` (Return ${booking.returnDate})` : ''}
                </span>
              </div>
              <p className="text-xs text-neutral-700 tabular-nums">
                {booking.passengers} Passengers · Requested: <strong>{booking.vehiclePreference}</strong>
              </p>
              {(booking.distanceKm || booking.durationText) && (
                <div className="flex items-center gap-1.5 text-xs text-[#8A6A2C] font-mono tabular-nums">
                  <Navigation className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {booking.distanceKm ? `${booking.distanceKm} km` : ''}
                    {booking.distanceKm && booking.durationText ? ' · ' : ''}
                    {booking.durationText || ''}
                  </span>
                </div>
              )}
              {booking.additionalRequirements && (
                <p className="text-xs text-neutral-600 pt-1">
                  <strong className="text-neutral-800">Customer Note:</strong> {booking.additionalRequirements}
                </p>
              )}
            </div>
          </div>

          {/* Invoice preview and completion delivery */}
          <section className="overflow-hidden rounded-xl border border-[#E6E2D8] bg-[#FAF9F6]">
            <div className="flex items-start justify-between gap-4 border-b border-[#E6E2D8] px-5 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8A6A2C]">
                  Trip invoice summary
                </p>
                <p className="mt-1 font-mono text-sm font-bold text-[#111113]">{booking.bookingId}</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-neutral-500">Fare summary</p>
                <p className="font-mono text-lg font-bold text-[#111113]">
                  {estimatedPrice ? `₹${Number(estimatedPrice).toLocaleString('en-IN')}` : 'Fare not set'}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-px bg-[#E6E2D8]">
              <div className="bg-white px-5 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Customer</p>
                <p className="mt-1 text-xs font-semibold text-[#111113]">{booking.customerName}</p>
                <p className="mt-0.5 break-all text-[11px] text-neutral-600">{booking.customerEmail}</p>
              </div>
              <div className="bg-white px-5 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Route & schedule</p>
                <p className="mt-1 text-xs font-semibold text-[#111113]">{booking.pickupLocation} → {booking.destination}</p>
                <p className="mt-0.5 text-[11px] text-neutral-600">{booking.pickupDate} · {booking.pickupTime} · {booking.passengers} passenger(s)</p>
              </div>
            </div>
            <p className="px-5 py-3 text-[11px] leading-relaxed text-neutral-600">
              Status <strong>{booking.bookingStatus}</strong>
              {booking.bookingStatus === 'Completed'
                ? ' · Completion invoice email and WhatsApp dispatch has been attempted. Check the Notifications log for delivery results.'
                : ' · Mark the trip Completed to automatically send the fare summary to the customer by email and WhatsApp.'}
              {' '}This is not a GST tax invoice; payment and tax details are not recorded yet.
            </p>
          </section>

          {/* Dispatch Assignment Form */}
          <div className="space-y-4">
            <p className="text-xs font-semibold text-[#111113]">Assignment, Fare &amp; Status</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="insp-status" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Booking Status
                </label>
                <select
                  id="insp-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as BookingStatus)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
                >
                  {BOOKING_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="insp-fare" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Quoted / Estimated Fare (INR)
                </label>
                <input
                  id="insp-fare"
                  type="number"
                  min={1}
                  step={1}
                  required={status === 'Completed'}
                  value={estimatedPrice}
                  onChange={(e) => setEstimatedPrice(e.target.value)}
                  placeholder="e.g. 6500"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md tabular-nums focus:outline-none focus:border-[#8A6A2C]"
                />
                {status === 'Completed' && (!estimatedPrice || Number(estimatedPrice) <= 0) && (
                  <p className="mt-1.5 text-[11px] font-semibold text-red-700">
                    A final fare is required before completion.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="insp-veh" className="flex items-center gap-1.5 text-xs font-semibold text-neutral-700 mb-1.5">
                  <Car className="w-3.5 h-3.5 text-[#8A6A2C]" />
                  <span>Assign Customer-Requested Vehicle</span>
                </label>
                <select
                  id="insp-veh"
                  value={assignedVehicleId}
                  onChange={(e) => handleVehicleChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
                >
                  <option value="">Unassigned</option>
                  {assignedVehicleObj && !currentVehicleMatchesRequest && (
                    <option value={assignedVehicleObj.id} disabled>
                      {assignedVehicleObj.name} — existing assignment (does not match request)
                    </option>
                  )}
                  {matchingAvailableVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} — {v.model} ({v.seatingCapacity} Seats · ₹{v.ratePerKm}/km)
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] leading-relaxed text-neutral-500">
                  Customer requested: <strong>{booking.vehiclePreference}</strong>. Only available vehicles in that exact model/category can be assigned.
                </p>
                {matchingAvailableVehicles.length === 0 && (
                  <p className="mt-1 text-[11px] font-medium text-amber-700">
                    No available fleet vehicle matches this request. Contact the customer before offering a different vehicle.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="insp-drv" className="flex items-center gap-1.5 text-xs font-semibold text-neutral-700 mb-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#8A6A2C]" />
                  <span>Assign Chauffeur</span>
                </label>
                <select
                  id="insp-drv"
                  value={assignedDriverId}
                  onChange={(e) => setAssignedDriverId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
                >
                  <option value="">Unassigned</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName} ({d.status}) — {d.phone}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="insp-rej" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Rejection Reason (Visible to customer if status is Rejected)
              </label>
              <input
                id="insp-rej"
                type="text"
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Optional: e.g. Requested vehicle unavailable on selected date"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
              />
            </div>

            <div>
              <label htmlFor="insp-notes" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Internal Admin Notes (Private — never shown to customer)
              </label>
              <textarea
                id="insp-notes"
                rows={3}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="Highway toll estimate, VIP preferences, flight landing buffer, payment terms..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
              />
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-6 py-4 bg-[#FAF9F6] border-t border-[#E6E2D8] flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-neutral-500 tabular-nums">
            Created {booking.createdAt}
          </span>
          <div className="flex items-center gap-3">
            {booking.bookingStatus === 'Completed' && estimatedPrice && Number(estimatedPrice) > 0 && (
              <button
                type="button"
                onClick={() => void downloadInvoicePdf()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#124ea2] border border-[#124ea2] rounded-md hover:bg-[#0d3d82] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download PDF
              </button>
            )}
            <button
              type="button"
              onClick={printBookingInvoice}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-neutral-700 border border-[#DDD7CB] rounded-md hover:border-[#111113] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Invoice
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-semibold text-neutral-700 border border-[#DDD7CB] rounded-md hover:border-[#111113] cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveChanges()}
              className="px-5 py-2.5 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] disabled:opacity-60 rounded-md cursor-pointer whitespace-nowrap"
            >
              {saving ? 'Saving Changes...' : 'Save & Notify Customer'}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
