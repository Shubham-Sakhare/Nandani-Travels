import { useState, useRef, useEffect, useCallback } from 'react';
import { MapPin, Loader2 } from 'lucide-react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { isMapsQuotaError, useAutocompleteSuggestions } from '../../hooks/useAutocompleteSuggestions.ts';

export interface SelectedPlaceValue {
  address: string;
  location: google.maps.LatLngLiteral | null;
}

interface PlaceAutocompleteInputProps {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  required?: boolean;
  compact?: boolean;
  onChangeText: (text: string) => void;
  onPlaceSelected: (place: SelectedPlaceValue) => void;
}

interface ManagedLocationSuggestion {
  id: number;
  name: string;
  placeType: string;
  stateOrRegion: string;
  country: string;
  displayName: string;
}

export function PlaceAutocompleteInput({
  id,
  label,
  value,
  placeholder,
  required = false,
  compact = false,
  onChangeText,
  onPlaceSelected,
}: PlaceAutocompleteInputProps) {
  const placesLib = useMapsLibrary('places');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [focused, setFocused] = useState(false);
  const [suppressFetch, setSuppressFetch] = useState(false);
  const [managedSuggestions, setManagedSuggestions] = useState<ManagedLocationSuggestion[]>([]);
  const [managedLoading, setManagedLoading] = useState(false);
  const [managedError, setManagedError] = useState(false);

  const { suggestions, isLoading, resetSession } = useAutocompleteSuggestions(
    value,
    focused && !suppressFetch,
    'in'
  );

  useEffect(() => {
    const query = value.trim();
    if (!focused || suppressFetch || query.length < 2) {
      setManagedSuggestions([]);
      setManagedLoading(false);
      setManagedError(false);
      return;
    }

    const controller = new AbortController();
    const timerId = window.setTimeout(async () => {
      setManagedLoading(true);
      setManagedError(false);
      try {
        const response = await fetch(`/api/public/locations?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(payload?.error || `Place search failed (${response.status}).`);
        }
        setManagedSuggestions(payload.locations ?? []);
      } catch (err) {
        if (controller.signal.aborted) return;
        console.error('Saved place suggestions failed:', err);
        setManagedSuggestions([]);
        setManagedError(true);
      } finally {
        if (!controller.signal.aborted) setManagedLoading(false);
      }
    }, 250);

    return () => {
      window.clearTimeout(timerId);
      controller.abort();
    };
  }, [focused, suppressFetch, value]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const pred = suggestion.placePrediction;
      if (!pred) return;

      const fallbackText = pred.text.text;
      setSuppressFetch(true);
      setFocused(false);
      onChangeText(fallbackText);

      if (!placesLib) {
        onPlaceSelected({ address: fallbackText, location: null });
        resetSession();
        return;
      }

      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });

        const formatted = place.formattedAddress || fallbackText;
        const loc = place.location
          ? { lat: place.location.lat(), lng: place.location.lng() }
          : null;

        onChangeText(formatted);
        onPlaceSelected({ address: formatted, location: loc });
        resetSession();
      } catch (err: unknown) {
        if (isMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onPlaceSelected({ address: fallbackText, location: null });
        resetSession();
      }
    },
    [placesLib, onChangeText, onPlaceSelected, resetSession]
  );

  const showDropdown = focused && !suppressFetch && (
    suggestions.length > 0 || managedSuggestions.length > 0 || managedError
  );

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id}
        className="block mb-1.5 text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">
        {label}
      </label>
      <div className="relative">
        <MapPin className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          style={{ color: '#1A3A6E' }} />
        <input id={id} type="text" required={required} autoComplete="off" value={value}
          onFocus={() => setFocused(true)}
          onChange={(e) => { setSuppressFetch(false); onChangeText(e.target.value); }}
          placeholder={placeholder}
          className={`w-full pl-10 pr-9 py-2.5 text-sm bg-white rounded-xl text-slate-800 placeholder:text-slate-400
            border border-slate-200 shadow-[0_1px_3px_rgba(0,0,0,0.06)]
            focus:outline-none focus:border-[#1A3A6E] focus:ring-2 focus:ring-[#1A3A6E]/10 transition-all
            ${compact ? 'py-2' : 'py-2.5'}`}
        />
        {(isLoading || managedLoading) && (
          <Loader2 className="w-4 h-4 animate-spin absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: '#1A3A6E' }} />
        )}
      </div>
      {!compact && (
        <p className="mt-1 text-[10px] text-slate-400">
          Select a suggestion or type the full place name.
        </p>
      )}

      {showDropdown && (
        <ul role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white border border-slate-200 rounded-2xl shadow-[0_8px_32px_rgba(10,22,40,0.14)] max-h-60 overflow-y-auto divide-y divide-slate-100">
          {managedSuggestions.map((loc, i) => (
            <li key={`m-${loc.id || loc.displayName}-${i}`}>
              <button type="button"
                onMouseDown={(e) => { e.preventDefault(); setSuppressFetch(true); setFocused(false); onChangeText(loc.displayName); onPlaceSelected({ address: loc.displayName, location: null }); resetSession(); }}
                className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex items-start gap-2.5 cursor-pointer">
                <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: '#1A3A6E' }} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-800 truncate">{loc.name}</span>
                  <span className="block text-xs text-slate-400 truncate">
                    {loc.placeType === 'Country' ? 'Country' : [loc.placeType, loc.stateOrRegion, loc.country].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </button>
            </li>
          ))}
          {managedError && (
            <li className="px-4 py-2.5 text-xs text-red-500" role="status">Suggestions unavailable — type manually.</li>
          )}
          {suggestions.map((s, i) => {
            const pred = s.placePrediction; if (!pred) return null;
            const main = pred.mainText?.text || pred.text.text;
            const sec = pred.secondaryText?.text || '';
            return (
              <li key={`g-${pred.placeId || pred.text.text}-${i}`}>
                <button type="button"
                  onMouseDown={(e) => { e.preventDefault(); void handleSelectSuggestion(s); }}
                  className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex items-start gap-2.5 cursor-pointer">
                  <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: '#D4AF37' }} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-800 truncate">{main}</span>
                    {sec && <span className="block text-xs text-slate-400 truncate">{sec}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
