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
    <div className="bg-[#09090B] text-white border border-[#242429] rounded-lg overflow-hidden flex flex-col h-full">
      <div className="px-5 py-4 border-b border-[#242429] flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.16em] text-[#C6A15B]">
            Live Route Intelligence
          </p>
          <h3 className="font-serif-display text-xl font-semibold text-white mt-0.5">
            Chauffeur Route &amp; Fare Estimator
          </h3>
        </div>
        <Navigation className="w-5 h-5 text-[#C6A15B] shrink-0" />
      </div>

      {/* Interactive Google Map with explicit height */}
      <div className="relative h-[320px] lg:h-[360px] w-full bg-[#121215]">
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
              origin={originVal}
              destination={destinationVal}
              originKey={originKey}
              destinationKey={destinationKey}
              onResult={setRawRoute}
              onLoading={setLoading}
              onError={setRouteError}
            />
          </GoogleMap>
        ) : (
          <div className="w-full h-full flex items-center justify-center p-6 text-center text-xs text-neutral-400">
            Google Maps API key not loaded yet. Enter pickup and destination in the form to submit your enquiry.
          </div>
        )}

        {loading && (
          <div className="absolute top-3 left-3 bg-[#09090B]/90 border border-[#C6A15B]/40 text-xs text-[#C6A15B] px-3 py-1.5 rounded-md">
            Calculating optimal driving route...
          </div>
        )}
      </div>

      {/* Live Route Telemetry Strip */}
      <div className="p-5 flex-1 flex flex-col justify-between gap-4 bg-[#0D0D10]">
        {routeError ? (
          <div className="flex items-start gap-2 text-xs text-amber-300/90">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{routeError}</span>
          </div>
        ) : billedKm !== null && durationText && indicativeFare !== null ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-[#15151A] border border-[#242429] rounded-md p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-neutral-400">
                  <RouteIcon className="w-3.5 h-3.5 text-[#C6A15B]" />
                  <span>{journeyType === 'Round Trip' ? 'Total Distance' : 'Distance'}</span>
                </div>
                <p className="font-mono text-lg font-semibold text-white mt-1 tabular-nums">
                  {billedKm} km
                </p>
              </div>
              <div className="bg-[#15151A] border border-[#242429] rounded-md p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-neutral-400">
                  <Clock className="w-3.5 h-3.5 text-[#C6A15B]" />
                  <span>Drive Time</span>
                </div>
                <p className="font-mono text-base font-semibold text-white mt-1 tabular-nums truncate">
                  {durationText}
                </p>
              </div>
              <div className="bg-[#15151A] border border-[#C6A15B]/40 rounded-md p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-[#C6A15B]">
                  <IndianRupee className="w-3.5 h-3.5" />
                  <span>Est. Fare</span>
                </div>
                <p className="font-mono text-lg font-semibold text-[#C6A15B] mt-1 tabular-nums">
                  ₹{indicativeFare.toLocaleString('en-IN')}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-neutral-400 leading-relaxed">
              Indicative fare based on {selectedVehicle ? `${selectedVehicle.name} (₹${ratePerKm}/km)` : `standard ₹${ratePerKm}/km tariff`}. Final quote including tolls &amp; permits is confirmed by our Admin Desk.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-sm font-medium text-neutral-200">
              Select Pickup &amp; Destination to Preview Your Journey
            </p>
            <p className="text-xs text-neutral-400 leading-relaxed">
              Live Google Maps autocomplete calculates highway distance, driving time, and an indicative chauffeur tariff automatically before you submit.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
