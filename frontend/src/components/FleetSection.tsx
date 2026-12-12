import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Car,
  MessageCircle,
  Maximize2,
  X,
  Users,
  Briefcase,
  Gauge,
  Fuel,
  Tag,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { Vehicle, VehicleCategory, WebsiteSettings } from '../types/index.ts';
import { buildWhatsAppLink } from '../lib/api.ts';

interface FleetSectionProps {
  categories: VehicleCategory[];
  vehicles: Vehicle[];
  settings: WebsiteSettings;
  onSelectVehicleForBooking: (vehicleLabel: string) => void;
}

type SeatFilter = 'all' | '4-5' | '6-7' | '12+';
const INITIAL_VEHICLE_LIMIT = 6;

export function FleetSection({
  categories,
  vehicles,
  settings,
  onSelectVehicleForBooking,
}: FleetSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [seatFilter, setSeatFilter] = useState<SeatFilter>('all');
  const [showAllVehicles, setShowAllVehicles] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});
  const [previewVehicle, setPreviewVehicle] = useState<Vehicle | null>(null);

  useEffect(() => {
    if (!previewVehicle) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewVehicle(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewVehicle]);

  const filteredVehicles = useMemo(() => {
    return vehicles
      .filter((v) => {
        if (selectedCategory !== 'All' && v.categoryName !== selectedCategory) return false;
        if (seatFilter === '4-5' && v.seatingCapacity > 5) return false;
        if (seatFilter === '6-7' && (v.seatingCapacity < 6 || v.seatingCapacity > 8)) return false;
        if (seatFilter === '12+' && v.seatingCapacity < 9) return false;
        return true;
      })
      .sort((a, b) => Number(b.isAvailable) - Number(a.isAvailable));
  }, [vehicles, selectedCategory, seatFilter]);

  const visibleVehicles = showAllVehicles
    ? filteredVehicles
    : filteredVehicles.slice(0, INITIAL_VEHICLE_LIMIT);

  function selectCategory(category: string) {
    setSelectedCategory(category);
    setShowAllVehicles(false);
  }

  function selectSeatFilter(filter: SeatFilter) {
    setSeatFilter(filter);
    setShowAllVehicles(false);
  }

  return (
    <section id="vehicles" className="pt-10 pb-20 lg:pb-24 bg-white">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        {/* Clean Minimal Filter Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-10">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#F59E0B]">
              Our Fleet
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#111827] mt-1">
              Choose Your Ideal Ride
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-full">
              <button
                type="button"
                onClick={() => selectCategory('All')}
                className={`px-4 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer whitespace-nowrap ${
                  selectedCategory === 'All'
                    ? 'bg-[#111827] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#111827]'
                }`}
              >
                All
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => selectCategory(cat.name)}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer whitespace-nowrap ${
                    selectedCategory === cat.name
                      ? 'bg-[#111827] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#111827]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 text-xs">
              {(
                [
                  { id: 'all', label: 'Any Seats' },
                  { id: '4-5', label: '4–5' },
                  { id: '6-7', label: '6–7' },
                  { id: '12+', label: '12+' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => selectSeatFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    seatFilter === opt.id
                      ? 'bg-amber-100 text-amber-800'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 3-Column Floating White Showcase Vehicle Cards (Inspired by Reference) */}
        {filteredVehicles.length === 0 ? (
          <div className="py-16 text-center rounded-[24px] bg-slate-50 border border-slate-100 space-y-3">
            <p className="text-xl font-bold text-[#111827]">No vehicles match this filter</p>
            <p className="text-sm text-slate-500">
              Try clearing your category or seating filter to see all available vehicles.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSeatFilter('all');
                setShowAllVehicles(false);
              }}
              className="btn-amber-pill px-6 py-2.5 text-xs font-bold rounded-full cursor-pointer"
            >
              Show All Vehicles
            </button>
          </div>
        ) : (
          <>
            <div id="fleet-list" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 lg:gap-8">
            {visibleVehicles.map((vehicle) => {
              const waText = `Hello ${settings.brandName}, I would like to book the ${vehicle.name} (${vehicle.model}).`;
              const vehicleLabel = `${vehicle.name} (${vehicle.categoryName})`;

              return (
                <article
                  key={vehicle.id}
                  className="floating-fleet-card rounded-[24px] p-6 flex flex-col justify-between border border-slate-100/80"
                >
                  {/* Top Row: Name + Model Left | "From ₹Price" Right */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-lg font-extrabold text-[#111827] leading-tight truncate">
                        {vehicle.name}
                      </h3>
                      <p className="text-xs font-medium text-slate-400 mt-0.5 truncate">
                        {vehicle.model}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] font-medium text-slate-400 leading-none">From</p>
                      <p className="text-lg font-extrabold text-[#111827] tabular-nums mt-0.5 leading-tight">
                        ₹{vehicle.baseFare.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>

                  {/* Center Showcase Vehicle Photo */}
                  <button
                    type="button"
                    onClick={() => setPreviewVehicle(vehicle)}
                    aria-label={`Inspect ${vehicle.name} photo and specifications`}
                    className="group relative my-5 rounded-2xl overflow-hidden aspect-[16/10] bg-slate-50 w-full cursor-pointer"
                  >
                    {!brokenImages[vehicle.id] && vehicle.imageUrl ? (
                      <img
                        src={vehicle.imageUrl}
                        alt={`${vehicle.name} — ${vehicle.model}`}
                        referrerPolicy="no-referrer"
                        onError={() => setBrokenImages((prev) => ({ ...prev, [vehicle.id]: true }))}
                        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-400 p-4 text-center">
                        <Car className="w-10 h-10 text-[#F59E0B] mb-2" />
                        <p className="text-sm font-bold text-slate-700">{vehicle.name}</p>
                      </div>
                    )}
                    <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white/90 text-slate-700 shadow-sm opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center justify-center">
                      <Maximize2 className="w-3.5 h-3.5" />
                    </span>
                    {!vehicle.isAvailable && (
                      <span className="absolute bottom-2.5 left-2.5 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-black/70 text-white rounded-full">
                        On Request
                      </span>
                    )}
                  </button>

                  {/* Two-column specs keep full values readable on fleet cards. */}
                  <div className="grid grid-cols-2 gap-2 py-3 border-t border-slate-100">
                    {[
                      { label: 'Fuel', value: vehicle.fuelType, icon: Fuel },
                      { label: 'Transmission', value: vehicle.transmission, icon: Gauge },
                      { label: 'Passengers', value: `${vehicle.seatingCapacity} Seats`, icon: Users },
                      { label: 'Luggage', value: `${vehicle.luggageCapacity} Bags`, icon: Briefcase },
                      { label: 'Rate', value: `₹${vehicle.ratePerKm}/km`, icon: Tag },
                      ...(vehicle.ratePerKmAc != null
                        ? [{ label: 'AC Rate', value: `₹${vehicle.ratePerKmAc}/km`, icon: Tag }]
                        : []),
                      ...(vehicle.ratePerKmNonAc != null
                        ? [{ label: 'Non-AC', value: `₹${vehicle.ratePerKmNonAc}/km`, icon: Tag }]
                        : []),
                      ...(vehicle.driverBetta != null
                        ? [{ label: 'Driver Betta', value: `₹${vehicle.driverBetta}/day`, icon: Tag }]
                        : []),
                    ].map((spec) => {
                      const Icon = spec.icon;
                      return (
                        <div key={spec.label} className="flex min-w-0 items-center gap-2 rounded-xl bg-slate-50 px-2.5 py-2">
                          <Icon className={`h-4 w-4 shrink-0 ${spec.label === 'Rate' || spec.label === 'AC Rate' || spec.label === 'Non-AC' || spec.label === 'Driver Betta' ? 'text-[#D97706]' : 'text-slate-500'}`} />
                          <span className="min-w-0">
                            <span className="block text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                              {spec.label}
                            </span>
                            <span className="block break-words text-[11px] font-semibold leading-tight text-slate-700 tabular-nums">
                              {spec.value}
                            </span>
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Bottom Centered Golden-Amber Pill CTA + Quick WhatsApp */}
                  <div className="pt-4 flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onSelectVehicleForBooking(vehicleLabel)}
                      className="btn-amber-pill flex-1 max-w-[190px] py-2.5 px-6 text-sm font-bold rounded-full cursor-pointer whitespace-nowrap"
                    >
                      {vehicle.isAvailable ? 'Book' : 'Request'}
                    </button>
                    <a
                      href={buildWhatsAppLink(settings.whatsappNumber, waText)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="WhatsApp enquiry"
                      aria-label={`WhatsApp enquiry for ${vehicle.name}`}
                      className="w-10 h-10 rounded-full border border-slate-200 hover:border-[#F59E0B] hover:bg-amber-50 text-slate-600 hover:text-[#D97706] inline-flex items-center justify-center transition-colors shrink-0"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  </div>
                </article>
              );
            })}
            </div>
            {filteredVehicles.length > INITIAL_VEHICLE_LIMIT && (
              <div className="mt-9 flex flex-col items-center gap-3">
                <p className="text-xs font-medium text-slate-500">
                  Showing {visibleVehicles.length} of {filteredVehicles.length} vehicles
                </p>
                <button
                  type="button"
                  aria-expanded={showAllVehicles}
                  aria-controls="fleet-list"
                  onClick={() => setShowAllVehicles((showingAll) => !showingAll)}
                  className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-5 py-2.5 text-sm font-bold text-amber-900 transition-colors hover:bg-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
                >
                  {showAllVehicles ? 'View less' : 'View more'}
                  {showAllVehicles
                    ? <ChevronUp className="h-4 w-4" />
                    : <ChevronDown className="h-4 w-4" />}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Vehicle Photo & Specification Quick-View Lightbox */}
      <AnimatePresence>
        {previewVehicle && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-[#0F172A]/75 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setPreviewVehicle(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white rounded-[24px] max-w-3xl w-full overflow-hidden shadow-2xl border border-slate-100"
            >
              <div className="relative aspect-[16/9] bg-slate-900">
                {!brokenImages[previewVehicle.id] && previewVehicle.imageUrl ? (
                  <img
                    src={previewVehicle.imageUrl}
                    alt={`${previewVehicle.name} — ${previewVehicle.model}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
                    <Car className="w-12 h-12 text-[#F59E0B] mb-2" />
                    <p className="text-2xl font-bold text-white">{previewVehicle.name}</p>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewVehicle(null)}
                  aria-label="Close vehicle showcase"
                  className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-md inline-flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 sm:p-7 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#D97706]">
                      {previewVehicle.categoryName}
                      {!previewVehicle.isAvailable ? ' · On Request' : ' · Ready for Dispatch'}
                    </p>
                    <h3 className="text-2xl sm:text-3xl font-extrabold text-[#111827] mt-1">
                      {previewVehicle.name}
                    </h3>
                    <p className="text-sm text-slate-500">{previewVehicle.model}</p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-xs text-slate-400">Starting From</p>
                    <p className="font-mono text-2xl font-extrabold text-[#111827] tabular-nums">
                      ₹{previewVehicle.baseFare.toLocaleString('en-IN')}
                    </p>
                    <p className="text-xs font-mono font-semibold text-[#D97706] tabular-nums">
                      ₹{previewVehicle.ratePerKm}/km outstation reference
                    </p>
                    {previewVehicle.ratePerKmAc != null && (
                      <p className="text-xs font-mono font-semibold text-[#D97706] tabular-nums">
                        ₹{previewVehicle.ratePerKmAc}/km (AC)
                      </p>
                    )}
                    {previewVehicle.ratePerKmNonAc != null && (
                      <p className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
                        ₹{previewVehicle.ratePerKmNonAc}/km (Non-AC)
                      </p>
                    )}
                    {previewVehicle.driverBetta != null && (
                      <p className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
                        Driver Betta: ₹{previewVehicle.driverBetta}/day
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-100 text-xs">
                  <div className="flex items-center gap-2 text-slate-700">
                    <Users className="w-4 h-4 text-[#F59E0B] shrink-0" />
                    <span className="tabular-nums font-semibold">{previewVehicle.seatingCapacity} Passengers</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-700">
                    <Briefcase className="w-4 h-4 text-[#F59E0B] shrink-0" />
                    <span className="tabular-nums font-semibold">{previewVehicle.luggageCapacity} Suitcases</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-700">
                    <Gauge className="w-4 h-4 text-[#F59E0B] shrink-0" />
                    <span className="font-semibold">{previewVehicle.transmission}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-700">
                    <Fuel className="w-4 h-4 text-[#F59E0B] shrink-0" />
                    <span className="font-semibold">{previewVehicle.fuelType}</span>
                  </div>
                </div>

                {previewVehicle.features && (
                  <p className="text-sm text-slate-600 leading-relaxed pt-3 border-t border-slate-100">
                    <span className="font-bold text-[#111827]">Included Comforts: </span>
                    {previewVehicle.features}
                  </p>
                )}

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3">
                  <a
                    href={buildWhatsAppLink(
                      settings.whatsappNumber,
                      `Hello ${settings.brandName}, I would like to book the ${previewVehicle.name} (${previewVehicle.model}).`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-[#111827] border border-slate-200 hover:border-[#F59E0B] rounded-full transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 text-[#F59E0B]" />
                    <span>WhatsApp Enquiry</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      const label = `${previewVehicle.name} (${previewVehicle.categoryName})`;
                      setPreviewVehicle(null);
                      onSelectVehicleForBooking(label);
                    }}
                    className="btn-amber-pill inline-flex items-center gap-1.5 px-7 py-2.5 text-xs font-bold rounded-full cursor-pointer"
                  >
                    <span>Book {previewVehicle.name}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
