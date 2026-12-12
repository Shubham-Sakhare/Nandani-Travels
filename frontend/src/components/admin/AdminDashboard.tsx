import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ClipboardList,
  Users,
  Car,
  UserCheck,
  MessageSquareQuote,
  Settings,
  LogOut,
  ArrowLeft,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  Trash2,
  Plus,
  ArrowLeftRight,
  Download,
  Phone,
  MessageCircle,
  Menu,
  X,
  SlidersHorizontal,
  Mail,
  Bell,
  BellOff,
  Clock,
  MapPin,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, buildWhatsAppLink } from '../../lib/api.ts';
import {
  type AdminStats,
  type Booking,
  type BookingReminderGroup,
  type ContactEnquiry,
  type CustomerUser,
  type Driver,
  type IntegrationStatus,
  type NotificationLog,
  type ReminderChoice,
  type ReminderStageMinutes,
  type Testimonial,
  type Vehicle,
  type VehicleCategory,
  type WebsiteSettings,
} from '../../types/index.ts';
import { StatusText } from '../StatusText.tsx';
import { BookingEnquiryModal } from '../BookingEnquiryModal.tsx';
import { AdminAuthGate } from './AdminAuthGate.tsx';
import { AdminBookingInspector } from './AdminBookingInspector.tsx';
import { AdminFleetTab } from './AdminFleetTab.tsx';
import { AdminLocationsTab } from './AdminLocationsTab.tsx';
import { AdminRemindersTab } from './AdminRemindersTab.tsx';
import { AdminSettingsTab } from './AdminSettingsTab.tsx';
import { AdminStrapiSyncTab } from './AdminStrapiSyncTab.tsx';
import { NTLogo } from '../Navbar.tsx';

interface AdminDashboardProps {
  categories: VehicleCategory[];
  vehicles: Vehicle[];
  settings: WebsiteSettings;
  integrations: IntegrationStatus;
  onRefreshPublicCatalog: () => Promise<void>;
  onSettingsUpdated: (s: WebsiteSettings) => void;
  onBackToSite: () => void;
}

type AdminTab = 'bookings' | 'reminders' | 'customers' | 'fleet' | 'drivers' | 'content' | 'places' | 'strapi' | 'settings';

const QUICK_STATUS_TABS = [
  'All',
  'New Enquiry',
  'Pending',
  'Accepted',
  'Confirmed',
  'In Progress',
  'Completed',
  'Rejected',
] as const;

function csvEscape(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function AdminDashboard({
  categories,
  vehicles,
  settings,
  integrations,
  onRefreshPublicCatalog,
  onSettingsUpdated,
  onBackToSite,
}: AdminDashboardProps) {
  const { admin, adminToken, logoutAdmin } = useAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>('bookings');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [newBookingOpen, setNewBookingOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [stats, setStats] = useState<AdminStats>({
    totalEnquiries: 0,
    todaysEnquiries: 0,
    pendingEnquiries: 0,
    acceptedBookings: 0,
    rejectedBookings: 0,
    completedTrips: 0,
    totalCustomers: 0,
    completedRevenue: 0,
    availableFleet: 0,
  });

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('');
  const [inspectingBooking, setInspectingBooking] = useState<Booking | null>(null);
  const [busyBookingId, setBusyBookingId] = useState<number | null>(null);

  const [customers, setCustomers] = useState<CustomerUser[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerUser | null>(null);
  const [customerBookings, setCustomerBookings] = useState<Booking[]>([]);

  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [showDriverForm, setShowDriverForm] = useState(false);
  const [driverForm, setDriverForm] = useState({
    fullName: '',
    phone: '',
    licenseNumber: '',
    experienceYears: 6,
    languages: 'English, Hindi',
    status: 'Available' as Driver['status'],
  });

  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [testimonialForm, setTestimonialForm] = useState({
    customerName: '',
    roleOrCompany: '',
    tripRoute: '',
    rating: 5,
    quote: '',
  });
  const [contactEnquiries, setContactEnquiries] = useState<ContactEnquiry[]>([]);
  const [notifications, setNotifications] = useState<NotificationLog[]>([]);
  const [liveIntegrations, setLiveIntegrations] = useState<IntegrationStatus>(integrations);
  const [reminders, setReminders] = useState<BookingReminderGroup[]>([]);
  const [dueReminderCount, setDueReminderCount] = useState(0);

  const [loading, setLoading] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadBookingsAndStats = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter && statusFilter !== 'All') qs.set('status', statusFilter);
      if (dateFilter) qs.set('date', dateFilter);

      const [statsRes, bookingsRes, driversRes] = await Promise.all([
        apiRequest<{ stats: AdminStats }>('/api/admin/stats', { token: adminToken }),
        apiRequest<{ bookings: Booking[] }>(`/api/admin/bookings?${qs.toString()}`, { token: adminToken }),
        apiRequest<{ drivers: Driver[] }>('/api/admin/drivers', { token: adminToken }),
      ]);
      setStats(statsRes.stats);
      setBookings(bookingsRes.bookings);
      setDrivers(driversRes.drivers);
    } finally {
      setLoading(false);
    }
  }, [adminToken, search, statusFilter, dateFilter]);

  const loadSecondaryData = useCallback(async () => {
    if (!adminToken) return;
    const [custRes, testRes, contactRes, notifRes, remRes] = await Promise.all([
      apiRequest<{ customers: CustomerUser[] }>('/api/admin/customers', { token: adminToken }),
      apiRequest<{ testimonials: Testimonial[] }>('/api/admin/testimonials', { token: adminToken }),
      apiRequest<{ enquiries: ContactEnquiry[] }>('/api/admin/contact-enquiries', { token: adminToken }),
      apiRequest<{ notifications: NotificationLog[]; integrations: IntegrationStatus }>('/api/admin/notifications', {
        token: adminToken,
      }),
      apiRequest<{ reminders: BookingReminderGroup[]; dueCount: number }>('/api/admin/reminders', {
        token: adminToken,
      }),
    ]);
    setCustomers(custRes.customers);
    setTestimonials(testRes.testimonials);
    setContactEnquiries(contactRes.enquiries);
    setNotifications(notifRes.notifications);
    setLiveIntegrations(notifRes.integrations);
    setReminders(remRes.reminders);
    setDueReminderCount(remRes.dueCount);
  }, [adminToken]);

  useEffect(() => {
    if (adminToken) {
      loadBookingsAndStats();
    }
  }, [adminToken, loadBookingsAndStats]);

  useEffect(() => {
    if (adminToken) {
      loadSecondaryData();
    }
  }, [adminToken, activeTab, loadSecondaryData]);

  // Quietly poll due pickup reminders every 30 seconds while admin desk is open
  useEffect(() => {
    if (!adminToken) return;
    const interval = window.setInterval(async () => {
      try {
        const remRes = await apiRequest<{ reminders: BookingReminderGroup[]; dueCount: number }>(
          '/api/admin/reminders',
          { token: adminToken }
        );
        setReminders(remRes.reminders);
        setDueReminderCount(remRes.dueCount);
      } catch {
        // silent background poll
      }
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [adminToken]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const newContactCount = useMemo(
    () => contactEnquiries.filter((ce) => ce.status === 'New').length,
    [contactEnquiries]
  );

  if (!admin || !adminToken) {
    return <AdminAuthGate brandName={settings.brandName} onBackToSite={onBackToSite} />;
  }

  async function quickDecision(booking: Booking, nextStatus: 'Accepted' | 'Rejected') {
    if (!adminToken) return;
    setBusyBookingId(booking.id);
    try {
      const res = await apiRequest<{ booking: Booking }>(`/api/admin/bookings/${booking.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { bookingStatus: nextStatus },
      });
      setBookings((prev) => prev.map((b) => (b.id === booking.id ? res.booking : b)));
      showToast(`Booking ${booking.bookingId} marked as ${nextStatus}.`);
      loadBookingsAndStats();
      loadSecondaryData();
    } finally {
      setBusyBookingId(null);
    }
  }

  function handleExportCsv() {
    if (bookings.length === 0) {
      showToast('No booking rows available to export.');
      return;
    }
    const headers = [
      'Booking ID',
      'Status',
      'Customer Name',
      'Mobile',
      'Email',
      'Journey Type',
      'Pickup Location',
      'Destination',
      'Pickup Date',
      'Pickup Time',
      'Return Date',
      'Passengers',
      'Vehicle Preference',
      'Assigned Vehicle',
      'Assigned Chauffeur',
      'Distance (km)',
      'Estimated Fare (INR)',
      'Created At',
    ];
    const rows = bookings.map((b) => [
      b.bookingId,
      b.bookingStatus,
      b.customerName,
      b.customerPhone,
      b.customerEmail,
      b.journeyType,
      b.pickupLocation,
      b.destination,
      b.pickupDate,
      b.pickupTime,
      b.returnDate || '',
      b.passengers,
      b.vehiclePreference,
      b.assignedVehicleName || '',
      b.assignedDriverName || '',
      b.distanceKm || '',
      b.estimatedPrice || '',
      b.createdAt,
    ]);
    const csv = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nandini-travel-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Exported ${bookings.length} booking records to CSV.`);
  }

  async function inspectCustomer(cust: CustomerUser) {
    if (!adminToken) return;
    setSelectedCustomer(cust);
    const res = await apiRequest<{ bookings: Booking[] }>(`/api/admin/customers/${cust.id}/bookings`, {
      token: adminToken,
    });
    setCustomerBookings(res.bookings);
  }

  async function toggleCustomerActive(cust: CustomerUser) {
    if (!adminToken) return;
    await apiRequest(`/api/admin/customers/${cust.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { isActive: !cust.isActive },
    });
    showToast(`${cust.fullName} account ${cust.isActive ? 'suspended' : 'activated'}.`);
    await loadSecondaryData();
  }

  async function handleAddDriver(e: React.FormEvent) {
    e.preventDefault();
    if (!adminToken) return;
    await apiRequest('/api/admin/drivers', {
      method: 'POST',
      token: adminToken,
      body: driverForm,
    });
    const addedName = driverForm.fullName;
    setDriverForm({
      fullName: '',
      phone: '',
      licenseNumber: '',
      experienceYears: 6,
      languages: 'English, Hindi',
      status: 'Available',
    });
    setShowDriverForm(false);
    showToast(`Chauffeur "${addedName}" added to roster.`);
    await loadBookingsAndStats();
  }

  async function handleAddTestimonial(e: React.FormEvent) {
    e.preventDefault();
    if (!adminToken) return;
    await apiRequest('/api/admin/testimonials', {
      method: 'POST',
      token: adminToken,
      body: { ...testimonialForm, isPublished: true },
    });
    const name = testimonialForm.customerName;
    setTestimonialForm({ customerName: '', roleOrCompany: '', tripRoute: '', rating: 5, quote: '' });
    showToast(`Testimonial from ${name} published.`);
    await loadSecondaryData();
    await onRefreshPublicCatalog();
  }

  async function handleQuickReminderAction(
    bookingRowId: number,
    choice: ReminderChoice,
    stageMinutes?: ReminderStageMinutes
  ) {
    if (!adminToken) return;
    const res = await apiRequest<{ reminders: BookingReminderGroup[]; dueCount: number; summary: string }>(
      `/api/admin/reminders/${bookingRowId}/respond`,
      {
        method: 'POST',
        token: adminToken,
        body: { choice, stageMinutes },
      }
    );
    setReminders(res.reminders);
    setDueReminderCount(res.dueCount);
    showToast(res.summary);
  }

  const dueReminders = reminders.filter((r) => r.activeAwaitingStage && !r.remindersStopped);

  const navGroups: {
    group: string;
    items: { id: AdminTab; label: string; icon: typeof ClipboardList; count?: number; highlight?: boolean }[];
  }[] = [
    {
      group: 'Operations',
      items: [
        {
          id: 'bookings',
          label: 'Bookings & Dispatch',
          icon: ClipboardList,
          count: stats.pendingEnquiries,
          highlight: stats.pendingEnquiries > 0,
        },
        {
          id: 'reminders',
          label: 'Pickup Reminders',
          icon: Bell,
          count: dueReminderCount > 0 ? dueReminderCount : reminders.filter((r) => !r.remindersStopped).length,
          highlight: dueReminderCount > 0,
        },
        { id: 'customers', label: 'Customers', icon: Users, count: stats.totalCustomers },
        { id: 'drivers', label: 'Chauffeurs', icon: UserCheck, count: drivers.length },
      ],
    },
    {
      group: 'Catalog & Content',
      items: [
        { id: 'fleet', label: 'Vehicles & Categories', icon: Car, count: vehicles.length },
        { id: 'places', label: 'Place Directory', icon: MapPin },
        {
          id: 'content',
          label: 'Testimonials & Inbox',
          icon: MessageSquareQuote,
          count: newContactCount > 0 ? newContactCount : undefined,
          highlight: newContactCount > 0,
        },
      ],
    },
    {
      group: 'Integrations & Desk',
      items: [
        { id: 'strapi', label: 'Strapi Two-Way Sync', icon: ArrowLeftRight },
        { id: 'settings', label: 'Settings & Alerts', icon: Settings },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const currentNav = allNavItems.find((n) => n.id === activeTab);
  const todayIso = new Date().toISOString().slice(0, 10);
  const formattedToday = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full">
      <div className="overflow-y-auto obsidian-scroll">
        <div className="px-4 py-4 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="shrink-0 w-9 h-9 flex items-center justify-center">
              <NTLogo size={36} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold tracking-tight text-white truncate">
                {settings.brandName}
              </p>
              <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#FFB703]">
                Dispatch Console
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="p-3.5 space-y-6">
          {navGroups.map((group) => (
            <div key={group.group}>
              <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
                {group.group}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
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
                      className={`relative w-full flex items-center justify-between gap-2 px-3 py-2.5 text-[13px] font-semibold rounded-xl transition-colors cursor-pointer ${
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
                        <span
                          className={`font-mono text-[11px] tabular-nums shrink-0 ${
                            item.highlight
                              ? 'text-[#FFB703] font-bold'
                              : active
                              ? 'text-[#FFD166]/80'
                              : 'text-slate-500'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="p-3.5 border-t border-slate-800 space-y-1.5 shrink-0">
        <div className="px-3 py-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60 mb-1">
          <p className="text-xs font-bold text-white truncate">{admin.fullName || admin.username}</p>
          <p className="text-[11px] font-mono text-slate-400 truncate">Admin · @{admin.username}</p>
        </div>
        <button
          type="button"
          onClick={onBackToSite}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white rounded-lg hover:bg-slate-800/60 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>View Public Website</span>
        </button>
        <button
          type="button"
          onClick={async () => {
            await logoutAdmin();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-400 hover:text-red-400 rounded-lg hover:bg-slate-800/60 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign Out Admin</span>
        </button>
      </div>
    </div>
  );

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

      {/* Main Admin Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Premium Top Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3"
          style={{ background: 'rgba(255,255,255,0.97)', backdropFilter: 'blur(12px)' }}>
          <div className="flex items-center gap-3 min-w-0">
            {/* Mobile menu trigger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-9 h-9 flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 border border-slate-200 cursor-pointer transition-colors"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4.5 h-4.5" style={{ width: 18, height: 18 }} />
            </button>

            {/* Mobile logo */}
            <div className="lg:hidden shrink-0">
              <NTLogo size={32} />
            </div>

            <div className="min-w-0 hidden sm:block">
              <p className="text-[10px] font-semibold text-slate-400 truncate">
                {settings.brandName} <span className="mx-1 text-slate-300">/</span> Admin Console
                <span className="hidden md:inline"> · {formattedToday}</span>
              </p>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#111827] truncate leading-tight">
                {currentNav?.label}
              </h1>
            </div>
            {/* Mobile page title */}
            <h1 className="sm:hidden text-base font-extrabold text-[#111827] truncate">{currentNav?.label}</h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* 🔔 Notification Bell — new enquiries */}
            <button
              type="button"
              onClick={() => setActiveTab('bookings')}
              aria-label={`${stats.pendingEnquiries} new enquiries`}
              className="relative w-9 h-9 flex items-center justify-center rounded-xl text-slate-600 hover:bg-amber-50 hover:text-[#D97706] border border-slate-200 hover:border-amber-300 cursor-pointer transition-all"
            >
              <Bell className="w-4 h-4" />
              {stats.pendingEnquiries > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full flex items-center justify-center text-[10px] font-black text-white px-1"
                  style={{ background: 'linear-gradient(135deg, #FFC300, #EA8A00)', boxShadow: '0 2px 6px rgba(245,158,11,0.5)' }}>
                  {stats.pendingEnquiries > 99 ? '99+' : stats.pendingEnquiries}
                </span>
              )}
            </button>

            {/* Sync */}
            <button
              type="button"
              onClick={async () => {
                await Promise.all([loadBookingsAndStats(), loadSecondaryData()]);
                showToast('Live dispatch data refreshed.');
              }}
              disabled={loading}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:border-slate-400 rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">Sync Live</span>
            </button>

            {/* New Booking */}
            <button
              type="button"
              onClick={() => setNewBookingOpen(true)}
              className="btn-amber-pill inline-flex items-center gap-1.5 h-9 px-3 sm:px-5 text-xs font-bold rounded-full cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">New Booking</span>
              <span className="xs:hidden">New</span>
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-5 lg:p-8 max-w-7xl w-full space-y-5">
          {/* BOOKINGS & STATS TAB */}
          {activeTab === 'bookings' && (
            <>
              {/* Live Due Pickup Reminder Alert Banner */}
              {dueReminders.length > 0 && (
                <div className="bg-[#09090B] text-white border border-[#C6A15B] rounded-lg p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-[#C6A15B] shrink-0" />
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C6A15B]">
                        WhatsApp Pickup Reminder Active ({dueReminders.length})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reminders')}
                      className="text-xs text-neutral-300 hover:text-white underline cursor-pointer"
                    >
                      Manage All Reminders
                    </button>
                  </div>
                  <div className="divide-y divide-[#242429]">
                    {dueReminders.slice(0, 3).map((rem) => {
                      const stage = rem.activeAwaitingStage?.stageMinutes || 60;
                      return (
                        <div
                          key={rem.bookingRowId}
                          className="py-3 first:pt-1 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                        >
                          <div className="text-xs space-y-0.5">
                            <p className="text-sm font-semibold text-white">
                              <span className="font-mono text-[#E5C989] mr-2">{rem.bookingId}</span>
                              {rem.customerName} — {rem.pickupLocation} &rarr; {rem.destination}
                            </p>
                            <p className="text-neutral-400 tabular-nums">
                              {stage === 60 ? '1 hr' : `${stage} min`} reminder triggered · Pickup {rem.pickupDate} at{' '}
                              {rem.pickupTime} · {rem.vehicleLabel}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <a
                              href={rem.whatsappReminderUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/15 rounded-md whitespace-nowrap"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Open WhatsApp</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleQuickReminderAction(rem.bookingRowId, 'remind_later', stage)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#18181D] border border-[#32323A] hover:border-white rounded-md cursor-pointer whitespace-nowrap"
                            >
                              <Clock className="w-3.5 h-3.5 text-[#C6A15B]" />
                              <span>Remind Me Later</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleQuickReminderAction(rem.bookingRowId, 'dont_remind', stage)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] rounded-md cursor-pointer whitespace-nowrap"
                            >
                              <BellOff className="w-3.5 h-3.5" />
                              <span>Don&apos;t Remind Me</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Clickable KPI Strip */}
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-px bg-slate-200 border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                {[
                  {
                    label: 'Total Enquiries',
                    val: stats.totalEnquiries,
                    active: statusFilter === 'All' && !dateFilter,
                    onClick: () => {
                      setStatusFilter('All');
                      setDateFilter('');
                    },
                  },
                  {
                    label: "Today's",
                    val: stats.todaysEnquiries,
                    active: dateFilter === todayIso,
                    onClick: () => {
                      setStatusFilter('All');
                      setDateFilter(dateFilter === todayIso ? '' : todayIso);
                    },
                  },
                  {
                    label: 'Needs Review',
                    val: stats.pendingEnquiries,
                    active: statusFilter === 'New Enquiry' || statusFilter === 'Pending',
                    accent: stats.pendingEnquiries > 0,
                    onClick: () => {
                      setDateFilter('');
                      setStatusFilter(statusFilter === 'New Enquiry' ? 'Pending' : 'New Enquiry');
                    },
                  },
                  {
                    label: 'Accepted',
                    val: stats.acceptedBookings,
                    active: statusFilter === 'Accepted',
                    onClick: () => {
                      setDateFilter('');
                      setStatusFilter('Accepted');
                    },
                  },
                  {
                    label: 'Rejected',
                    val: stats.rejectedBookings,
                    active: statusFilter === 'Rejected',
                    onClick: () => {
                      setDateFilter('');
                      setStatusFilter('Rejected');
                    },
                  },
                  {
                    label: 'Completed',
                    val: stats.completedTrips,
                    active: statusFilter === 'Completed',
                    onClick: () => {
                      setDateFilter('');
                      setStatusFilter('Completed');
                    },
                  },
                  {
                    label: 'Completed Revenue',
                    val: `₹${stats.completedRevenue.toLocaleString('en-IN')}`,
                    active: false,
                    onClick: () => setStatusFilter('Completed'),
                  },
                  {
                    label: 'Available Fleet',
                    val: stats.availableFleet,
                    active: false,
                    onClick: () => setActiveTab('fleet'),
                  },
                  {
                    label: 'Customers',
                    val: stats.totalCustomers,
                    active: false,
                    onClick: () => setActiveTab('customers'),
                  },
                ].map((kpi) => (
                  <button
                    key={kpi.label}
                    type="button"
                    onClick={kpi.onClick}
                    className={`bg-white hover:bg-amber-50/40 p-3 sm:p-4 text-left transition-all cursor-pointer relative ${
                      kpi.active ? 'bg-amber-50/50' : ''
                    }`}
                  >
                    {kpi.active && <span className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#FFC300] to-[#F59E0B]" />}
                    <p className="text-[9px] sm:text-[10px] font-black text-slate-400 truncate uppercase tracking-wide leading-tight">{kpi.label}</p>
                    <p
                      className={`font-mono text-lg sm:text-2xl font-black mt-1 tabular-nums leading-none ${
                        kpi.accent ? 'text-[#D97706]' : 'text-[#111113]'
                      }`}
                    >
                      {kpi.val}
                    </p>
                  </button>
                ))}
              </div>

              {/* Quick Status Filter Tabs + Search + CSV Export */}
              <div className="surface-card rounded-xl overflow-hidden">
                <div className="px-4 pt-3 border-b border-[#EFECE5] flex items-center gap-1 overflow-x-auto">
                  {QUICK_STATUS_TABS.map((status) => {
                    const active = statusFilter === status;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setStatusFilter(status)}
                        className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'border-[#C6A15B] text-[#111113]'
                            : 'border-transparent text-neutral-500 hover:text-[#111113]'
                        }`}
                      >
                        {status}
                      </button>
                    );
                  })}
                </div>

                <div className="p-4 flex flex-col md:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search by Booking ID, customer name, or mobile number..."
                      className="w-full h-10 pl-10 pr-3.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:bg-white focus:border-[#8A6A2C] focus:ring-2 focus:ring-[#C6A15B]/25"
                    />
                  </div>
                  <input
                    type="date"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    aria-label="Filter by pickup date"
                    className="h-10 px-3.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md tabular-nums focus:outline-none focus:bg-white focus:border-[#8A6A2C] focus:ring-2 focus:ring-[#C6A15B]/25"
                  />
                  {(search || statusFilter !== 'All' || dateFilter) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setStatusFilter('All');
                        setDateFilter('');
                      }}
                      className="h-10 px-3.5 text-xs font-semibold text-neutral-600 hover:text-[#111113] border border-[#E6E2D8] rounded-md cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Reset Filters
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 text-xs font-semibold text-[#111113] bg-[#FAF9F6] border border-[#DDD7CB] hover:border-[#111113] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              {/* Bookings Table */}
              <div className="surface-card rounded-xl overflow-hidden">
                {loading && bookings.length === 0 ? (
                  <div className="divide-y divide-[#EFECE5]">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="px-5 py-4 flex items-center justify-between gap-4 animate-pulse">
                        <div className="space-y-2 flex-1">
                          <div className="h-3.5 w-32 bg-[#EFECE5] rounded" />
                          <div className="h-3 w-56 bg-[#F5F2EB] rounded" />
                        </div>
                        <div className="h-3.5 w-40 bg-[#EFECE5] rounded hidden sm:block" />
                        <div className="h-7 w-24 bg-[#EFECE5] rounded" />
                      </div>
                    ))}
                  </div>
                ) : bookings.length === 0 ? (
                  <div className="p-12 text-center space-y-3">
                    <p className="font-serif-display text-2xl font-semibold text-[#111113]">
                      No Booking Enquiries Found
                    </p>
                    <p className="text-sm text-neutral-500 max-w-md mx-auto">
                      {search || statusFilter !== 'All' || dateFilter
                        ? 'No bookings match your active search or status filter.'
                        : 'New customer enquiries submitted on the website or logged manually by phone will appear here.'}
                    </p>
                    <div className="pt-2 flex items-center justify-center gap-3">
                      {(search || statusFilter !== 'All' || dateFilter) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearch('');
                            setStatusFilter('All');
                            setDateFilter('');
                          }}
                          className="px-4 py-2 text-xs font-semibold text-[#111113] border border-[#DDD7CB] hover:border-[#111113] rounded-md cursor-pointer"
                        >
                          Clear Filters
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setNewBookingOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] rounded-md cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Log Manual Booking</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#FAF9F6] border-b border-[#E6E2D8] text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                        <tr>
                          <th className="px-4 py-3.5">Booking ID</th>
                          <th className="px-4 py-3.5">Customer</th>
                          <th className="px-4 py-3.5">Route &amp; Schedule</th>
                          <th className="px-4 py-3.5">Fleet &amp; Fare</th>
                          <th className="px-4 py-3.5">Status</th>
                          <th className="px-4 py-3.5 text-right">Dispatch Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFECE5]">
                        {bookings.map((b) => {
                          const customerWaUrl = buildWhatsAppLink(
                            b.customerPhone,
                            `Hello ${b.customerName}, regarding your ${settings.brandName} booking ${b.bookingId} (${b.pickupLocation} to ${b.destination} on ${b.pickupDate}). Current status: ${b.bookingStatus}.`
                          );
                          const isBusy = busyBookingId === b.id;

                          return (
                            <tr key={b.id} className="hover:bg-[#FAF9F6]/70 transition-colors">
                              <td className="px-4 py-3.5 whitespace-nowrap align-top">
                                <button
                                  type="button"
                                  onClick={() => setInspectingBooking(b)}
                                  className="font-mono text-xs font-semibold text-[#111113] hover:text-[#8A6A2C] tabular-nums cursor-pointer"
                                >
                                  {b.bookingId}
                                </button>
                                <p className="text-[11px] text-neutral-400 tabular-nums mt-0.5">
                                  {b.passengers} pax · {b.journeyType}
                                </p>
                              </td>

                              <td className="px-4 py-3.5 align-top">
                                <p className="font-semibold text-[#111113]">{b.customerName}</p>
                                <p className="text-xs text-neutral-500 tabular-nums mt-0.5">{b.customerPhone}</p>
                              </td>

                              <td className="px-4 py-3.5 text-xs align-top max-w-xs">
                                <p className="font-medium text-[#111113] leading-snug">
                                  {b.pickupLocation} &rarr; {b.destination}
                                </p>
                                <p className="text-neutral-500 tabular-nums mt-0.5">
                                  {b.pickupDate} at {b.pickupTime}
                                  {b.distanceKm ? ` · ${b.distanceKm} km` : ''}
                                  {b.durationText ? ` (${b.durationText})` : ''}
                                </p>
                              </td>

                              <td className="px-4 py-3.5 text-xs align-top whitespace-nowrap">
                                <p className="font-medium text-[#111113]">
                                  {b.assignedVehicleName || b.vehiclePreference}
                                </p>
                                <p className="text-neutral-500 mt-0.5 tabular-nums">
                                  <span className={b.estimatedPrice ? 'font-mono font-semibold text-[#111113]' : ''}>
                                    {b.estimatedPrice ? `₹${b.estimatedPrice.toLocaleString('en-IN')}` : 'Unquoted'}
                                  </span>
                                  {b.assignedDriverName ? ` · ${b.assignedDriverName}` : ''}
                                </p>
                              </td>

                              <td className="px-4 py-3.5 align-top whitespace-nowrap">
                                <StatusText status={b.bookingStatus} />
                              </td>

                              <td className="px-4 py-3.5 text-right align-top whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <a
                                    href={`tel:${b.customerPhone.replace(/\s+/g, '')}`}
                                    title={`Call ${b.customerName}`}
                                    className="inline-flex items-center justify-center w-8 h-8 text-neutral-500 hover:text-[#111113] border border-[#E6E2D8] hover:border-[#111113] rounded-md transition-colors"
                                  >
                                    <Phone className="w-3.5 h-3.5" />
                                  </a>
                                  <a
                                    href={customerWaUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={`WhatsApp ${b.customerName}`}
                                    className="inline-flex items-center justify-center w-8 h-8 text-emerald-700 hover:bg-emerald-50 border border-emerald-200 rounded-md transition-colors"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                  </a>

                                  {(b.bookingStatus === 'New Enquiry' || b.bookingStatus === 'Pending') && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => quickDecision(b, 'Accepted')}
                                        title="Accept Booking"
                                        className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-emerald-800 border border-emerald-200 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>Accept</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => quickDecision(b, 'Rejected')}
                                        title="Reject Enquiry"
                                        className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                                      >
                                        <XCircle className="w-3.5 h-3.5" />
                                        <span>Reject</span>
                                      </button>
                                    </>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => setInspectingBooking(b)}
                                    className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-[#111113] hover:bg-neutral-800 rounded-md transition-colors cursor-pointer"
                                  >
                                    <SlidersHorizontal className="w-3 h-3 text-[#C6A15B]" />
                                    <span>Manage</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {/* CUSTOMERS TAB */}
          {activeTab === 'customers' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E6E2D8] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search customers by name, phone, email, or username..."
                    className="w-full pl-10 pr-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
                  />
                </div>
                <p className="text-xs text-neutral-500 font-mono tabular-nums">
                  {filteredCustomers.length} of {customers.length} customers
                </p>
              </div>

              <div className="bg-white border border-[#E6E2D8] rounded-lg overflow-hidden">
                {filteredCustomers.length === 0 ? (
                  <div className="p-12 text-center text-sm text-neutral-500">
                    {customers.length === 0
                      ? 'No registered customer accounts yet. Customers who register on the site will appear here.'
                      : 'No customers match your search query.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#FAF9F6] border-b border-[#E6E2D8] text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                        <tr>
                          <th className="px-5 py-3.5">Customer</th>
                          <th className="px-5 py-3.5">Contact</th>
                          <th className="px-5 py-3.5 text-right">Bookings</th>
                          <th className="px-5 py-3.5">Account</th>
                          <th className="px-5 py-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFECE5]">
                        {filteredCustomers.map((c) => (
                          <tr key={c.id} className="hover:bg-[#FAF9F6]/60">
                            <td className="px-5 py-3.5">
                              <p className="font-semibold text-[#111113]">{c.fullName}</p>
                              <p className="text-xs font-mono text-neutral-500">@{c.username}</p>
                            </td>
                            <td className="px-5 py-3.5 text-xs text-neutral-700">
                              <p>{c.email}</p>
                              <p className="tabular-nums text-neutral-500 mt-0.5">{c.phone}</p>
                            </td>
                            <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold tabular-nums text-[#111113]">
                              {c.bookingCount || 0}
                            </td>
                            <td className="px-5 py-3.5 text-xs font-semibold">
                              <span className={c.isActive ? 'text-emerald-700' : 'text-red-700'}>
                                {c.isActive ? 'Active' : 'Suspended'}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <a
                                  href={`tel:${c.phone.replace(/\s+/g, '')}`}
                                  title={`Call ${c.fullName}`}
                                  className="p-1.5 text-neutral-500 hover:text-[#111113] border border-[#E6E2D8] rounded"
                                >
                                  <Phone className="w-3.5 h-3.5" />
                                </a>
                                <a
                                  href={buildWhatsAppLink(
                                    c.phone,
                                    `Hello ${c.fullName}, greetings from ${settings.brandName}.`
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={`WhatsApp ${c.fullName}`}
                                  className="p-1.5 text-emerald-700 border border-emerald-200 hover:bg-emerald-50 rounded"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => inspectCustomer(c)}
                                  className="px-2.5 py-1 text-xs font-semibold text-[#8A6A2C] hover:underline cursor-pointer"
                                >
                                  History
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleCustomerActive(c)}
                                  className="px-2.5 py-1 text-xs font-medium text-neutral-600 hover:text-[#111113] border border-[#E6E2D8] rounded cursor-pointer"
                                >
                                  {c.isActive ? 'Suspend' : 'Activate'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {selectedCustomer && (
                <div className="bg-white border border-[#C6A15B] rounded-lg p-6 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h3 className="font-serif-display text-2xl font-semibold text-[#111113]">
                        {selectedCustomer.fullName} — Booking History
                      </h3>
                      <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
                        {selectedCustomer.email} · {selectedCustomer.phone}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedCustomer(null)}
                      className="p-1.5 text-neutral-500 hover:text-[#111113] cursor-pointer"
                      aria-label="Close customer history"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {customerBookings.length === 0 ? (
                    <p className="text-sm text-neutral-500">This customer has not submitted any booking enquiries yet.</p>
                  ) : (
                    <div className="divide-y divide-[#EFECE5] text-sm">
                      {customerBookings.map((b) => (
                        <div key={b.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <button
                              type="button"
                              onClick={() => setInspectingBooking(b)}
                              className="font-mono text-xs font-semibold text-[#111113] hover:text-[#8A6A2C] cursor-pointer"
                            >
                              {b.bookingId}
                            </button>
                            <span className="mx-2 text-neutral-300">·</span>
                            <span>
                              {b.pickupLocation} &rarr; {b.destination}
                            </span>
                            <span className="mx-2 text-neutral-300">·</span>
                            <span className="text-xs text-neutral-500 tabular-nums">{b.pickupDate}</span>
                          </div>
                          <StatusText status={b.bookingStatus} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* FLEET & CATEGORIES TAB */}
          {activeTab === 'fleet' && (
            <AdminFleetTab
              adminToken={adminToken}
              categories={categories}
              vehicles={vehicles}
              onDataChanged={onRefreshPublicCatalog}
              onToast={showToast}
            />
          )}

          {/* DRIVERS / CHAUFFEURS TAB */}
          {activeTab === 'places' && (
            <AdminLocationsTab adminToken={adminToken} onToast={showToast} />
          )}

          {activeTab === 'drivers' && (
            <div className="bg-white border border-[#E6E2D8] rounded-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-[#EFECE5] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif-display text-2xl font-semibold text-[#111113]">
                    Chauffeur Roster ({drivers.length})
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Assign active chauffeurs directly inside any booking dispatch drawer.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDriverForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] rounded-md cursor-pointer whitespace-nowrap"
                >
                  {showDriverForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>{showDriverForm ? 'Close Form' : 'Add Chauffeur'}</span>
                </button>
              </div>

              {showDriverForm && (
                <form
                  onSubmit={handleAddDriver}
                  className="p-6 bg-[#FAF9F6] border-b border-[#E6E2D8] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3"
                >
                  <input
                    type="text"
                    required
                    placeholder="Chauffeur full name"
                    value={driverForm.fullName}
                    onChange={(e) => setDriverForm((f) => ({ ...f, fullName: e.target.value }))}
                    className="px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md"
                  />
                  <input
                    type="tel"
                    required
                    maxLength={18}
                    inputMode="tel"
                    placeholder="10-digit mobile or +91"
                    value={driverForm.phone}
                    onChange={(e) => setDriverForm((f) => ({ ...f, phone: e.target.value }))}
                    className="px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md tabular-nums"
                  />
                  <input
                    type="text"
                    required
                    placeholder="License number"
                    value={driverForm.licenseNumber}
                    onChange={(e) => setDriverForm((f) => ({ ...f, licenseNumber: e.target.value }))}
                    className="px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    placeholder="Experience (yrs)"
                    value={driverForm.experienceYears}
                    onChange={(e) => setDriverForm((f) => ({ ...f, experienceYears: Number(e.target.value) }))}
                    className="px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md tabular-nums"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Languages"
                    value={driverForm.languages}
                    onChange={(e) => setDriverForm((f) => ({ ...f, languages: e.target.value }))}
                    className="px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] rounded-md cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Save Chauffeur</span>
                  </button>
                </form>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FAF9F6] text-[11px] font-semibold uppercase tracking-wider text-neutral-500 border-b border-[#E6E2D8]">
                    <tr>
                      <th className="px-5 py-3.5">Chauffeur</th>
                      <th className="px-4 py-3.5">License &amp; Experience</th>
                      <th className="px-4 py-3.5">Languages</th>
                      <th className="px-4 py-3.5">Availability</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE5]">
                    {drivers.map((d) => (
                      <tr key={d.id} className="hover:bg-[#FAF9F6]/60">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#111113]">{d.fullName}</p>
                          <p className="text-xs text-neutral-500 tabular-nums">{d.phone}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-neutral-700 tabular-nums">
                          <span className="font-mono">{d.licenseNumber}</span> · {d.experienceYears} yrs
                        </td>
                        <td className="px-4 py-3.5 text-xs text-neutral-600">{d.languages}</td>
                        <td className="px-4 py-3.5">
                          <select
                            value={d.status}
                            onChange={async (e) => {
                              const nextStatus = e.target.value;
                              await apiRequest(`/api/admin/drivers/${d.id}`, {
                                method: 'PATCH',
                                token: adminToken,
                                body: { status: nextStatus },
                              });
                              showToast(`${d.fullName} status updated to ${nextStatus}.`);
                              loadBookingsAndStats();
                            }}
                            className="px-2.5 py-1 text-xs font-medium bg-[#FAF9F6] border border-[#DDD7CB] rounded cursor-pointer"
                          >
                            <option value="Available">Available</option>
                            <option value="On Trip">On Trip</option>
                            <option value="Off Duty">Off Duty</option>
                          </select>
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <a
                              href={`tel:${d.phone.replace(/\s+/g, '')}`}
                              title={`Call ${d.fullName}`}
                              className="p-1.5 text-neutral-500 hover:text-[#111113] border border-[#E6E2D8] rounded"
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/api/admin/drivers/${d.id}`, {
                                  method: 'DELETE',
                                  token: adminToken,
                                });
                                showToast(`Chauffeur "${d.fullName}" removed.`);
                                loadBookingsAndStats();
                              }}
                              className="p-1.5 text-neutral-400 hover:text-red-700 cursor-pointer"
                              aria-label={`Remove ${d.fullName}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TESTIMONIALS & CONTACT INBOX TAB */}
          {activeTab === 'content' && (
            <div className="space-y-8">
              <div className="bg-white border border-[#E6E2D8] rounded-lg p-6 space-y-5">
                <div>
                  <h2 className="font-serif-display text-2xl font-semibold text-[#111113]">
                    Customer Testimonials
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Published reviews appear immediately on the public Nandini Travel homepage.
                  </p>
                </div>

                <form onSubmit={handleAddTestimonial} className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Client full name"
                    value={testimonialForm.customerName}
                    onChange={(e) => setTestimonialForm((f) => ({ ...f, customerName: e.target.value }))}
                    className="px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Role & Company"
                    value={testimonialForm.roleOrCompany}
                    onChange={(e) => setTestimonialForm((f) => ({ ...f, roleOrCompany: e.target.value }))}
                    className="px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Trip Route (e.g. Mumbai to Pune)"
                    value={testimonialForm.tripRoute}
                    onChange={(e) => setTestimonialForm((f) => ({ ...f, tripRoute: e.target.value }))}
                    className="px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md"
                  />
                  <textarea
                    rows={2}
                    required
                    placeholder="Client review quote..."
                    value={testimonialForm.quote}
                    onChange={(e) => setTestimonialForm((f) => ({ ...f, quote: e.target.value }))}
                    className="md:col-span-2 px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] rounded-md cursor-pointer"
                  >
                    Publish Testimonial
                  </button>
                </form>

                <div className="divide-y divide-[#EFECE5] pt-2">
                  {testimonials.map((t) => (
                    <div key={t.id} className="py-4 flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#111113]">
                          {t.customerName}{' '}
                          <span className="font-normal text-neutral-500">· {t.roleOrCompany}</span>
                        </p>
                        <p className="text-xs text-[#8A6A2C] mt-0.5">{t.tripRoute}</p>
                        <p className="text-sm text-neutral-600 mt-1.5">&ldquo;{t.quote}&rdquo;</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/admin/testimonials/${t.id}`, {
                            method: 'DELETE',
                            token: adminToken,
                          });
                          showToast(`Removed testimonial by ${t.customerName}.`);
                          await loadSecondaryData();
                          await onRefreshPublicCatalog();
                        }}
                        className="p-1.5 text-neutral-400 hover:text-red-700 cursor-pointer shrink-0"
                        aria-label="Delete testimonial"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#E6E2D8] rounded-lg p-6 space-y-4">
                <div>
                  <h2 className="font-serif-display text-2xl font-semibold text-[#111113]">
                    Contact Form Enquiries ({contactEnquiries.length})
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    General inquiries submitted through the public Contact Us section.
                  </p>
                </div>

                {contactEnquiries.length === 0 ? (
                  <p className="text-sm text-neutral-500">No contact form submissions yet.</p>
                ) : (
                  <div className="divide-y divide-[#EFECE5]">
                    {contactEnquiries.map((ce) => (
                      <div key={ce.id} className="py-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-[#111113]">{ce.subject}</p>
                          <p className="text-xs text-neutral-500">
                            {ce.fullName} · {ce.email} · <span className="tabular-nums">{ce.phone}</span>
                          </p>
                          <p className="text-sm text-neutral-700 pt-1">{ce.message}</p>
                        </div>
                        <div className="flex items-center gap-2 self-start shrink-0">
                          <a
                            href={`tel:${ce.phone.replace(/\s+/g, '')}`}
                            title={`Call ${ce.fullName}`}
                            className="p-1.5 text-neutral-500 hover:text-[#111113] border border-[#E6E2D8] rounded"
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </a>
                          <a
                            href={`mailto:${ce.email}?subject=${encodeURIComponent(`Re: ${ce.subject}`)}`}
                            title={`Email ${ce.fullName}`}
                            className="p-1.5 text-neutral-500 hover:text-[#111113] border border-[#E6E2D8] rounded"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </a>
                          <select
                            value={ce.status}
                            onChange={async (e) => {
                              const nextStatus = e.target.value;
                              await apiRequest(`/api/admin/contact-enquiries/${ce.id}`, {
                                method: 'PATCH',
                                token: adminToken,
                                body: { status: nextStatus },
                              });
                              showToast(`Enquiry marked as ${nextStatus}.`);
                              loadSecondaryData();
                            }}
                            className="px-3 py-1.5 text-xs font-medium bg-[#FAF9F6] border border-[#DDD7CB] rounded-md cursor-pointer"
                          >
                            <option value="New">New</option>
                            <option value="Reviewed">Reviewed</option>
                            <option value="Resolved">Resolved</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* PICKUP REMINDERS TAB */}
          {activeTab === 'reminders' && (
            <AdminRemindersTab
              adminToken={adminToken}
              settings={settings}
              reminders={reminders}
              whatsappConfigured={liveIntegrations.whatsappConfigured}
              onRemindersUpdated={(next, msg) => {
                setReminders(next);
                setDueReminderCount(next.filter((r) => r.activeAwaitingStage && !r.remindersStopped).length);
                if (msg) showToast(msg);
                void loadBookingsAndStats();
              }}
            />
          )}

          {/* STRAPI TWO-WAY SYNC TAB */}
          {activeTab === 'strapi' && (
            <AdminStrapiSyncTab
              adminToken={adminToken}
              onSyncComplete={async () => {
                await loadBookingsAndStats();
                await onRefreshPublicCatalog();
                showToast('Strapi two-way sync completed.');
              }}
            />
          )}

          {/* SETTINGS & NOTIFICATIONS TAB */}
          {activeTab === 'settings' && (
            <AdminSettingsTab
              adminToken={adminToken}
              settings={settings}
              integrations={liveIntegrations}
              notifications={notifications}
              onSettingsSaved={(next) => onSettingsUpdated(next)}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Right-Side Dispatch Slide-Over Drawer */}
      {inspectingBooking && (
        <AdminBookingInspector
          booking={inspectingBooking}
          vehicles={vehicles}
          drivers={drivers}
          adminToken={adminToken}
          brandName={settings.brandName}
          settings={settings}
          onUpdated={(updated, msg) => {
            setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
            setInspectingBooking(null);
            showToast(msg || `Booking ${updated.bookingId} updated.`);
            loadBookingsAndStats();
            loadSecondaryData();
          }}
          onClose={() => setInspectingBooking(null)}
        />
      )}

      {/* Manual Phone/WhatsApp Booking Modal */}
      <BookingEnquiryModal
        open={newBookingOpen}
        vehicles={vehicles}
        settings={settings}
        onClose={() => setNewBookingOpen(false)}
        onBookingCreated={(created) => {
          showToast(`Booking ${created.bookingId} logged & auto-reply dispatched.`);
          loadBookingsAndStats();
          loadSecondaryData();
        }}
      />

      {/* Crisp Toast Feedback */}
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
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
