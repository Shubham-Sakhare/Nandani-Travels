import { useEffect, useRef, useState } from 'react';
import { Map as GoogleMap, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { Navigation, Clock, Route as RouteIcon, IndianRupee, AlertCircle } from 'lucide-react';
import type { JourneyType, Vehicle } from '../../types/index.ts';
import { isMapsQuotaError } from '../../hooks/useAutocompleteSuggestions.ts';

export interface ComputedRouteSummary {
  distanceKm: number;
  durationText: string;
  estimatedPrice: number;
}

interface RouteMapPreviewProps {
  pickupText: string;
  pickupLocation: google.maps.LatLngLiteral | null;
  destinationText: string;
  destinationLocation: google.maps.LatLngLiteral | null;
  journeyType: JourneyType;
  selectedVehicle: Vehicle | null;
  onRouteComputed?: (summary: ComputedRouteSummary | null) => void;
}

function formatDuration(millis: number): string {
  const totalMinutes = Math.max(1, Math.round(millis / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins} mins`;
  if (mins === 0) return `${hours} hr`;
  return `${hours} hr ${mins} mins`;
}

function serializeEndpoint(
  location: google.maps.LatLngLiteral | null,
  text: string
): string {
  if (location && Number.isFinite(location.lat) && Number.isFinite(location.lng)) {
    return `${location.lat.toFixed(5)},${location.lng.toFixed(5)}`;
  }
  const trimmed = text.trim();
  return trimmed.length >= 3 ? trimmed : '';
}

interface RouteLayerProps {
  origin: string | google.maps.LatLngLiteral | null;
  destination: string | google.maps.LatLngLiteral | null;
  originKey: string;
  destinationKey: string;
  onResult: (data: { distanceMeters: number; durationMillis: number } | null) => void;
  onLoading: (loading: boolean) => void;
  onError: (err: string | null) => void;
}

function RouteLayer({
  origin,
  destination,
  originKey,
  destinationKey,
  onResult,
  onLoading,
  onError,
}: RouteLayerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const markerLib = useMapsLibrary('marker');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const markersRef = useRef<google.maps.marker.AdvancedMarkerElement[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const originRef = useRef(origin);
  const destinationRef = useRef(destination);
  const onResultRef = useRef(onResult);
  const onLoadingRef = useRef(onLoading);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    originRef.current = origin;
    destinationRef.current = destination;
    onResultRef.current = onResult;
    onLoadingRef.current = onLoading;
    onErrorRef.current = onError;
  });

  const clearOverlays = () => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    markersRef.current.forEach((m) => {
      m.map = null;
    });
    markersRef.current = [];
  };

  useEffect(() => {
    if (!originKey || !destinationKey) {
      clearOverlays();
      lastFetchedKeyRef.current = null;
      onResultRef.current(null);
      onErrorRef.current(null);
      onLoadingRef.current(false);
      return;
    }

    if (!routesLib || !markerLib || !map) {
      return;
    }

    const requestKey = `${originKey}=>${destinationKey}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      markersRef.current.forEach((m) => {
        if (m.map !== map) m.map = map;
      });
      return;
    }

    let cancelled = false;

    const timerId = window.setTimeout(() => {
      if (cancelled || !originRef.current || !destinationRef.current) return;

      clearOverlays();
      lastFetchedKeyRef.current = requestKey;
      onErrorRef.current(null);
      onLoadingRef.current(true);

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: originRef.current,
        destination: destinationRef.current,
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      };

      routesLib.Route.computeRoutes(request)
        .then(async ({ routes }) => {
          if (cancelled) return;
          onLoadingRef.current(false);

          const primaryRoute = routes?.[0];
          if (!primaryRoute) {
            onResultRef.current(null);
            onErrorRef.current('No driving route found between these locations.');
            return;
          }

          // Render crisp obsidian border + champagne gold route line
          const outlineLines = primaryRoute.createPolylines();
          const goldLines = primaryRoute.createPolylines();

          outlineLines.forEach((line) => {
            line.setOptions({
              strokeColor: '#09090B',
              strokeOpacity: 0.75,
              strokeWeight: 7,
              zIndex: 1,
            });
            line.setMap(map);
          });

          goldLines.forEach((line) => {
            line.setOptions({
              strokeColor: '#C6A15B',
              strokeOpacity: 1,
              strokeWeight: 4,
              zIndex: 2,
            });
            line.setMap(map);
          });

          polylinesRef.current = [...outlineLines, ...goldLines];

          if (primaryRoute.viewport) {
            map.fitBounds(primaryRoute.viewport, 48);
          }

          onResultRef.current({
            distanceMeters: primaryRoute.distanceMeters ?? 0,
            durationMillis: primaryRoute.durationMillis ?? 0,
          });

          // Render origin & destination waypoint markers via native async Routes helper
          if (typeof primaryRoute.createWaypointAdvancedMarkers === 'function') {
            const waypointMarkers = await primaryRoute.createWaypointAdvancedMarkers();
            if (cancelled) {
              waypointMarkers.forEach((marker) => {
                marker.map = null;
              });
              return;
            }
            waypointMarkers.forEach((marker) => {
              marker.map = map;
            });
            markersRef.current = waypointMarkers;
          }
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          onLoadingRef.current(false);
          onResultRef.current(null);
          if (isMapsQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          onErrorRef.current('Select suggestions from the dropdown or enter full city names to preview the route.');
        });
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [routesLib, markerLib, map, originKey, destinationKey]);

  useEffect(() => {
    return () => {
      clearOverlays();
    };
  }, []);

  return null;
}

export function RouteMapPreview({
  pickupText,
  pickupLocation,
  destinationText,
  destinationLocation,
  journeyType,
  selectedVehicle,
  onRouteComputed,
}: RouteMapPreviewProps) {
  const [rawRoute, setRawRoute] = useState<{ distanceMeters: number; durationMillis: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const originKey = serializeEndpoint(pickupLocation, pickupText);
  const destinationKey = serializeEndpoint(destinationLocation, destinationText);

  const originVal: string | google.maps.LatLngLiteral | null =
    pickupLocation || (pickupText.trim().length >= 3 ? pickupText.trim() : null);
  const destinationVal: string | google.maps.LatLngLiteral | null =
    destinationLocation || (destinationText.trim().length >= 3 ? destinationText.trim() : null);

  const oneWayKm = rawRoute ? Math.max(1, Math.round(rawRoute.distanceMeters / 1000)) : null;
  const billedKm = oneWayKm !== null ? (journeyType === 'Round Trip' ? oneWayKm * 2 : oneWayKm) : null;
  const durationText = rawRoute ? formatDuration(rawRoute.durationMillis) : null;

  const ratePerKm = selectedVehicle?.ratePerKm ?? 20;
  const baseFare = selectedVehicle?.baseFare ?? 2500;
  const indicativeFare =
    billedKm !== null
      ? Math.max(baseFare, Math.round(billedKm * ratePerKm))
      : null;

  const onRouteComputedRef = useRef(onRouteComputed);
  useEffect(() => {
    onRouteComputedRef.current = onRouteComputed;
  });

  useEffect(() => {
    if (billedKm !== null && durationText && indicativeFare !== null) {
      onRouteComputedRef.current?.({
        distanceKm: billedKm,
        durationText,
        estimatedPrice: indicativeFare,
      });
    } else {
      onRouteComputedRef.current?.(null);
    }
  }, [billedKm, durationText, indicativeFare]);

  const hasApiKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);

  return (
    <div className="flex flex-col h-full overflow-hidden"
      style={{ background: 'white', borderRadius: '20px', border: '1px solid rgba(255,255,255,0.8)', boxShadow: '0 2px 16px rgba(10,22,40,0.07)' }}>

      {/* Header */}
      <div className="relative shrink-0 overflow-hidden px-5 py-4 flex items-center justify-between gap-3"
        style={{ background: 'linear-gradient(135deg, #0A1628 0%, #0D2347 40%, #1A3A6E 100%)', borderRadius: '20px 20px 0 0' }}>
        {/* Gold top edge */}
        <div className="absolute top-0 left-0 right-0 h-[2px]"
          style={{ background: 'linear-gradient(90deg, transparent, #D4AF37 30%, #F5C842 50%, #D4AF37 70%, transparent)' }} />
        {/* Glow */}
        <div className="absolute -top-6 right-16 w-32 h-20 rounded-full pointer-events-none opacity-20"
          style={{ background: 'radial-gradient(ellipse, #D4AF37, transparent 70%)' }} />

        <div className="relative z-10">
          <div className="flex items-center gap-1.5 mb-0.5">
            <div className="flex items-end gap-0.5 h-3">
              {[0.5, 0.75, 1, 0.75].map((h, i) => (
                <div key={i} className="w-1 rounded-full" style={{ height: `${h * 12}px`, background: '#D4AF37', opacity: 0.8 }} />
              ))}
            </div>
            <span className="text-[9px] font-black uppercase tracking-[0.2em]" style={{ color: '#D4AF37' }}>
              Live Route Intelligence
            </span>
          </div>
          <h3 className="text-base font-black text-white leading-tight">
            Chauffeur Route &amp; Fare Estimator
          </h3>
        </div>
        <Navigation className="w-5 h-5 relative z-10 shrink-0 opacity-70" style={{ color: '#D4AF37' }} />
      </div>

      {/* Map */}
      <div className="relative w-full bg-slate-100" style={{ height: '280px' }}>
        {hasApiKey ? (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={{ lat: 20.5937, lng: 78.9629 }}
            defaultZoom={5}
            gestureHandling="cooperative"
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            className="w-full h-full"
          >
            <RouteLayer
              origin={originVal} destination={destinationVal}
              originKey={originKey} destinationKey={destinationKey}
              onResult={setRawRoute} onLoading={setLoading} onError={setRouteError}
            />
          </GoogleMap>
        ) : (
          <div className="w-full h-full flex items-center justify-center p-6">
            <div className="text-center space-y-2">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto"
                style={{ background: 'linear-gradient(135deg, #EEF1FA, #E8EDFF)' }}>
                <Navigation className="w-6 h-6" style={{ color: '#1A3A6E' }} />
              </div>
              <p className="text-xs text-slate-500 leading-relaxed max-w-[200px]">
                Google Maps API key not loaded. Enter locations to submit your enquiry.
              </p>
            </div>
          </div>
        )}
        {loading && (
          <div className="absolute top-3 left-3 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold shadow-sm"
            style={{ background: 'rgba(255,255,255,0.95)', color: '#1A3A6E', border: '1px solid #E2E8F0' }}>
            <div className="w-3 h-3 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: '#1A3A6E', borderTopColor: 'transparent' }} />
            Calculating route...
          </div>
        )}
      </div>

      {/* Stats + trust */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-4 bg-white">
        {routeError ? (
          <div className="flex items-start gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
            <span>{routeError}</span>
          </div>
        ) : billedKm !== null && durationText && indicativeFare !== null ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { icon: RouteIcon, label: journeyType === 'Round Trip' ? 'Total Dist.' : 'Distance', value: `${billedKm} km`, gold: false },
                { icon: Clock, label: 'Drive Time', value: durationText, gold: false },
                { icon: IndianRupee, label: 'Est. Fare', value: `₹${indicativeFare.toLocaleString('en-IN')}`, gold: true },
              ].map(({ icon: Icon, label: lbl, value, gold }) => (
                <div key={lbl} className="rounded-xl p-3 border"
                  style={gold
                    ? { background: 'linear-gradient(135deg, #FFFBEB, #FEF3C7)', borderColor: 'rgba(245,158,11,0.4)' }
                    : { background: '#F8FAFC', borderColor: '#E2E8F0' }}>
                  <div className="flex items-center gap-1 mb-1 text-[9px] font-black uppercase tracking-widest"
                    style={{ color: gold ? '#B45309' : '#94A3B8' }}>
                    <Icon className="w-3 h-3" />
                    {lbl}
                  </div>
                  <p className="font-mono font-black tabular-nums text-sm truncate"
                    style={{ color: gold ? '#D97706' : '#1E293B' }}>
                    {value}
                  </p>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-slate-400 leading-relaxed">
              Based on {selectedVehicle ? `${selectedVehicle.name} (₹${ratePerKm}/km)` : `₹${ratePerKm}/km`}. Final fare includes tolls &amp; permits — confirmed by Admin Desk.
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
            <p className="text-sm font-black text-slate-800">Select Pickup &amp; Destination</p>
            <p className="text-xs text-slate-500 leading-relaxed">
              Get estimated fare, travel time, and route details for your journey with our premium chauffeur service.
            </p>
          </div>
        )}

        {/* Trust badges */}
        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100">
          {[
            { emoji: '🛡️', label: 'Trusted Service' },
            { emoji: '⏱️', label: 'On-Time Travel' },
            { emoji: '🎧', label: '24×7 Support' },
          ].map(({ emoji, label: lbl }) => (
            <div key={lbl} className="flex flex-col items-center gap-1.5 py-2 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-lg">{emoji}</span>
              <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider text-center leading-tight">{lbl}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
