import React, { useState } from 'react';
import {
  Phone,
  Mail,
  MapPin,
  MessageCircle,
  Clock,
  CheckCircle2,
  AlertCircle,
  Star,
  ArrowRight,
  ShieldCheck,
  Car,
  Sparkles,
  Headphones,
} from 'lucide-react';
import type { JourneyType, Testimonial, WebsiteSettings } from '../types/index.ts';
import { apiRequest, buildWhatsAppLink } from '../lib/api.ts';

interface LandingSectionsProps {
  settings: WebsiteSettings;
  testimonials: Testimonial[];
  onOpenBookingForService: (journeyType?: JourneyType) => void;
}

const SERVICES: { num: string; title: string; desc: string; journeyType: JourneyType }[] = [
  {
    num: '01',
    title: 'Airport Pickup & Drop',
    desc: 'Flight-tracked terminal pickups with complimentary buffer wait, luggage care, and seamless hotel or home transfers.',
    journeyType: 'One Way',
  },
  {
    num: '02',
    title: 'Local City Travel',
    desc: 'Flexible 8-hour and 12-hour chauffeur packages for meetings, events, shopping itineraries, and city schedules.',
    journeyType: 'Local',
  },
  {
    num: '03',
    title: 'Outstation Trips',
    desc: 'Comfortable intercity touring across major highways with seasoned route chauffeurs and spacious luggage capacity.',
    journeyType: 'Outstation',
  },
  {
    num: '04',
    title: 'One Way Drops',
    desc: 'Direct point-to-point intercity transfers without unnecessary round-trip surcharges on popular corridors.',
    journeyType: 'One Way',
  },
  {
    num: '05',
    title: 'Round Trips & Family Holidays',
    desc: 'Multi-day vehicle and chauffeur retention for weekend getaways, family pilgrimages, and destination weddings.',
    journeyType: 'Round Trip',
  },
  {
    num: '06',
    title: 'Corporate Travel',
    desc: 'Centralized executive dispatch, GST billing documentation, and coordinated multi-car fleets for teams and delegations.',
    journeyType: 'Local',
  },
];

const WHY_CHOOSE_US = [
  {
    icon: ShieldCheck,
    title: 'Verified Professional Chauffeurs',
    detail: 'Background-checked, uniformed drivers with 9+ years of highway & city experience.',
  },
  {
    icon: Car,
    title: 'Clean, Late-Model Fleet',
    detail: 'Sanitized sedans, SUVs, Innova Crysta & Tempo Travellers inspected before every trip.',
  },
  {
    icon: Sparkles,
    title: '15-Min Early Arrival Standard',
    detail: 'Vehicle number and chauffeur phone shared ahead of pickup with live WhatsApp updates.',
  },
  {
    icon: Headphones,
    title: '24/7 Direct Dispatch Support',
    detail: 'Speak directly with our desk anytime on phone, WhatsApp, or email before and during travel.',
  },
];

export function LandingSections({ settings, testimonials, onOpenBookingForService }: LandingSectionsProps) {
  const [contactForm, setContactForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    subject: 'Travel Callback Request',
    message: '',
  });
  const [sending, setSending] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactSuccess, setContactSuccess] = useState<string | null>(null);

  async function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    setContactError(null);
    setContactSuccess(null);
    setSending(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/contact', {
        method: 'POST',
        body: {
          ...contactForm,
          email: contactForm.email.trim() || 'callback@nandinitravel.com',
          subject: contactForm.subject.trim() || 'Travel Callback Request',
          message: contactForm.message.trim() || 'Please call me back regarding a car booking enquiry.',
        },
      });
      setContactSuccess(res.message);
      setContactForm({
        fullName: '',
        email: '',
        phone: '',
        subject: 'Travel Callback Request',
        message: '',
      });
    } catch (err: any) {
      setContactError(err?.message || 'Unable to submit message. Please verify your name and phone number.');
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      {/* SERVICES SECTION — Bright Airy Floating Cards */}
      <section id="services" className="py-20 bg-[#F8FAFC] border-y border-slate-100">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#F59E0B]">
              Tailored Mobility
            </p>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#111827] mt-2">
              Our Travel Services
            </h2>
            <p className="text-sm text-slate-500 mt-3 leading-relaxed">
              Reliable chauffeur-driven solutions designed for airport transfers, business schedules, and outstation holidays.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SERVICES.map((svc) => (
              <div
                key={svc.num}
                className="bg-white rounded-[20px] p-7 border border-slate-100 shadow-[0_12px_35px_-12px_rgba(15,23,42,0.06)] hover:shadow-[0_20px_45px_-12px_rgba(15,23,42,0.11)] hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-5"
              >
                <div>
                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-amber-50 text-[#D97706] font-mono text-xs font-bold tabular-nums">
                    {svc.num}
                  </span>
                  <h3 className="text-lg font-extrabold text-[#111827] mt-4">
                    {svc.title}
                  </h3>
                  <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                    {svc.desc}
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenBookingForService(svc.journeyType)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D97706] hover:text-[#B45309] transition-colors cursor-pointer"
                  >
                    <span>Book this service</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* WHY CHOOSE US & CLIENT TESTIMONIALS */}
      <section id="about" className="py-20 bg-white">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 space-y-20">
          {/* Why Choose Us 4-Column Row */}
          <div>
            <div className="text-center max-w-2xl mx-auto mb-12">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate-400">
                Why Choose {settings.brandName}
              </p>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#111827] mt-2">
                {settings.aboutHeading}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {WHY_CHOOSE_US.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="bg-[#F8FAFC] rounded-[20px] p-6 border border-slate-100 space-y-3"
                  >
                    <div className="w-11 h-11 rounded-full bg-white shadow-sm border border-slate-100 flex items-center justify-center text-[#F59E0B]">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold text-[#111827]">{item.title}</h3>
                    <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Client Voices */}
          {testimonials.length > 0 && (
            <div>
              <div className="text-center max-w-xl mx-auto mb-10">
                <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#F59E0B]">
                  Reviews
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#111827] mt-1.5">
                  Trusted by Executives &amp; Families
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {testimonials.map((t) => (
                  <blockquote
                    key={t.id}
                    className="bg-white rounded-[22px] p-7 border border-slate-100 shadow-[0_14px_38px_-14px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center gap-0.5 text-[#F59E0B]" aria-label={`${t.rating} out of 5 stars`}>
                        {Array.from({ length: t.rating }).map((_, idx) => (
                          <Star key={idx} className="w-4 h-4 fill-current" />
                        ))}
                      </div>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        &ldquo;{t.quote}&rdquo;
                      </p>
                    </div>
                    <footer className="pt-4 border-t border-slate-100">
                      <p className="text-sm font-bold text-[#111827]">{t.customerName}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{t.roleOrCompany}</p>
                      <p className="text-xs font-semibold text-[#D97706] mt-1">{t.tripRoute}</p>
                    </footer>
                  </blockquote>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SIGNATURE DASHED-BORDER "STILL HAVE A QUESTION?" REQUEST CARD (Inspired by Reference Bottom Banner) */}
      <section id="contact" className="pt-4 pb-20 bg-white">
        <div className="max-w-[1060px] mx-auto px-5 sm:px-8">
          <div className="rounded-[28px] border-2 border-dashed border-[#F59E0B]/40 bg-white p-7 sm:p-11 lg:p-12 shadow-[0_20px_55px_-18px_rgba(15,23,42,0.07)] grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left Warm Sunlit Concierge Info Panel */}
            <div className="lg:col-span-6 relative rounded-[22px] bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7]/60 to-[#F8FAFC] p-7 sm:p-8 space-y-6 border border-amber-100">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D97706]">
                  24/7 Direct Concierge
                </p>
                <h3 className="text-2xl font-extrabold text-[#111827] mt-1.5">
                  Speak With Our Dispatch Desk
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
                  Need a custom multi-day itinerary, corporate rate card, or wedding fleet? Reach us instantly.
                </p>
              </div>

              <div className="space-y-3.5 text-sm">
                <a
                  href={`tel:${settings.contactPhone.replace(/\s+/g, '')}`}
                  className="flex items-center gap-3.5 p-3 rounded-2xl bg-white/90 hover:bg-white shadow-xs transition-colors group"
                >
                  <span className="w-9 h-9 rounded-full bg-amber-100 text-[#D97706] inline-flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="text-[11px] font-medium text-slate-400">Call Dispatch</p>
                    <p className="font-bold text-[#111827] group-hover:text-[#D97706] tabular-nums">
                      {settings.contactPhone}
                    </p>
                  </div>
                </a>

                <a
                  href={buildWhatsAppLink(settings.whatsappNumber, `Hello ${settings.brandName}, I have a travel enquiry.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3.5 p-3 rounded-2xl bg-white/90 hover:bg-white shadow-xs transition-colors group"
                >
                  <span className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 inline-flex items-center justify-center shrink-0">
                    <MessageCircle className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="text-[11px] font-medium text-slate-400">WhatsApp Concierge</p>
                    <p className="font-bold text-[#111827] group-hover:text-emerald-700 tabular-nums">
                      Chat on WhatsApp &rarr;
                    </p>
                  </div>
                </a>

                <a
                  href={`mailto:${settings.contactEmail}`}
                  className="flex items-center gap-3.5 p-3 rounded-2xl bg-white/90 hover:bg-white shadow-xs transition-colors group"
                >
                  <span className="w-9 h-9 rounded-full bg-slate-100 text-slate-700 inline-flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-400">Email</p>
                    <p className="font-bold text-[#111827] group-hover:text-[#D97706] truncate">
                      {settings.contactEmail}
                    </p>
                  </div>
                </a>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#F59E0B]" />
                  {settings.operatingHours}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#F59E0B]" />
                  {settings.businessAddress.split(',').slice(-2).join(',').trim()}
                </span>
              </div>
            </div>

            {/* Right Clean Pill-Input Callback / Enquiry Form */}
            <div className="lg:col-span-6 space-y-5">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#111827]">
                  Still have a question?
                </h2>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400 mt-1">
                  SEND A REQUEST
                </p>
              </div>

              {contactError && (
                <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{contactError}</span>
                </div>
              )}

              {contactSuccess && (
                <div className="flex items-start gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{contactSuccess}</span>
                </div>
              )}

              <form onSubmit={handleContactSubmit} className="space-y-3.5">
                <div>
                  <input
                    id="ct-name"
                    type="text"
                    required
                    value={contactForm.fullName}
                    onChange={(e) => setContactForm((f) => ({ ...f, fullName: e.target.value }))}
                    placeholder="Your name *"
                    aria-label="Your name"
                    className="w-full px-5 py-3 text-sm bg-[#F8FAFC] border border-slate-200/80 rounded-full text-[#111827] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <input
                    id="ct-phone"
                    type="tel"
                    required
                    value={contactForm.phone}
                    onChange={(e) => setContactForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="Phone number *"
                    aria-label="Phone number"
                    className="w-full px-5 py-3 text-sm bg-[#F8FAFC] border border-slate-200/80 rounded-full text-[#111827] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 tabular-nums"
                  />
                  <input
                    id="ct-email"
                    type="email"
                    value={contactForm.email}
                    onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="Email (optional)"
                    aria-label="Email address"
                    className="w-full px-5 py-3 text-sm bg-[#F8FAFC] border border-slate-200/80 rounded-full text-[#111827] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20"
                  />
                </div>
                <div>
                  <textarea
                    id="ct-message"
                    rows={3}
                    value={contactForm.message}
                    onChange={(e) => setContactForm((f) => ({ ...f, message: e.target.value }))}
                    placeholder="Your travel dates, pickup city, or question (optional)"
                    aria-label="Message"
                    className="w-full px-5 py-3 text-sm bg-[#F8FAFC] border border-slate-200/80 rounded-2xl text-[#111827] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sending}
                  className="btn-amber-pill w-full py-3.5 px-6 text-sm font-bold rounded-full cursor-pointer disabled:opacity-60"
                >
                  {sending ? 'Sending Request...' : 'Send'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
