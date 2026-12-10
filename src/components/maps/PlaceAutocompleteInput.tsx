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
      <label
        htmlFor={id}
        className={`block mb-1.5 ${
          compact
            ? 'text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400'
            : 'text-xs font-semibold text-neutral-700'
        }`}
      >
        {label}
      </label>
      <div className="relative">
        <MapPin className="w-4 h-4 text-[#8A6A2C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id={id}
          type="text"
          required={required}
          autoComplete="off"
          value={value}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            setSuppressFetch(false);
            onChangeText(e.target.value);
          }}
          placeholder={placeholder}
          className={`w-full pl-10 pr-9 text-sm text-[#111113] placeholder:text-neutral-400 focus:outline-none transition-colors ${
            compact
              ? 'py-2 bg-white border border-slate-200 rounded-xl focus:border-[#8A6A2C] focus:bg-white'
              : 'py-2.5 bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:border-[#8A6A2C] focus:bg-white'
          }`}
        />
        {(isLoading || managedLoading) && (
          <Loader2 className="w-4 h-4 text-[#8A6A2C] animate-spin absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        )}
      </div>
      {!compact && (
        <p className="mt-1 text-[11px] text-neutral-500">
          Select a suggestion or type the correct place name if it is not listed.
        </p>
      )}

      {showDropdown && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white border border-[#DDD7CB] rounded-md shadow-xl max-h-60 overflow-y-auto divide-y divide-[#EFECE5]"
        >
          {managedSuggestions.map((location, index) => (
            <li key={`managed-${location.id || location.displayName || 'location'}-${index}`}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setSuppressFetch(true);
                  setFocused(false);
                  onChangeText(location.displayName);
                  onPlaceSelected({ address: location.displayName, location: null });
                  resetSession();
                }}
                className="w-full text-left px-3.5 py-2.5 hover:bg-[#FAF9F6] transition-colors flex items-start gap-2.5 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-[#8A6A2C] shrink-0 mt-1" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-[#111113] truncate">
                    {location.name}
                  </span>
                  <span className="block text-xs text-neutral-500 truncate">
                    {location.placeType === 'Country'
                      ? 'Country'
                      : [location.placeType, location.stateOrRegion, location.country].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </button>
            </li>
          ))}
          {managedError && (
            <li className="px-3.5 py-2.5 text-xs text-red-700" role="status">
              Saved place suggestions are temporarily unavailable. You can still enter the place manually.
            </li>
          )}
          {suggestions.map((suggestion, index) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            const mainText = pred.mainText?.text || pred.text.text;
            const secondaryText = pred.secondaryText?.text || '';
            return (
              <li key={`google-${pred.placeId || pred.text.text || 'suggestion'}-${index}`}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    void handleSelectSuggestion(suggestion);
                  }}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-[#FAF9F6] transition-colors flex items-start gap-2.5 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#8A6A2C] shrink-0 mt-1" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-[#111113] truncate">
                      {mainText}
                    </span>
                    {secondaryText && (
                      <span className="block text-xs text-neutral-500 truncate">
                        {secondaryText}
                      </span>
                    )}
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
