import { useState, useEffect, useCallback } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { motion } from 'motion/react';
import {
  MessageCircle,
  Search,
  MapPin,
  Calendar,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { apiRequest, buildWhatsAppLink } from './lib/api.ts';
import type {
  IntegrationStatus,
  JourneyType,
  Testimonial,
  Vehicle,
  VehicleCategory,
  WebsiteSettings,
} from './types/index.ts';
import { Navbar } from './components/Navbar.tsx';
import { FleetSection } from './components/FleetSection.tsx';
import { LandingSections } from './components/LandingSections.tsx';
import { Footer, type LegalDocType } from './components/Footer.tsx';
import { LegalModal } from './components/LegalModal.tsx';
import { TrackBookingModal } from './components/TrackBookingModal.tsx';
import { FloatingWhatsApp } from './components/FloatingWhatsApp.tsx';
import { PlaceAutocompleteInput } from './components/maps/PlaceAutocompleteInput.tsx';
import { CustomerAuthModal } from './components/CustomerAuthModal.tsx';
import { CustomerDashboard } from './components/CustomerDashboard.tsx';
import { AdminDashboard } from './components/admin/AdminDashboard.tsx';
import {
  BookingEnquiryModal,
  type BookingModalPrefill,
} from './components/BookingEnquiryModal.tsx';

type ActiveView = 'home' | 'customer-dashboard' | 'admin-portal';

const DEFAULT_SETTINGS: WebsiteSettings = {
  brandName: 'NANDINI TRAVEL',
  heroHeading: 'Your Journey, Our Responsibility',
  heroSubheading: 'Book your perfect chauffeur-driven car with Nandini Travel. Check availability and reserve in seconds.',
  aboutHeading: 'Chauffeur-Driven Precision Across Every Mile',
  aboutDescription:
    'Nandini Travel delivers punctual, private ground transportation for airport transfers, executive schedules, outstation itineraries, and family journeys.',
  contactPhone: '+91 90963 37434',
  whatsappNumber: '919096337434',
  contactEmail: 'concierge@nandinitravel.com',
  businessAddress: 'Suite 402, Meridian Business Plaza, Bandra Kurla Complex, Mumbai 400051',
  operatingHours: '24/7 Dispatch & Concierge Desk',
  emailNotificationsEnabled: true,
  smsNotificationsEnabled: true,
  whatsappNotificationsEnabled: true,
  adminNotificationWhatsApp: '919096337434',
  adminNotificationEmail: 'dispatch@nandinitravel.com',
  adminNotificationPhone: '+91 90963 37434',
};

const DEFAULT_INTEGRATIONS: IntegrationStatus = {
  strapiConfigured: false,
  strapiUrl: 'http://localhost:1337',
  googleOAuthConfigured: false,
  whatsappConfigured: false,
  smtpConfigured: false,
  smsConfigured: false,
  googleMapsConfigured: Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY),
};

const HERO_SCENIC_IMAGE = '/src/assets/images/hero_luxury_chauffeur_1796588332177.jpg';
const HERO_FEATURED_CAR = '/src/assets/images/fleet_suv_1796588334478.jpg';

const HOW_IT_WORKS = [
  {
    id: 'location',
    title: 'Choose a location',
    desc: 'Enter your pickup point, drop destination, and preferred car class with live route distance & fare preview.',
    icon: MapPin,
    highlighted: false,
  },
  {
    id: 'date',
    title: 'Pick-up date & time',
    desc: 'Select your schedule for airport transfers, city travel, or outstation trips — we confirm instantly on WhatsApp.',
    icon: Calendar,
    highlighted: true,
  },
  {
    id: 'confirm',
    title: 'Book your car',
    desc: 'Receive your unique Booking Reference ID, assigned chauffeur details, and automatic WhatsApp reminders.',
    icon: CheckCircle2,
    highlighted: false,
  },
];

function NandiniTravelApp() {
  const { customer, adminToken, admin, authLoading } = useAuth();

  // URL-based routing — /admin opens admin portal, everything else is home/customer
  const getInitialView = (): ActiveView => {
    if (window.location.pathname === '/admin') return 'admin-portal';
    return 'home';
  };

  const [view, setView] = useState<ActiveView>(getInitialView);
  const [categories, setCategories] = useState<VehicleCategory[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [settings, setSettings] = useState<WebsiteSettings>(DEFAULT_SETTINGS);
  const [integrations, setIntegrations] = useState<IntegrationStatus>(DEFAULT_INTEGRATIONS);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [bookingPrefill, setBookingPrefill] = useState<BookingModalPrefill>({});

  const today = new Date().toISOString().slice(0, 10);
  const [quickPickup, setQuickPickup] = useState('');
  const [quickDest, setQuickDest] = useState('');
  const [quickDate, setQuickDate] = useState(today);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'login' | 'register'>('login');
  const [authInitialEmail, setAuthInitialEmail] = useState('');
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(null);
  const [trackerOpen, setTrackerOpen] = useState(false);
  const [trackerBookingId, setTrackerBookingId] = useState('');

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest<{
        categories: VehicleCategory[];
        vehicles: Vehicle[];
        testimonials: Testimonial[];
        settings: WebsiteSettings;
        integrations: IntegrationStatus;
      }>('/api/public/bootstrap');

      setCategories(data.categories);
      setVehicles(data.vehicles);
      setTestimonials(data.testimonials);
      setSettings(data.settings);
      setIntegrations(data.integrations);
    } catch (err) {
      console.error('Failed to load catalog:', err);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  // Keep URL in sync with view state
  useEffect(() => {
    const path = view === 'admin-portal' ? '/admin' : view === 'customer-dashboard' ? '/dashboard' : '/';
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
  }, [view]);

  // Handle browser back/forward buttons
  useEffect(() => {
    const onPopState = () => {
      if (window.location.pathname === '/admin') setView('admin-portal');
      else if (window.location.pathname === '/dashboard') setView(customer ? 'customer-dashboard' : 'home');
      else setView('home');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [customer]);

  // Auto-restore views after refresh if token is valid
  useEffect(() => {
    if (authLoading) return;
    if (adminToken && admin && window.location.pathname === '/admin') {
      setView('admin-portal');
    } else if (customer && window.location.pathname === '/dashboard') {
      setView('customer-dashboard');
    }
  }, [authLoading, adminToken, admin, customer]);

  function openBookingPopup(prefill: BookingModalPrefill = {}) {
    setBookingPrefill(prefill);
    setBookingModalOpen(true);
  }

  function handleSelectVehicle(vehicleLabel: string) {
    openBookingPopup({ vehicle: vehicleLabel });
  }

  function handleSelectService(journeyType?: JourneyType) {
    openBookingPopup({ journeyType: journeyType || 'Outstation' });
  }

  function handleQuickBarSubmit(e: React.FormEvent) {
    e.preventDefault();
    openBookingPopup({
      pickupLocation: quickPickup.trim(),
      destination: quickDest.trim(),
      pickupDate: quickDate || today,
    });
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-[#FFB703] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (view === 'customer-dashboard' && customer) {
    return (
      <CustomerDashboard
        vehicles={vehicles}
        settings={settings}
        onBackToHome={() => setView('home')}
      />
    );
  }

  if (view === 'admin-portal') {
    return (
      <AdminDashboard
        categories={categories}
        vehicles={vehicles}
        settings={settings}
        integrations={integrations}
        onRefreshPublicCatalog={loadBootstrap}
        onSettingsUpdated={(next) => setSettings(next)}
        onBackToSite={() => {
          setView('home');
          loadBootstrap();
        }}
      />
    );
  }

  const featuredVehicle =
    vehicles.find((v) => v.categoryName === 'SUV' && v.imageUrl) ||
    vehicles.find((v) => v.imageUrl) ||
    null;
  const featuredCarImage = featuredVehicle?.imageUrl || HERO_FEATURED_CAR;

  const heroWhatsAppUrl = buildWhatsAppLink(
    settings.whatsappNumber,
    `Hello ${settings.brandName}, I would like to book a chauffeur-driven car.`
  );

  return (
    <div className="min-h-screen bg-white text-[#111827]">
      <Navbar
        brandName={settings.brandName}
        contactPhone={settings.contactPhone}
        contactEmail={settings.contactEmail}
        onNavigateHome={() => setView('home')}
        onOpenCustomerAuth={() => {
          setAuthInitialTab('login');
          setAuthInitialEmail('');
          setAuthModalOpen(true);
        }}
        onOpenCustomerDashboard={() => setView('customer-dashboard')}
        onScrollToBooking={() => openBookingPopup()}
      />

      {/* SIGNATURE ASYMMETRIC SPLIT HERO */}
      <section id="home" className="relative pt-20 pb-20 lg:pb-24 overflow-x-clip">
        {/* Split Backdrop Layer */}
        <div className="absolute inset-0 bottom-10 lg:bottom-12 flex flex-col lg:flex-row overflow-hidden">
          {/* Left Coastal-Teal Scenic Panel */}
          <div className="relative w-full lg:w-[60%] h-full bg-[#0A4D5E]">
            {!heroImgFailed && (
              <img
                src={HERO_SCENIC_IMAGE}
                alt="Nandini Travel scenic private chauffeur route"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="absolute inset-0 w-full h-full object-cover object-center opacity-50 mix-blend-luminosity"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-br from-[#073B4C]/92 via-[#0C6878]/82 to-[#14919B]/70" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#062E3B]/75 via-transparent to-[#062E3B]/45" />
          </div>

          {/* Right Sculpted Sunlit Golden-Amber Panel */}
          <div className="hidden lg:block relative lg:w-[44%] -ml-[4%] h-full bg-gradient-to-br from-[#FFCA28] via-[#FFB703] to-[#F49D06] -skew-x-[4deg] origin-top-left shadow-2xl">
            {/* Subtle diagonal geometric texture accent */}
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-[0.09]"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(-35deg, #000000 0px, #000000 2px, transparent 2px, transparent 14px)',
              }}
            />
          </div>
        </div>

        {/* Hero Foreground Grid */}
        <div className="relative z-10 max-w-[1280px] mx-auto px-5 sm:px-8 pt-10 lg:pt-14 pb-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center">
            {/* Left Copy Block */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 space-y-5 text-white pr-0 lg:pr-6"
            >
              <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#FFE082] backdrop-blur-sm">
                Private chauffeur service
              </p>
              <h1 className="text-[clamp(2.25rem,4.3vw,3.55rem)] font-extrabold leading-[1.09] tracking-[-0.03em] text-white [text-wrap:balance]">
                {settings.heroHeading}
              </h1>

              <p className="text-sm sm:text-base text-white/90 max-w-md leading-relaxed">
                {settings.heroSubheading}
              </p>

              <div className="pt-1 flex flex-wrap items-center gap-2 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => openBookingPopup()}
                  className="btn-amber-pill inline-flex items-center gap-2 rounded-full px-5 py-3 text-xs font-extrabold cursor-pointer"
                >
                  <span>Book a ride</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTrackerBookingId('');
                    setTrackerOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-full bg-black/15 text-white/95 hover:bg-black/25 transition-colors cursor-pointer whitespace-nowrap text-[11px]"
                >
                  <Search className="w-3.5 h-3.5 text-[#FFE082]" />
                  <span>Track Booking</span>
                </button>
                <a
                  href={heroWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-3 py-2.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-xs text-white border border-white/25 transition-colors whitespace-nowrap text-[11px]"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#FFE082]" />
                  <span>WhatsApp Enquiry</span>
                </a>
              </div>
            </motion.div>

            {/* Right Featured Showcase Car Overlapping the Split Seam */}
            <motion.div
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 relative"
            >
              <div className="relative rounded-[28px] overflow-hidden shadow-[0_28px_65px_-15px_rgba(15,23,42,0.42)] border-4 border-white/80 bg-[#0F172A] aspect-[16/10] max-w-[560px] ml-auto">
                <img
                  src={featuredCarImage}
                  alt={featuredVehicle ? `${featuredVehicle.name} featured rental` : 'Nandini Travel Featured Luxury SUV'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between text-white">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FFD166]">
                      Featured Chauffeur Fleet
                    </p>
                    <p className="text-lg font-bold leading-tight mt-0.5">
                      {featuredVehicle?.name || 'Executive SUV & Crysta'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-white/75 uppercase tracking-wider">Starting From</p>
                    <p className="text-lg font-extrabold font-mono tabular-nums text-[#FFD166]">
                      ₹{(featuredVehicle?.baseFare || 2800).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>

        {/* FLOATING PILL-ROUNDED QUICK BOOKING BAR (Straddling Hero Bottom) */}
        <div className="relative z-20 max-w-[1040px] mx-auto px-5 sm:px-8 mt-4 lg:mt-6">
          <form
            onSubmit={handleQuickBarSubmit}
            className="bg-white/95 backdrop-blur-xl rounded-3xl shadow-[0_24px_60px_-16px_rgba(15,23,42,0.25)] ring-1 ring-black/[0.04] border border-white p-3 sm:p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
          >
            <div className="md:col-span-4 px-2 lg:border-r lg:border-slate-100">
              <PlaceAutocompleteInput
                id="quick-pickup"
                label="Pickup location"
                compact
                value={quickPickup}
                placeholder="Airport, hotel, or address"
                onChangeText={setQuickPickup}
                onPlaceSelected={(place) => setQuickPickup(place.address)}
              />
            </div>

            <div className="md:col-span-4 px-2 lg:border-r lg:border-slate-100">
              <PlaceAutocompleteInput
                id="quick-destination"
                label="Destination"
                compact
                value={quickDest}
                placeholder="City, resort, or airport"
                onChangeText={setQuickDest}
                onPlaceSelected={(place) => setQuickDest(place.address)}
              />
            </div>

            <div className="md:col-span-2 px-2">
              <label htmlFor="quick-pickup-date" className="block mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                Pick-up date
              </label>
              <input
                id="quick-pickup-date"
                type="date"
                min={today}
                value={quickDate}
                onChange={(e) => setQuickDate(e.target.value)}
                aria-label="Pick-up date"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-[#111827] tabular-nums focus:border-[#8A6A2C] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                className="btn-amber-pill inline-flex w-full h-11 items-center justify-center gap-2 px-4 text-sm font-extrabold rounded-xl cursor-pointer whitespace-nowrap"
              >
                <span>Book Now</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* FLOATING 3-COLUMN SHOWCASE FLEET (Right beneath the floating search bar — matching reference rhythm) */}
      <FleetSection
        categories={categories}
        vehicles={vehicles}
        settings={settings}
        onSelectVehicleForBooking={handleSelectVehicle}
      />

      {/* HOW IT WORKS — FOLLOWING 3 WORKING STEPS (Signature 3 Circular Nodes + Curved Dashed Connectors) */}
      <section id="how-it-works" className="py-20 lg:py-24 bg-white">
        <div className="max-w-[1060px] mx-auto px-5 sm:px-8 text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate-400">
            HOW IT WORKS
          </p>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#111827] mt-2">
            Following 3 simple steps
          </h2>

          <div className="relative mt-14 grid grid-cols-1 md:grid-cols-3 gap-10 md:gap-8">
            {/* Subtle Curved Dashed Connector SVG on Desktop */}
            <svg
              aria-hidden="true"
              viewBox="0 0 800 80"
              fill="none"
              className="hidden md:block absolute top-3 left-1/2 -translate-x-1/2 w-[72%] h-16 pointer-events-none"
            >
              <path
                d="M 40 42 Q 190 6 355 42"
                stroke="#F59E0B"
                strokeOpacity="0.45"
                strokeWidth="2"
                strokeDasharray="6 6"
              />
              <path
                d="M 445 42 Q 610 74 760 42"
                stroke="#F59E0B"
                strokeOpacity="0.45"
                strokeWidth="2"
                strokeDasharray="6 6"
              />
            </svg>

            {HOW_IT_WORKS.map((step, index) => {
              const Icon = step.icon;
              return (
                <div key={step.id || `how-step-${index}`} className="relative z-10 flex flex-col items-center">
                  <div
                    className={`w-[74px] h-[74px] rounded-full flex items-center justify-center transition-transform duration-200 hover:scale-105 ${
                      step.highlighted
                        ? 'bg-gradient-to-br from-[#FFC300] to-[#F48C06] text-white shadow-[0_14px_30px_-6px_rgba(245,158,11,0.55)]'
                        : 'bg-white text-[#F59E0B] shadow-[0_14px_34px_-6px_rgba(15,23,42,0.12)] border border-slate-100'
                    }`}
                  >
                    <Icon className="w-7 h-7" />
                  </div>
                  <h3 className="text-lg font-bold text-[#111827] mt-6">{step.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-500 mt-2 max-w-[260px] leading-relaxed">
                    {step.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SERVICES, WHY CHOOSE US, TESTIMONIALS & DASHED-BORDER CONTACT REQUEST CARD */}
      <LandingSections
        settings={settings}
        testimonials={testimonials}
        onOpenBookingForService={handleSelectService}
      />

      {/* CLEAN MINIMAL WHITE FOOTER */}
      <Footer
        settings={settings}
        onOpenLegal={(doc) => setLegalDoc(doc)}
        onOpenTracker={() => {
          setTrackerBookingId('');
          setTrackerOpen(true);
        }}
        onOpenCustomerAuth={() => {
          if (customer) setView('customer-dashboard');
          else {
            setAuthInitialTab('login');
            setAuthInitialEmail('');
            setAuthModalOpen(true);
          }
        }}
        onOpenAdminPortal={() => setView('admin-portal')}
      />

      {/* FLOATING WHATSAPP CONCIERGE */}
      <FloatingWhatsApp whatsappNumber={settings.whatsappNumber} brandName={settings.brandName} />

      {/* BOOKING ENQUIRY POPUP MODAL */}
      <BookingEnquiryModal
        open={bookingModalOpen}
        vehicles={vehicles}
        settings={settings}
        prefill={bookingPrefill}
        onClose={() => setBookingModalOpen(false)}
        onOpenDashboard={() => setView('customer-dashboard')}
        onOpenCreateAccount={(email) => {
          setAuthInitialTab('register');
          setAuthInitialEmail(email);
          setAuthModalOpen(true);
        }}
        onOpenTracker={(bookingId) => {
          setTrackerBookingId(bookingId);
          setTrackerOpen(true);
        }}
      />

      {/* OTHER MODALS */}
      <CustomerAuthModal
        open={authModalOpen}
        initialTab={authInitialTab}
        initialEmail={authInitialEmail}
        integrations={integrations}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={() => {
          setAuthModalOpen(false);
          setView('customer-dashboard');
        }}
        onSwitchToAdmin={() => setView('admin-portal')}
      />

      <TrackBookingModal
        open={trackerOpen}
        initialBookingId={trackerBookingId}
        settings={settings}
        onClose={() => setTrackerOpen(false)}
      />

      <LegalModal
        doc={legalDoc}
        settings={settings}
        onClose={() => setLegalDoc(null)}
      />
    </div>
  );
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  return (
    <APIProvider apiKey={mapsApiKey} language="en" region="IN">
      <AuthProvider>
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        <NandiniTravelApp />
      </AuthProvider>
    </APIProvider>
  );
}
