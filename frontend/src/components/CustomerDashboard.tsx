import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard,
  PlusCircle,
  User,
  Headphones,
  LogOut,
  ArrowLeft,
  RefreshCw,
  MessageCircle,
  Phone,
  Mail,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Menu,
  X,
  Search,
  Car,
  RotateCcw,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  apiRequest,
  buildWhatsAppLink,
  formatBookingTimestamp,
  normalizeIndianMobileNumber,
} from '../lib/api.ts';
import type { Booking, CustomerUser, JourneyType, Vehicle, WebsiteSettings } from '../types/index.ts';
import { StatusText } from './StatusText.tsx';
import { QuickBookingForm } from './QuickBookingForm.tsx';
import { PlaceAutocompleteInput } from './maps/PlaceAutocompleteInput.tsx';

interface CustomerDashboardProps {
  vehicles: Vehicle[];
  settings: WebsiteSettings;
  onBackToHome: () => void;
}

type CustomerTab = 'bookings' | 'new-booking' | 'profile' | 'support';
type StatusBucket = 'All' | 'Pending' | 'Accepted' | 'Rejected' | 'Completed' | 'Cancelled';

const JOURNEY_STEPS = [
  { key: 'New Enquiry', label: 'Enquiry Received' },
  { key: 'Accepted', label: 'Accepted' },
  { key: 'Confirmed', label: 'Confirmed' },
  { key: 'In Progress', label: 'On Trip' },
  { key: 'Completed', label: 'Completed' },
] as const;

function getStepIndex(status: Booking['bookingStatus']): number {
  switch (status) {
    case 'New Enquiry':
    case 'Pending':
      return 0;
    case 'Accepted':
      return 1;
    case 'Confirmed':
      return 2;
    case 'In Progress':
      return 3;
    case 'Completed':
      return 4;
    default:
      return -1;
  }
}

export function CustomerDashboard({ vehicles, settings, onBackToHome }: CustomerDashboardProps) {
  const { customer, customerToken, updateCustomerUser, logoutCustomer } = useAuth();

  const [activeTab, setActiveTab] = useState<CustomerTab>('bookings');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bucket, setBucket] = useState<StatusBucket>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [rebookPrefill, setRebookPrefill] = useState<{
    vehicle: string;
    journeyType: JourneyType;
    pickup: string;
    destination: string;
  } | null>(null);

  const [profileForm, setProfileForm] = useState({
    fullName: customer?.fullName || '',
    email: customer?.email || '',
    phone: customer?.phone || '',
    address: customer?.address || '',
    city: customer?.city || '',
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => setToast(msg), []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!selectedBooking) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedBooking(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedBooking]);

  const fetchBookings = useCallback(async () => {
    if (!customerToken) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ bookings: Booking[] }>('/api/customer/bookings', {
        token: customerToken,
      });
      setBookings(res.bookings);
      setSelectedBooking((prev) => (prev ? res.bookings.find((b) => b.id === prev.id) || null : null));
    } catch (err: any) {
      setError(err?.message || 'Unable to load your booking history.');
    } finally {
      setLoading(false);
    }
  }, [customerToken]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  const counts = useMemo(
    () => ({
      All: bookings.length,
      Pending: bookings.filter((b) => b.bookingStatus === 'New Enquiry' || b.bookingStatus === 'Pending').length,
      Accepted: bookings.filter((b) => ['Accepted', 'Confirmed', 'In Progress'].includes(b.bookingStatus)).length,
      Rejected: bookings.filter((b) => b.bookingStatus === 'Rejected').length,
      Completed: bookings.filter((b) => b.bookingStatus === 'Completed').length,
      Cancelled: bookings.filter((b) => b.bookingStatus === 'Cancelled').length,
    }),
    [bookings]
  );

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      const matchesBucket =
        bucket === 'All'
          ? true
          : bucket === 'Pending'
          ? b.bookingStatus === 'New Enquiry' || b.bookingStatus === 'Pending'
          : bucket === 'Accepted'
          ? ['Accepted', 'Confirmed', 'In Progress'].includes(b.bookingStatus)
          : b.bookingStatus === bucket;
      if (!matchesBucket) return false;
      if (!q) return true;
      return (
        b.bookingId.toLowerCase().includes(q) ||
        b.pickupLocation.toLowerCase().includes(q) ||
        b.destination.toLowerCase().includes(q) ||
        (b.assignedVehicleName || b.vehiclePreference).toLowerCase().includes(q)
      );
    });
  }, [bookings, bucket, searchQuery]);

  const resolveVehicleForBooking = useCallback(
    (b: Booking): Vehicle | undefined => {
      if (b.assignedVehicleId) {
        const exact = vehicles.find((v) => v.id === b.assignedVehicleId);
        if (exact) return exact;
      }
      const pref = (b.assignedVehicleName || b.vehiclePreference || '').toLowerCase();
      return vehicles.find(
        (v) =>
          pref.includes(v.name.toLowerCase()) ||
          pref.includes(v.categoryName.toLowerCase())
      );
    },
    [vehicles]
  );

  const nextActiveTrip = useMemo(() => {
    const activeStatuses = new Set(['In Progress', 'Confirmed', 'Accepted', 'Pending', 'New Enquiry']);
    const candidates = bookings.filter((b) => activeStatuses.has(b.bookingStatus));
    if (candidates.length === 0) return null;
    return [...candidates].sort((a, b) => {
      const da = `${a.pickupDate}T${a.pickupTime || '00:00'}`;
      const db = `${b.pickupDate}T${b.pickupTime || '00:00'}`;
      return da.localeCompare(db);
    })[0];
  }, [bookings]);

  async function handleCancelBooking(id: number) {
    if (!customerToken) return;
    setCancellingId(id);
    setError(null);
    try {
      const res = await apiRequest<{ booking: Booking }>(`/api/customer/bookings/${id}/cancel`, {
        method: 'PATCH',
        token: customerToken,
      });
      setBookings((prev) => prev.map((b) => (b.id === id ? res.booking : b)));
      if (selectedBooking?.id === id) setSelectedBooking(res.booking);
      showToast(`Booking ${res.booking.bookingId} has been cancelled.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to cancel booking.');
    } finally {
      setCancellingId(null);
    }
  }

  function handleRebook(b: Booking) {
    setRebookPrefill({
      vehicle: b.assignedVehicleName || b.vehiclePreference,
      journeyType: b.journeyType,
      pickup: b.pickupLocation,
      destination: b.destination,
    });
    setSelectedBooking(null);
    setActiveTab('new-booking');
    showToast('Previous route prefilled — choose your new date & time.');
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!customerToken) return;
    setProfileSaving(true);
    setProfileError(null);
    setProfileMessage(null);
    const phone = normalizeIndianMobileNumber(profileForm.phone);
    if (!phone) {
      setProfileError('Enter a valid 10-digit Indian mobile number (starting with 6, 7, 8, or 9).');
      setProfileSaving(false);
      return;
    }
    try {
      const res = await apiRequest<{ user: CustomerUser }>('/api/auth/profile', {
        method: 'PATCH',
        token: customerToken,
        body: { ...profileForm, phone },
      });
      updateCustomerUser(res.user);
      setProfileMessage('Profile settings updated successfully.');
      showToast('Your profile has been saved.');
    } catch (err: any) {
      setProfileError(err?.message || 'Failed to update profile.');
    } finally {
      setProfileSaving(false);
    }
  }

  if (!customer) return null;

  const navItems: { id: CustomerTab; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: 'bookings', label: 'My Booking Requests', icon: LayoutDashboard, count: counts.All },
    { id: 'new-booking', label: 'Book a New Ride', icon: PlusCircle },
    { id: 'profile', label: 'Profile Settings', icon: User },
    { id: 'support', label: 'Concierge Support', icon: Headphones },
  ];

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full">
      <div className="overflow-y-auto obsidian-scroll">
        <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBackToHome}
            className="flex items-center gap-3 text-left cursor-pointer group min-w-0"
          >
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#FFC300] to-[#F48C06] flex items-center justify-center text-xs font-extrabold tracking-wider text-white shrink-0 shadow-sm"
            >
              NT
            </span>
            <div className="min-w-0">
              <p className="text-base font-extrabold tracking-tight text-white truncate">
                {settings.brandName}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FFB703]">
                Customer Portal
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Close portal menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="p-3.5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`relative w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-[13px] font-semibold rounded-xl transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-800/90 text-[#FFD166]'
                    : 'text-slate-300 hover:bg-slate-800/50 hover:text-white'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-[#FFB703]"
                  />
                )}
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FFB703]' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span className={`font-mono text-[11px] tabular-nums ${active ? 'text-[#FFB703]' : 'text-slate-500'}`}>
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-3.5 border-t border-slate-800 space-y-1.5 shrink-0">
        <div className="px-3 py-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60 mb-1">
          <p className="text-xs font-bold text-white truncate">{customer.fullName}</p>
          <p className="text-[11px] font-mono text-slate-400 truncate">@{customer.username}</p>
        </div>
        <button
          type="button"
          onClick={onBackToHome}
          className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-neutral-300 hover:text-white rounded-md hover:bg-[#121215] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>Back to Website</span>
        </button>
        <button
          type="button"
          onClick={async () => {
            await logoutCustomer();
            onBackToHome();
          }}
          className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-neutral-400 hover:text-red-400 rounded-md hover:bg-[#121215] transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  const selectedVehicle = selectedBooking ? resolveVehicleForBooking(selectedBooking) : undefined;
  const selectedStepIdx = selectedBooking ? getStepIndex(selectedBooking.bookingStatus) : -1;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:block lg:w-[264px] lg:sticky lg:top-0 lg:h-screen bg-[#0F172A] text-white shrink-0 border-r border-slate-800">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 lg:hidden bg-[#0F172A]/70 backdrop-blur-[2px] flex"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setMobileMenuOpen(false);
            }}
          >
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="w-[272px] max-w-[85vw] h-full bg-[#0F172A] text-white border-r border-slate-800 shadow-2xl"
            >
              {sidebarContent}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-4 sm:px-6 lg:px-10 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1 text-[#111827] hover:bg-slate-100 rounded-lg border border-slate-200 cursor-pointer"
              aria-label="Open customer menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-400 truncate">
                {settings.brandName} <span className="mx-1 text-slate-300">/</span> Customer Portal
              </p>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#111827] truncate leading-tight">
                Welcome, {customer.fullName}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={async () => {
                await fetchBookings();
                showToast('Latest booking statuses synced.');
              }}
              disabled={loading}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:border-slate-400 rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRebookPrefill(null);
                setActiveTab('new-booking');
              }}
              className="btn-amber-pill inline-flex items-center gap-1.5 h-9 px-4 sm:px-5 text-xs font-bold rounded-full cursor-pointer whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Book a Ride</span>
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-10 max-w-6xl w-full space-y-6">
          {error && (
            <div className="flex items-start gap-2.5 p-4 bg-red-50 border border-red-200 rounded-md text-sm text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {activeTab === 'bookings' && (
            <>
              {/* Active / Upcoming Journey Spotlight */}
              {nextActiveTrip && (() => {
                const spotlightCar = resolveVehicleForBooking(nextActiveTrip);
                return (
                  <div className="bg-[#09090B] text-white border border-[#24242C] rounded-xl overflow-hidden shadow-md shadow-black/15">
                    <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                      <div className="flex items-start gap-4 min-w-0">
                        <div className="w-24 h-16 rounded-lg overflow-hidden border border-[#2C2C34] bg-[#141419] shrink-0 hidden sm:flex items-center justify-center">
                          {spotlightCar?.imageUrl ? (
                            <img
                              src={spotlightCar.imageUrl}
                              alt={spotlightCar.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Car className="w-5 h-5 text-[#C6A15B]" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-semibold uppercase tracking-[0.16em] text-[#C6A15B]">
                              Next Scheduled Journey
                            </span>
                            <span className="text-neutral-600" aria-hidden="true">·</span>
                            <span className="font-mono text-neutral-300 tabular-nums">{nextActiveTrip.bookingId}</span>
                            <span className="text-neutral-600" aria-hidden="true">·</span>
                            <span className="font-semibold text-[#E5C989]">{nextActiveTrip.bookingStatus}</span>
                          </div>
                          <p className="font-serif-display text-xl sm:text-2xl font-semibold text-white leading-snug">
                            {nextActiveTrip.pickupLocation} &rarr; {nextActiveTrip.destination}
                          </p>
                          <p className="text-xs text-neutral-400 tabular-nums">
                            {nextActiveTrip.pickupDate} at {nextActiveTrip.pickupTime} · {nextActiveTrip.assignedVehicleName || nextActiveTrip.vehiclePreference}
                            {nextActiveTrip.assignedDriverName ? ` · Chauffeur: ${nextActiveTrip.assignedDriverName}` : ''}
                            {nextActiveTrip.estimatedPrice ? ` · ₹${nextActiveTrip.estimatedPrice.toLocaleString('en-IN')}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        {nextActiveTrip.assignedDriverPhone && (
                          <a
                            href={`tel:${nextActiveTrip.assignedDriverPhone.replace(/\s+/g, '')}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-neutral-200 border border-[#32323C] hover:border-[#C6A15B] hover:text-white rounded-md transition-colors whitespace-nowrap"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#C6A15B]" />
                            <span>Call Chauffeur</span>
                          </a>
                        )}
                        <a
                          href={buildWhatsAppLink(
                            settings.whatsappNumber,
                            `Hello ${settings.brandName}, checking on my upcoming trip ${nextActiveTrip.bookingId} (${nextActiveTrip.pickupLocation} to ${nextActiveTrip.destination} on ${nextActiveTrip.pickupDate}).`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-neutral-200 border border-[#32323C] hover:border-white rounded-md transition-colors whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-[#C6A15B]" />
                          <span>WhatsApp Desk</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => setSelectedBooking(nextActiveTrip)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <span>Track Live Status</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Clickable KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px bg-[#E6E2D8] border border-[#E6E2D8] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(9,9,11,0.04)]">
                {(
                  [
                    { bucket: 'All' as StatusBucket, label: 'All Trips', value: counts.All },
                    { bucket: 'Pending' as StatusBucket, label: 'Pending Review', value: counts.Pending, accent: counts.Pending > 0 },
                    { bucket: 'Accepted' as StatusBucket, label: 'Confirmed / Active', value: counts.Accepted },
                    { bucket: 'Completed' as StatusBucket, label: 'Completed', value: counts.Completed },
                    { bucket: 'Cancelled' as StatusBucket, label: 'Cancelled', value: counts.Cancelled },
                    { bucket: 'Rejected' as StatusBucket, label: 'Declined', value: counts.Rejected },
                  ]
                ).map((kpi) => {
                  const active = bucket === kpi.bucket;
                  return (
                    <button
                      key={kpi.bucket}
                      type="button"
                      onClick={() => setBucket(kpi.bucket)}
                      className={`bg-white hover:bg-[#FAF9F6] p-4 text-left transition-colors cursor-pointer relative ${
                        active ? 'bg-[#FAF9F6]' : ''
                      }`}
                    >
                      {active && <span className="absolute inset-x-0 top-0 h-0.5 bg-[#C6A15B]" />}
                      <p className="text-[11px] font-medium text-neutral-500 truncate">{kpi.label}</p>
                      <p
                        className={`font-mono text-2xl font-semibold mt-1 tabular-nums ${
                          kpi.accent ? 'text-[#8A6A2C]' : 'text-[#111113]'
                        }`}
                      >
                        {kpi.value}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Search & Segmented Status Filter */}
              <div className="surface-card rounded-xl overflow-hidden">
                <div className="px-4 pt-2.5 border-b border-[#EFECE5] flex items-center gap-1 overflow-x-auto">
                  {(['All', 'Pending', 'Accepted', 'Completed', 'Cancelled', 'Rejected'] as StatusBucket[]).map((tab) => {
                    const active = bucket === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setBucket(tab)}
                        className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-[#C6A15B] text-[#111113]'
                            : 'border-transparent text-neutral-500 hover:text-[#111113]'
                        }`}
                      >
                        {tab} <span className="font-mono text-[11px] text-neutral-400 ml-0.5">{counts[tab]}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="p-3.5 flex items-center gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search by Booking ID, pickup city, destination, or car..."
                      className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:bg-white focus:border-[#8A6A2C] focus:ring-2 focus:ring-[#C6A15B]/25"
                    />
                  </div>
                  {(searchQuery || bucket !== 'All') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setBucket('All');
                      }}
                      className="px-3 py-2 text-xs font-semibold text-neutral-600 hover:text-[#111113] border border-[#E6E2D8] rounded-md cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {/* Bookings List */}
              {loading && bookings.length === 0 ? (
                <div className="bg-white border border-[#E6E2D8] rounded-lg divide-y divide-[#EFECE5]">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="p-5 flex items-center gap-4 animate-pulse">
                      <div className="w-16 h-12 rounded bg-[#EFECE5] shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-48 bg-[#EFECE5] rounded" />
                        <div className="h-3 w-32 bg-[#F5F2EB] rounded" />
                      </div>
                      <div className="h-7 w-24 bg-[#EFECE5] rounded" />
                    </div>
                  ))}
                </div>
              ) : filteredBookings.length === 0 ? (
                <div className="bg-white border border-[#E6E2D8] rounded-lg p-12 text-center space-y-4">
                  <p className="font-serif-display text-2xl font-semibold text-[#111113]">
                    No booking enquiries in this view
                  </p>
                  <p className="text-sm text-neutral-600 max-w-md mx-auto">
                    {searchQuery || bucket !== 'All'
                      ? 'Try clearing your active filter or search term to view all trips.'
                      : 'Submit a booking enquiry for airport transfers, city disposal, or outstation travel to track live dispatch updates here.'}
                  </p>
                  <div className="flex items-center justify-center gap-3 pt-1">
                    {(searchQuery || bucket !== 'All') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setBucket('All');
                        }}
                        className="px-4 py-2 text-xs font-semibold text-[#111113] border border-[#DDD7CB] hover:border-[#111113] rounded-md cursor-pointer"
                      >
                        Show All Trips
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setRebookPrefill(null);
                        setActiveTab('new-booking');
                      }}
                      className="px-5 py-2.5 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] rounded-md cursor-pointer"
                    >
                      Book Your Next Ride
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-[#E6E2D8] rounded-lg divide-y divide-[#EFECE5]">
                  {filteredBookings.map((b) => {
                    const matchedCar = resolveVehicleForBooking(b);
                    const canCancel = ['New Enquiry', 'Pending', 'Accepted'].includes(b.bookingStatus);
                    return (
                      <div
                        key={b.id}
                        className="p-4 sm:p-5 hover:bg-[#FAF9F6]/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-4 min-w-0">
                          <div className="w-20 h-14 rounded-md overflow-hidden border border-[#E6E2D8] bg-[#121215] shrink-0 hidden sm:flex items-center justify-center">
                            {matchedCar?.imageUrl ? (
                              <img
                                src={matchedCar.imageUrl}
                                alt={matchedCar.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Car className="w-5 h-5 text-[#C6A15B]" />
                            )}
                          </div>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                              <button
                                type="button"
                                onClick={() => setSelectedBooking(b)}
                                className="font-mono text-xs font-semibold text-[#111113] hover:text-[#8A6A2C] tabular-nums cursor-pointer"
                              >
                                {b.bookingId}
                              </button>
                              <span className="text-neutral-300" aria-hidden="true">·</span>
                              <StatusText status={b.bookingStatus} />
                            </div>
                            <p className="text-sm sm:text-base font-semibold text-[#111113] leading-snug">
                              {b.pickupLocation} &rarr; {b.destination}
                            </p>
                            <p className="text-xs text-neutral-500 tabular-nums">
                              {b.pickupDate} at {b.pickupTime} · {b.journeyType} · {b.passengers} Pax ·{' '}
                              <span className="text-[#111113] font-medium">
                                {b.assignedVehicleName || b.vehiclePreference}
                              </span>
                              {b.estimatedPrice ? (
                                <span className="text-[#8A6A2C] font-mono font-semibold ml-1.5">
                                  · ₹{b.estimatedPrice.toLocaleString('en-IN')}
                                </span>
                              ) : null}
                            </p>
                            <p className="text-[11px] text-neutral-400">
                              Booked on {formatBookingTimestamp(b.createdAt)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-[#EFECE5]">
                          <button
                            type="button"
                            onClick={() => handleRebook(b)}
                            title="Book this route again"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-neutral-600 hover:text-[#111113] border border-[#E6E2D8] hover:border-[#111113] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Rebook</span>
                          </button>
                          {canCancel && (
                            <button
                              type="button"
                              disabled={cancellingId === b.id}
                              onClick={() => handleCancelBooking(b.id)}
                              className="px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 border border-red-200 rounded-md transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                            >
                              {cancellingId === b.id ? 'Cancelling...' : 'Cancel'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedBooking(b)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#111113] hover:bg-neutral-800 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <span>Track Trip</span>
                            <ChevronRight className="w-3.5 h-3.5 text-[#C6A15B]" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeTab === 'new-booking' && (
            <div className="bg-white border border-[#E6E2D8] rounded-lg p-6 sm:p-8">
              <div className="mb-6">
                <p className="text-xs font-semibold tracking-[0.14em] text-[#8A6A2C]">Chauffeur Reservation</p>
                <h2 className="font-serif-display text-3xl font-semibold text-[#111113] mt-1">
                  Book Your Next Journey
                </h2>
              </div>
              <QuickBookingForm
                vehicles={vehicles}
                settings={settings}
                preselectedVehicle={rebookPrefill?.vehicle || ''}
                initialJourneyType={rebookPrefill?.journeyType}
                initialPickup={rebookPrefill?.pickup}
                initialDestination={rebookPrefill?.destination}
                compact
                onBookingCreated={(created) => {
                  setBookings((prev) => [created, ...prev]);
                  setRebookPrefill(null);
                  showToast(`Booking ${created.bookingId} submitted! Auto-reply sent.`);
                }}
                onOpenDashboard={() => setActiveTab('bookings')}
              />
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="bg-white border border-[#E6E2D8] rounded-lg p-6 sm:p-8 max-w-2xl">
              <h2 className="font-serif-display text-3xl font-semibold text-[#111113] mb-1">
                Profile Settings
              </h2>
              <p className="text-xs text-neutral-500 mb-6">
                Account handle: <span className="font-mono text-[#111113]">@{customer.username}</span>
              </p>

              {profileError && (
                <div className="mb-4 flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{profileError}</span>
                </div>
              )}
              {profileMessage && (
                <div className="mb-4 flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{profileMessage}</span>
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    value={profileForm.fullName}
                    onChange={(e) => setProfileForm((f) => ({ ...f, fullName: e.target.value }))}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Email Address</label>
                    <input
                      type="email"
                      required
                      value={profileForm.email}
                      onChange={(e) => setProfileForm((f) => ({ ...f, email: e.target.value }))}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Mobile Number</label>
                    <input
                      type="tel"
                      required
                      maxLength={18}
                      inputMode="tel"
                      autoComplete="tel"
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md tabular-nums focus:outline-none focus:border-[#8A6A2C]"
                    />
                    <p className="mt-1 text-[11px] text-neutral-500">Exactly 10 valid Indian mobile digits; +91 prefix is accepted.</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <PlaceAutocompleteInput
                    id="profile-city"
                    label="City"
                    value={profileForm.city}
                    placeholder="City, town, or village"
                    onChangeText={(city) => setProfileForm((f) => ({ ...f, city }))}
                    onPlaceSelected={(place) => setProfileForm((f) => ({ ...f, city: place.address }))}
                  />
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Default Pickup Address</label>
                    <input
                      type="text"
                      value={profileForm.address}
                      onChange={(e) => setProfileForm((f) => ({ ...f, address: e.target.value }))}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={profileSaving}
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-[#111113] hover:bg-neutral-800 disabled:opacity-60 rounded-md cursor-pointer"
                >
                  {profileSaving ? 'Saving Changes...' : 'Save Profile'}
                </button>
              </form>
            </div>
          )}

          {activeTab === 'support' && (
            <div className="bg-white border border-[#E6E2D8] rounded-lg p-6 sm:p-8 max-w-2xl space-y-6">
              <div>
                <h2 className="font-serif-display text-3xl font-semibold text-[#111113]">
                  24/7 Concierge &amp; Dispatch Support
                </h2>
                <p className="text-sm text-neutral-600 mt-2 leading-relaxed">
                  Need to revise pickup timing, add highway stops, or coordinate chauffeur arrival for an upcoming ride? Reach our live dispatch desk directly.
                </p>
              </div>
              <div className="space-y-3 text-sm">
                <a
                  href={`tel:${settings.contactPhone.replace(/\s+/g, '')}`}
                  className="flex items-center justify-between gap-3 p-4 border border-[#E6E2D8] rounded-md hover:border-[#C6A15B] transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    <Phone className="w-5 h-5 text-[#8A6A2C] shrink-0" />
                    <div>
                      <p className="font-semibold text-[#111113] tabular-nums">{settings.contactPhone}</p>
                      <p className="text-xs text-neutral-500">Tap to call 24/7 telephone dispatch</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-400" />
                </a>
                <a
                  href={buildWhatsAppLink(
                    settings.whatsappNumber,
                    `Hello ${settings.brandName} Support, I am ${customer.fullName} (${customer.phone}).`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 p-4 border border-[#E6E2D8] rounded-md hover:border-[#C6A15B] transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    <MessageCircle className="w-5 h-5 text-[#8A6A2C] shrink-0" />
                    <div>
                      <p className="font-semibold text-[#111113]">WhatsApp Live Desk</p>
                      <p className="text-xs text-neutral-500">Instant chat with your account details pre-filled</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-400" />
                </a>
                <a
                  href={`mailto:${settings.contactEmail}`}
                  className="flex items-center justify-between gap-3 p-4 border border-[#E6E2D8] rounded-md hover:border-[#C6A15B] transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    <Mail className="w-5 h-5 text-[#8A6A2C] shrink-0" />
                    <div>
                      <p className="font-semibold text-[#111113]">{settings.contactEmail}</p>
                      <p className="text-xs text-neutral-500">Email invoices, corporate travel, or custom itineraries</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-400" />
                </a>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Right-Side Slide-Over Trip Tracker & Details Drawer */}
      <AnimatePresence>
        {selectedBooking && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-[#09090B]/65 backdrop-blur-[2px] flex justify-end"
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setSelectedBooking(null);
            }}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white w-full max-w-xl h-full flex flex-col border-l border-[#E6E2D8] shadow-2xl"
            >
              {/* Obsidian Header */}
              <div className="px-6 py-5 bg-[#09090B] text-white border-b border-[#242429] flex items-start justify-between gap-4 shrink-0">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.16em] text-[#C6A15B]">Live Trip Tracker</p>
                  <h2 className="font-mono text-xl font-semibold tabular-nums mt-0.5">{selectedBooking.bookingId}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBooking(null)}
                  className="p-2 text-neutral-400 hover:text-white rounded-md hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Close trip details"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Visual Journey Progress Stepper */}
                {selectedStepIdx >= 0 ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#111113]">Booking Progress</span>
                      <StatusText status={selectedBooking.bookingStatus} />
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {JOURNEY_STEPS.map((step, idx) => {
                        const completed = idx <= selectedStepIdx;
                        return (
                          <div key={step.key} className="space-y-1.5">
                            <div
                              className={`h-1.5 rounded-full transition-colors ${
                                completed ? 'bg-[#C6A15B]' : 'bg-[#EFECE5]'
                              }`}
                            />
                            <p
                              className={`text-[10px] leading-tight ${
                                completed ? 'font-semibold text-[#111113]' : 'text-neutral-400'
                              }`}
                            >
                              {step.label}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 p-4 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Status: {selectedBooking.bookingStatus}</p>
                      {selectedBooking.rejectionReason && (
                        <p className="mt-1">{selectedBooking.rejectionReason}</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Matched Vehicle Photo & Dispatch Summary */}
                <div className="border border-[#E6E2D8] rounded-lg overflow-hidden">
                  {selectedVehicle?.imageUrl && (
                    <div className="aspect-[16/9] bg-[#121215] overflow-hidden">
                      <img
                        src={selectedVehicle.imageUrl}
                        alt={selectedVehicle.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="p-4 bg-[#FAF9F6] space-y-2.5 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                          Vehicle &amp; Chauffeur
                        </p>
                        <p className="font-semibold text-[#111113] mt-0.5">
                          {selectedBooking.assignedVehicleName || `${selectedBooking.vehiclePreference} (Requested)`}
                        </p>
                      </div>
                      {selectedBooking.estimatedPrice && (
                        <div className="text-right">
                          <p className="text-[11px] text-neutral-500">Estimated Fare</p>
                          <p className="font-mono text-base font-semibold text-[#8A6A2C] tabular-nums">
                            ₹{selectedBooking.estimatedPrice.toLocaleString('en-IN')}
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="pt-2.5 border-t border-[#E6E2D8] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-neutral-600">
                        {selectedBooking.assignedDriverName
                          ? `Chauffeur: ${selectedBooking.assignedDriverName}`
                          : 'Chauffeur will be assigned upon dispatch confirmation'}
                      </span>
                      {selectedBooking.assignedDriverPhone && (
                        <a
                          href={`tel:${selectedBooking.assignedDriverPhone.replace(/\s+/g, '')}`}
                          className="inline-flex items-center gap-1 font-semibold text-[#8A6A2C] hover:underline tabular-nums"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Call Chauffeur ({selectedBooking.assignedDriverPhone})</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {/* Route & Schedule Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div className="p-4 border border-[#EFECE5] rounded-md space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Route</p>
                    <p className="font-semibold text-[#111113]">
                      {selectedBooking.pickupLocation} &rarr; {selectedBooking.destination}
                    </p>
                    <p className="text-xs text-neutral-500 tabular-nums">
                      {selectedBooking.journeyType} · {selectedBooking.passengers} Passengers
                      {selectedBooking.distanceKm ? ` · ${selectedBooking.distanceKm} km` : ''}
                    </p>
                  </div>
                  <div className="p-4 border border-[#EFECE5] rounded-md space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                      Pickup Schedule
                    </p>
                    <p className="font-semibold text-[#111113] tabular-nums">
                      {selectedBooking.pickupDate} at {selectedBooking.pickupTime}
                    </p>
                    {selectedBooking.returnDate && (
                      <p className="text-xs text-neutral-500 tabular-nums">
                        Return Date: {selectedBooking.returnDate}
                      </p>
                    )}
                  </div>
                </div>

                {selectedBooking.additionalRequirements && (
                  <div className="text-xs bg-[#FAF9F6] p-4 rounded-md border border-[#EFECE5]">
                    <p className="font-semibold text-[#111113]">Your Special Notes</p>
                    <p className="text-neutral-600 mt-1 leading-relaxed">{selectedBooking.additionalRequirements}</p>
                  </div>
                )}
              </div>

              {/* Sticky Footer Actions */}
              <div className="px-6 py-4 bg-[#FAF9F6] border-t border-[#E6E2D8] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleRebook(selectedBooking)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#111113] bg-white border border-[#DDD7CB] hover:border-[#111113] rounded-md cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Book Again</span>
                </button>
                <div className="flex items-center gap-2">
                  <a
                    href={`tel:${settings.contactPhone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#111113] bg-white border border-[#DDD7CB] hover:border-[#111113] rounded-md"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call Desk</span>
                  </a>
                  <a
                    href={buildWhatsAppLink(
                      settings.whatsappNumber,
                      `Hello ${settings.brandName}, coordinating on Booking ${selectedBooking.bookingId} (${selectedBooking.pickupLocation} to ${selectedBooking.destination}).`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] rounded-md"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp Desk</span>
                  </a>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast Feedback */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18 }}
            className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#09090B] text-white border border-[#C6A15B]/50 rounded-lg px-4 py-3 shadow-xl flex items-center gap-3"
          >
            <CheckCircle2 className="w-4 h-4 text-[#C6A15B] shrink-0" />
            <p className="text-xs font-medium leading-snug">{toast}</p>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-neutral-400 hover:text-white cursor-pointer ml-1"
              aria-label="Dismiss message"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
