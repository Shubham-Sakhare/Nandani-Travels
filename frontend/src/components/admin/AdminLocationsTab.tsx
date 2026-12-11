import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, MapPin, Plus, Search, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';

type PlaceType = 'Country' | 'State / UT' | 'City' | 'Town' | 'Village' | 'Other';

interface ManagedLocation {
  id: number;
  name: string;
  placeType: PlaceType;
  stateOrRegion: string;
  country: string;
}

interface AdminLocationsTabProps {
  adminToken: string;
  onToast?: (message: string) => void;
}

const PLACE_TYPES: PlaceType[] = ['Country', 'State / UT', 'City', 'Town', 'Village', 'Other'];

export function AdminLocationsTab({ adminToken, onToast }: AdminLocationsTabProps) {
  const [locations, setLocations] = useState<ManagedLocation[]>([]);
  const [name, setName] = useState('');
  const [placeType, setPlaceType] = useState<PlaceType>('City');
  const [stateOrRegion, setStateOrRegion] = useState('');
  const [country, setCountry] = useState('India');
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLocations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiRequest<{ locations: ManagedLocation[] }>('/api/admin/locations', {
        token: adminToken,
      });
      setLocations(result.locations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load saved places.');
    } finally {
      setLoading(false);
    }
  }, [adminToken]);

  useEffect(() => {
    void loadLocations();
  }, [loadLocations]);

  const filteredLocations = useMemo(() => {
    const query = filter.trim().toLocaleLowerCase();
    if (!query) return locations;
    return locations.filter((place) =>
      [place.name, place.placeType, place.stateOrRegion, place.country]
        .join(' ')
        .toLocaleLowerCase()
        .includes(query)
    );
  }, [filter, locations]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const result = await apiRequest<{ location: ManagedLocation }>('/api/admin/locations', {
        method: 'POST',
        token: adminToken,
        body: { name, placeType, stateOrRegion, country },
      });
      setLocations((current) => [...current, result.location]);
      setName('');
      setStateOrRegion('');
      onToast?.(`${result.location.name} added to the place directory.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save this place.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(place: ManagedLocation) {
    if (!window.confirm(`Remove ${place.name} from the place directory?`)) return;
    setDeletingId(place.id);
    setError(null);
    try {
      await apiRequest(`/api/admin/locations/${place.id}`, {
        method: 'DELETE',
        token: adminToken,
      });
      setLocations((current) => current.filter((item) => item.id !== place.id));
      onToast?.(`${place.name} removed from the place directory.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove this place.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold tracking-[0.16em] text-[#8A6A2C] uppercase">Catalog</p>
        <h2 className="mt-1 text-2xl font-semibold text-[#111113]">Place Directory</h2>
        <p className="mt-1 text-sm text-neutral-600">
          Add countries, states, cities, towns, and villages to customer place suggestions. Customers can still type a place that is not listed.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-[#E6E2D8] bg-white p-5 md:grid-cols-2">
        <label className="text-sm font-medium text-neutral-700">
          Place name
          <input
            required
            minLength={2}
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Panaji"
            className="mt-1.5 w-full rounded-md border border-[#DDD7CB] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#111113] focus:border-[#8A6A2C] focus:outline-none"
          />
        </label>
        <label className="text-sm font-medium text-neutral-700">
          Place type
          <select
            value={placeType}
            onChange={(event) => setPlaceType(event.target.value as PlaceType)}
            className="mt-1.5 w-full rounded-md border border-[#DDD7CB] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#111113] focus:border-[#8A6A2C] focus:outline-none"
          >
            {PLACE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
        </label>
        {placeType !== 'Country' && (
          <>
            <label className="text-sm font-medium text-neutral-700">
              State / region
              <input
                maxLength={120}
                value={stateOrRegion}
                onChange={(event) => setStateOrRegion(event.target.value)}
                placeholder="e.g. Goa"
                className="mt-1.5 w-full rounded-md border border-[#DDD7CB] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#111113] focus:border-[#8A6A2C] focus:outline-none"
              />
            </label>
            <label className="text-sm font-medium text-neutral-700">
              Country
              <input
                required
                minLength={2}
                maxLength={100}
                value={country}
                onChange={(event) => setCountry(event.target.value)}
                placeholder="India"
                className="mt-1.5 w-full rounded-md border border-[#DDD7CB] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#111113] focus:border-[#8A6A2C] focus:outline-none"
              />
            </label>
          </>
        )}
        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-md bg-[#111113] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Add place
          </button>
        </div>
      </form>

      <section className="overflow-hidden rounded-lg border border-[#E6E2D8] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE5] p-4">
          <div>
            <h3 className="font-semibold text-[#111113]">Saved places</h3>
            <p className="text-xs text-neutral-500">{locations.length} active place{locations.length === 1 ? '' : 's'}</p>
          </div>
          <label className="relative block w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Search places"
              className="w-full rounded-md border border-[#DDD7CB] bg-[#FAF9F6] py-2 pl-9 pr-3 text-sm focus:border-[#8A6A2C] focus:outline-none"
            />
          </label>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-8 text-sm text-neutral-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading places…
          </div>
        ) : filteredLocations.length === 0 ? (
          <p className="p-8 text-center text-sm text-neutral-500">
            {locations.length === 0 ? 'No saved places yet. Add one above to make it available in suggestions.' : 'No places match this search.'}
          </p>
        ) : (
          <ul className="divide-y divide-[#EFECE5]">
            {filteredLocations.map((place) => (
              <li key={place.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#8A6A2C]" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#111113]">{place.name}</p>
                    <p className="truncate text-xs text-neutral-500">
                      {place.placeType === 'Country'
                        ? 'Country'
                        : [place.placeType, place.stateOrRegion, place.country].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${place.name}`}
                  disabled={deletingId === place.id}
                  onClick={() => void handleDelete(place)}
                  className="rounded-md p-2 text-neutral-500 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                >
                  {deletingId === place.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
