import React, { useState, useRef, useMemo } from 'react';
import {
  Trash2,
  Plus,
  Pencil,
  AlertCircle,
  X,
  Car,
  Upload,
  Camera,
  Link2,
  Images,
  Search,
  LayoutGrid,
  List,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import type { Vehicle, VehicleCategory } from '../../types/index.ts';
import { apiRequest } from '../../lib/api.ts';

interface AdminFleetTabProps {
  adminToken: string;
  categories: VehicleCategory[];
  vehicles: Vehicle[];
  onDataChanged: () => Promise<void>;
  onToast?: (msg: string) => void;
}

type PhotoSourceTab = 'upload' | 'url' | 'preset';
type FleetViewMode = 'table' | 'grid';

const PRESET_IMAGES = [
  { label: 'Executive Sedan', url: '/src/assets/images/fleet_sedan_1796588332554.jpg' },
  { label: 'Signature SUV', url: '/src/assets/images/fleet_suv_1796588334478.jpg' },
  { label: 'Innova / Crysta MPV', url: '/src/assets/images/fleet_innova_crysta_1796588334419.jpg' },
  { label: 'Tempo Traveller', url: '/src/assets/images/fleet_tempo_traveller_1796588335434.jpg' },
  { label: 'Flagship Luxury', url: '/src/assets/images/fleet_luxury_car_1796588336005.jpg' },
];

/**
 * Reads a user-selected image file into a clean JPEG/PNG/WebP data URL,
 * automatically scaling down oversized phone camera photos (> 1600px) so uploads are fast and sharp.
 */
async function prepareImageDataUrl(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Please choose a JPG, PNG, or WebP photo.');
  }
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  // If file is already compact (<= 1.5 MB), upload as-is to preserve original quality
  if (file.size <= 1.5 * 1024 * 1024) {
    return rawDataUrl;
  }

  // Otherwise resize smoothly on an offscreen canvas to max 1600px wide
  return await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      resolve(canvas.toDataURL(outputType, 0.86));
    };
    img.onerror = () => reject(new Error('Unable to process this image. Please try another JPG, PNG, or WebP file.'));
    img.src = rawDataUrl;
  });
}

export function AdminFleetTab({
  adminToken,
  categories,
  vehicles,
  onDataChanged,
  onToast,
}: AdminFleetTabProps) {
  const [error, setError] = useState<string | null>(null);
  const [catForm, setCatForm] = useState({ name: '', description: '' });

  const [fleetSearch, setFleetSearch] = useState('');
  const [fleetCatFilter, setFleetCatFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<FleetViewMode>('grid');

  const [showVehicleForm, setShowVehicleForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [photoTab, setPhotoTab] = useState<PhotoSourceTab>('upload');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [quickReplacingId, setQuickReplacingId] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const quickReplaceInputRef = useRef<HTMLInputElement | null>(null);
  const quickReplaceVehicleRef = useRef<Vehicle | null>(null);

  const [vehForm, setVehForm] = useState({
    name: '',
    categoryId: categories[0]?.id || 1,
    model: '',
    seatingCapacity: 4,
    luggageCapacity: 3,
    transmission: 'Automatic',
    fuelType: 'Diesel',
    ratePerKm: 20,
    baseFare: 3000,
    ratePerKmAc: '' as string | number,
    ratePerKmNonAc: '' as string | number,
    driverBetta: '' as string | number,
    imageUrl: PRESET_IMAGES[0].url,
    features: '',
    isAvailable: true,
  });

  const filteredVehicles = useMemo(() => {
    const q = fleetSearch.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (fleetCatFilter !== 'All' && v.categoryName !== fleetCatFilter) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q) ||
        v.categoryName.toLowerCase().includes(q)
      );
    });
  }, [vehicles, fleetSearch, fleetCatFilter]);

  function resetVehicleForm() {
    setEditingId(null);
    setPreviewFailed(false);
    setPhotoTab('upload');
    setVehForm({
      name: '',
      categoryId: categories[0]?.id || 1,
      model: '',
      seatingCapacity: 4,
      luggageCapacity: 3,
      transmission: 'Automatic',
      fuelType: 'Diesel',
      ratePerKm: 20,
      baseFare: 3000,
      ratePerKmAc: '',
      ratePerKmNonAc: '',
      driverBetta: '',
      imageUrl: PRESET_IMAGES[0].url,
      features: '',
      isAvailable: true,
    });
  }

  async function uploadPhotoFile(file: File): Promise<string> {
    const dataUrl = await prepareImageDataUrl(file);
    const res = await apiRequest<{ url: string }>('/api/admin/uploads/vehicle-photo', {
      method: 'POST',
      token: adminToken,
      body: { dataUrl },
    });
    return res.url;
  }

  async function handleFormFileSelected(file: File | undefined | null) {
    if (!file) return;
    setError(null);
    setUploadingPhoto(true);
    try {
      const uploadedUrl = await uploadPhotoFile(file);
      setPreviewFailed(false);
      setVehForm((f) => ({ ...f, imageUrl: uploadedUrl }));
      onToast?.('Vehicle photo uploaded and ready to save.');
    } catch (err: any) {
      setError(err?.message || 'Unable to upload vehicle photo.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function triggerQuickPhotoReplace(v: Vehicle) {
    quickReplaceVehicleRef.current = v;
    quickReplaceInputRef.current?.click();
  }

  async function handleQuickPhotoFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const targetVehicle = quickReplaceVehicleRef.current;
    e.target.value = '';
    if (!file || !targetVehicle) return;

    setError(null);
    setQuickReplacingId(targetVehicle.id);
    try {
      const uploadedUrl = await uploadPhotoFile(file);
      await apiRequest(`/api/admin/vehicles/${targetVehicle.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { imageUrl: uploadedUrl },
      });
      await onDataChanged();
      onToast?.(`Photo updated for ${targetVehicle.name}.`);
    } catch (err: any) {
      setError(err?.message || `Unable to update photo for ${targetVehicle.name}.`);
    } finally {
      setQuickReplacingId(null);
      quickReplaceVehicleRef.current = null;
    }
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/admin/vehicle-categories', {
        method: 'POST',
        token: adminToken,
        body: catForm,
      });
      setCatForm({ name: '', description: '' });
      await onDataChanged();
      onToast?.('Vehicle category added & synced.');
    } catch (err: any) {
      setError(err?.message || 'Unable to add category.');
    }
  }

  async function handleDeleteCategory(id: number) {
    setError(null);
    try {
      await apiRequest(`/api/admin/vehicle-categories/${id}`, { method: 'DELETE', token: adminToken });
      await onDataChanged();
      onToast?.('Vehicle category deleted.');
    } catch (err: any) {
      setError(err?.message || 'Unable to delete category.');
    }
  }

  async function handleSaveVehicle(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    // Convert empty strings to null for optional numeric fields
    const payload = {
      ...vehForm,
      ratePerKmAc: vehForm.ratePerKmAc === '' ? null : Number(vehForm.ratePerKmAc),
      ratePerKmNonAc: vehForm.ratePerKmNonAc === '' ? null : Number(vehForm.ratePerKmNonAc),
      driverBetta: vehForm.driverBetta === '' ? null : Number(vehForm.driverBetta),
    };
    try {
      if (editingId) {
        await apiRequest(`/api/admin/vehicles/${editingId}`, {
          method: 'PATCH',
          token: adminToken,
          body: payload,
        });
        onToast?.('Vehicle updated across website & Strapi.');
      } else {
        await apiRequest('/api/admin/vehicles', {
          method: 'POST',
          token: adminToken,
          body: payload,
        });
        onToast?.('New vehicle added to fleet.');
      }
      resetVehicleForm();
      setShowVehicleForm(false);
      await onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Unable to save vehicle.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleAvailability(v: Vehicle) {
    setError(null);
    try {
      await apiRequest(`/api/admin/vehicles/${v.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { isAvailable: !v.isAvailable },
      });
      await onDataChanged();
      onToast?.(`${v.name} marked as ${!v.isAvailable ? 'Available' : 'Paused'}.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to update vehicle availability.');
    }
  }

  function startEdit(v: Vehicle) {
    setEditingId(v.id);
    setPreviewFailed(false);
    setPhotoTab(v.imageUrl.startsWith('http') ? 'url' : 'upload');
    setShowVehicleForm(true);
    setVehForm({
      name: v.name,
      categoryId: v.categoryId,
      model: v.model,
      seatingCapacity: v.seatingCapacity,
      luggageCapacity: v.luggageCapacity,
      transmission: v.transmission,
      fuelType: v.fuelType,
      ratePerKm: v.ratePerKm,
      baseFare: v.baseFare,
      ratePerKmAc: v.ratePerKmAc ?? '',
      ratePerKmNonAc: v.ratePerKmNonAc ?? '',
      driverBetta: v.driverBetta ?? '',
      imageUrl: v.imageUrl,
      features: v.features,
      isAvailable: v.isAvailable,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleDeleteVehicle(id: number) {
    setError(null);
    try {
      await apiRequest(`/api/admin/vehicles/${id}`, { method: 'DELETE', token: adminToken });
      await onDataChanged();
      onToast?.('Vehicle removed from fleet.');
    } catch (err: any) {
      setError(err?.message || 'Unable to remove vehicle.');
    }
  }

  return (
    <div className="space-y-8">
      {/* Hidden input for 1-click quick photo replacement on any existing vehicle */}
      <input
        ref={quickReplaceInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleQuickPhotoFileChange}
        className="hidden"
      />

      {error && (
        <div
          className="flex items-start gap-2.5 p-4 bg-red-50 border border-red-200 rounded-md text-sm text-red-800"
          role="alert"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Fleet Vehicles Primary Card */}
      <div className="bg-white border border-[#E6E2D8] rounded-lg overflow-hidden">
        <div className="px-6 py-5 border-b border-[#EFECE5] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-serif-display text-2xl font-semibold text-[#111113]">
              Active Fleet Catalog ({vehicles.length})
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Upload real car photos from your phone or computer, paste an image link, or swap any vehicle photo in one click.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (showVehicleForm && !editingId) {
                setShowVehicleForm(false);
              } else {
                resetVehicleForm();
                setShowVehicleForm(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {showVehicleForm && !editingId ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showVehicleForm && !editingId ? 'Close Form' : 'Add Vehicle'}</span>
          </button>
        </div>

        {/* Collapsible Add / Edit Vehicle Panel with Manual Photo Uploader */}
        {showVehicleForm && (
          <form onSubmit={handleSaveVehicle} className="p-6 bg-[#FAF9F6] border-b border-[#E6E2D8] space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-base font-semibold text-[#111113]">
                  {editingId ? 'Edit Vehicle & Photo' : 'Add New Vehicle to Fleet'}
                </p>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Photos saved here update the public showroom and customer booking cards immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetVehicleForm();
                  setShowVehicleForm(false);
                }}
                className="text-xs font-medium text-neutral-500 hover:text-[#111113] cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Manual Photo Studio Uploader */}
              <div className="lg:col-span-4 space-y-3">
                <div className="relative aspect-[4/3] rounded-md overflow-hidden bg-[#121215] border border-[#DDD7CB]">
                  {vehForm.imageUrl && !previewFailed ? (
                    <img
                      src={vehForm.imageUrl}
                      alt={vehForm.name || 'Vehicle preview'}
                      referrerPolicy="no-referrer"
                      onError={() => setPreviewFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-neutral-400 p-4 text-center">
                      <Car className="w-8 h-8 text-[#C6A15B] mb-2" />
                      <p className="text-xs">Upload a photo or paste a valid image URL</p>
                    </div>
                  )}

                  {uploadingPhoto && (
                    <div className="absolute inset-0 bg-[#09090B]/75 flex flex-col items-center justify-center text-white gap-2">
                      <Loader2 className="w-6 h-6 text-[#C6A15B] animate-spin" />
                      <span className="text-xs font-medium">Uploading photo...</span>
                    </div>
                  )}
                </div>

                {/* Photo Source Mode Switcher */}
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#EFECE5] rounded-md">
                  {(
                    [
                      { id: 'upload', label: 'Upload', icon: Upload },
                      { id: 'url', label: 'Image URL', icon: Link2 },
                      { id: 'preset', label: 'Presets', icon: Images },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = photoTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPhotoTab(tab.id)}
                        className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                          active ? 'bg-white text-[#111113] shadow-xs' : 'text-neutral-600 hover:text-[#111113]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {photoTab === 'upload' && (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      const file = e.dataTransfer.files?.[0];
                      void handleFormFileSelected(file);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border border-dashed rounded-md p-4 text-center cursor-pointer transition-colors ${
                      dragActive
                        ? 'border-[#C6A15B] bg-[#C6A15B]/10'
                        : 'border-[#CFC8B9] bg-white hover:border-[#8A6A2C]'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => void handleFormFileSelected(e.target.files?.[0])}
                      className="hidden"
                    />
                    <Camera className="w-5 h-5 text-[#8A6A2C] mx-auto mb-1.5" />
                    <p className="text-xs font-semibold text-[#111113]">
                      Click to choose or drop car photo here
                    </p>
                    <p className="text-[11px] text-neutral-500 mt-0.5">
                      JPG, PNG, or WebP · Auto-optimized up to 5 MB
                    </p>
                    {vehForm.imageUrl.startsWith('/uploads/vehicles/') && (
                      <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Custom photo uploaded</span>
                      </p>
                    )}
                  </div>
                )}

                {photoTab === 'url' && (
                  <div className="space-y-1.5">
                    <input
                      type="url"
                      placeholder="https://example.com/your-car-photo.jpg"
                      value={vehForm.imageUrl.startsWith('http') ? vehForm.imageUrl : ''}
                      onChange={(e) => {
                        setPreviewFailed(false);
                        setVehForm((f) => ({ ...f, imageUrl: e.target.value }));
                      }}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
                    />
                    <p className="text-[11px] text-neutral-500">
                      Paste any direct HTTPS photo link of your vehicle.
                    </p>
                  </div>
                )}

                {photoTab === 'preset' && (
                  <div className="grid grid-cols-5 gap-1.5">
                    {PRESET_IMAGES.map((img) => {
                      const selected = vehForm.imageUrl === img.url;
                      return (
                        <button
                          key={img.url}
                          type="button"
                          title={img.label}
                          onClick={() => {
                            setPreviewFailed(false);
                            setVehForm((f) => ({ ...f, imageUrl: img.url }));
                          }}
                          className={`aspect-[4/3] rounded overflow-hidden border-2 transition-colors cursor-pointer ${
                            selected ? 'border-[#C6A15B]' : 'border-transparent hover:border-neutral-400'
                          }`}
                        >
                          <img
                            src={img.url}
                            alt={img.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Column: Vehicle Details */}
              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Display Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Innova Crysta Captain"
                    value={vehForm.name}
                    onChange={(e) => setVehForm((f) => ({ ...f, name: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Category *</label>
                  <select
                    value={vehForm.categoryId}
                    onChange={(e) => setVehForm((f) => ({ ...f, categoryId: Number(e.target.value) }))}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Make &amp; Model *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Toyota Innova Crysta ZX"
                    value={vehForm.model}
                    onChange={(e) => setVehForm((f) => ({ ...f, model: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Seats / Luggage</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      max={60}
                      required
                      aria-label="Seating capacity"
                      value={vehForm.seatingCapacity}
                      onChange={(e) => setVehForm((f) => ({ ...f, seatingCapacity: Number(e.target.value) }))}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      max={60}
                      required
                      aria-label="Luggage capacity"
                      value={vehForm.luggageCapacity}
                      onChange={(e) => setVehForm((f) => ({ ...f, luggageCapacity: Number(e.target.value) }))}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Transmission</label>
                  <select
                    value={vehForm.transmission}
                    onChange={(e) => setVehForm((f) => ({ ...f, transmission: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md"
                  >
                    <option value="Automatic">Automatic</option>
                    <option value="Manual">Manual</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Fuel Type</label>
                  <select
                    value={vehForm.fuelType}
                    onChange={(e) => setVehForm((f) => ({ ...f, fuelType: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md"
                  >
                    <option value="Diesel">Diesel</option>
                    <option value="Petrol">Petrol</option>
                    <option value="Hybrid">Hybrid</option>
                    <option value="Electric">Electric</option>
                    <option value="CNG">CNG</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Base Fare (INR)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={vehForm.baseFare}
                    onChange={(e) => setVehForm((f) => ({ ...f, baseFare: Number(e.target.value) }))}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Rate / km (INR)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={vehForm.ratePerKm}
                    onChange={(e) => setVehForm((f) => ({ ...f, ratePerKm: Number(e.target.value) }))}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Per KM Cost (AC) <span className="text-neutral-400 font-normal">(Optional)</span></label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="e.g. 18"
                    value={vehForm.ratePerKmAc}
                    onChange={(e) => setVehForm((f) => ({ ...f, ratePerKmAc: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Per KM Cost (Non-AC) <span className="text-neutral-400 font-normal">(Optional)</span></label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="e.g. 14"
                    value={vehForm.ratePerKmNonAc}
                    onChange={(e) => setVehForm((f) => ({ ...f, ratePerKmNonAc: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Driver Betta (INR/day) <span className="text-neutral-400 font-normal">(Optional)</span></label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="e.g. 300"
                    value={vehForm.driverBetta}
                    onChange={(e) => setVehForm((f) => ({ ...f, driverBetta: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md tabular-nums"
                  />
                </div>

                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-xs font-semibold text-neutral-700 pb-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={vehForm.isAvailable}
                      onChange={(e) => setVehForm((f) => ({ ...f, isAvailable: e.target.checked }))}
                    />
                    <span>Available for Booking</span>
                  </label>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Highlights &amp; Amenities</label>
                  <input
                    type="text"
                    placeholder="Captain Seats, Dual AC, Bottled Water, Wi-Fi..."
                    value={vehForm.features}
                    onChange={(e) => setVehForm((f) => ({ ...f, features: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DDD7CB] rounded-md"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={saving || uploadingPhoto}
                    className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-[#111113] hover:bg-neutral-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                  >
                    {saving ? 'Saving...' : editingId ? 'Save Vehicle Changes' : 'Publish Vehicle'}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* Search, Category Filter & Grid/Table View Toggle */}
        <div className="px-6 py-4 border-b border-[#EFECE5] bg-[#FAF9F6]/60 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-1 flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={fleetSearch}
                onChange={(e) => setFleetSearch(e.target.value)}
                placeholder="Search fleet by name or model..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
              />
            </div>
            <select
              value={fleetCatFilter}
              onChange={(e) => setFleetCatFilter(e.target.value)}
              aria-label="Filter fleet by category"
              className="px-3 py-1.5 text-xs bg-white border border-[#DDD7CB] rounded-md"
            >
              <option value="All">All Categories ({vehicles.length})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#EFECE5] rounded-md self-start md:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'grid' ? 'bg-white text-[#111113]' : 'text-neutral-600 hover:text-[#111113]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Photo Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'table' ? 'bg-white text-[#111113]' : 'text-neutral-600 hover:text-[#111113]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Table</span>
            </button>
          </div>
        </div>

        {/* Fleet Display: Photo Grid OR Compact Table */}
        {filteredVehicles.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="font-serif-display text-2xl font-semibold text-[#111113]">No Matching Vehicles</p>
            <p className="text-xs text-neutral-500">Adjust your search filter or add a new car to the fleet.</p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredVehicles.map((v) => {
              const isReplacing = quickReplacingId === v.id;
              return (
                <div
                  key={v.id}
                  className="bg-white border border-[#E6E2D8] rounded-lg overflow-hidden flex flex-col justify-between group"
                >
                  <div>
                    <div className="relative aspect-[16/10] bg-[#121215] overflow-hidden">
                      <img
                        src={v.imageUrl}
                        alt={v.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/70 to-transparent pointer-events-none" />
                      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-white/95 truncate">{v.categoryName}</span>
                        <button
                          type="button"
                          disabled={isReplacing}
                          onClick={() => triggerQuickPhotoReplace(v)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                        >
                          {isReplacing ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Camera className="w-3 h-3" />
                          )}
                          <span>{isReplacing ? 'Uploading...' : 'Change Photo'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-serif-display text-xl font-semibold text-[#111113] truncate">
                            {v.name}
                          </h3>
                          <p className="text-xs text-neutral-500 truncate">{v.model}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void toggleAvailability(v)}
                          className={`text-xs font-semibold cursor-pointer hover:underline shrink-0 ${
                            v.isAvailable ? 'text-emerald-700' : 'text-neutral-500'
                          }`}
                        >
                          {v.isAvailable ? 'Available' : 'Paused'}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-600 tabular-nums pt-2 border-t border-[#EFECE5]">
                        <span>{v.seatingCapacity} Seats</span>
                        <span aria-hidden="true">·</span>
                        <span>{v.luggageCapacity} Bags</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-[#111113]">
                          ₹{v.baseFare.toLocaleString('en-IN')} / ₹{v.ratePerKm} km
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-3 bg-[#FAF9F6] border-t border-[#EFECE5] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(v)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111113] hover:text-[#8A6A2C] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit Details</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteVehicle(v.id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-neutral-400 hover:text-red-700 cursor-pointer"
                      aria-label={`Delete ${v.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAF9F6] text-[11px] font-semibold uppercase tracking-wider text-neutral-500 border-b border-[#E6E2D8]">
                <tr>
                  <th className="px-5 py-3">Vehicle &amp; Photo</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Capacity</th>
                  <th className="px-4 py-3 text-right">Base / Per km</th>
                  <th className="px-4 py-3">Availability</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE5]">
                {filteredVehicles.map((v) => {
                  const isReplacing = quickReplacingId === v.id;
                  return (
                    <tr key={v.id} className="hover:bg-[#FAF9F6]/80 transition-colors">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3.5">
                          <button
                            type="button"
                            onClick={() => triggerQuickPhotoReplace(v)}
                            title="Click to upload a new photo"
                            className="relative w-16 h-11 rounded overflow-hidden border border-[#E6E2D8] shrink-0 bg-[#121215] group/thumb cursor-pointer"
                          >
                            <img
                              src={v.imageUrl}
                              alt={v.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute inset-0 bg-black/55 opacity-0 group-hover/thumb:opacity-100 flex items-center justify-center transition-opacity">
                              {isReplacing ? (
                                <Loader2 className="w-4 h-4 text-[#C6A15B] animate-spin" />
                              ) : (
                                <Camera className="w-4 h-4 text-white" />
                              )}
                            </span>
                          </button>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#111113] truncate">{v.name}</p>
                            <p className="text-xs text-neutral-500 truncate">{v.model}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-neutral-700 whitespace-nowrap">{v.categoryName}</td>
                      <td className="px-4 py-3 text-xs text-neutral-700 tabular-nums whitespace-nowrap">
                        {v.seatingCapacity} Seats · {v.luggageCapacity} Bags
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-mono text-[#111113] tabular-nums whitespace-nowrap">
                        ₹{v.baseFare.toLocaleString('en-IN')} · ₹{v.ratePerKm}/km
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void toggleAvailability(v)}
                          className={`text-xs font-semibold cursor-pointer hover:underline ${
                            v.isAvailable ? 'text-emerald-700' : 'text-neutral-500'
                          }`}
                        >
                          {v.isAvailable ? 'Available' : 'Paused'}
                        </button>
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          disabled={isReplacing}
                          onClick={() => triggerQuickPhotoReplace(v)}
                          className="p-2 text-[#8A6A2C] hover:text-[#111113] rounded hover:bg-[#EFECE5] cursor-pointer"
                          title="Upload custom photo"
                          aria-label={`Upload photo for ${v.name}`}
                        >
                          <Camera className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(v)}
                          className="p-2 text-neutral-600 hover:text-[#111113] rounded hover:bg-[#EFECE5] cursor-pointer"
                          aria-label={`Edit ${v.name}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteVehicle(v.id)}
                          className="p-2 text-neutral-400 hover:text-red-700 rounded hover:bg-red-50 cursor-pointer"
                          aria-label={`Delete ${v.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Vehicle Categories */}
      <div className="bg-white border border-[#E6E2D8] rounded-lg p-6 space-y-5">
        <div>
          <h2 className="font-serif-display text-2xl font-semibold text-[#111113]">Vehicle Categories</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Categories power the filter tabs on the storefront and vehicle dropdowns.
          </p>
        </div>

        <div className="divide-y divide-[#EFECE5] border-t border-[#EFECE5]">
          {categories.map((cat) => {
            const count = vehicles.filter((v) => v.categoryId === cat.id).length;
            return (
              <div key={cat.id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#111113]">
                    {cat.name}{' '}
                    <span className="font-mono text-xs font-normal text-neutral-500 tabular-nums">
                      ({count} {count === 1 ? 'car' : 'cars'})
                    </span>
                  </p>
                  <p className="text-xs text-neutral-500 truncate mt-0.5">{cat.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteCategory(cat.id)}
                  className="p-2 text-neutral-400 hover:text-red-700 cursor-pointer shrink-0"
                  aria-label={`Delete ${cat.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>

        <form onSubmit={handleAddCategory} className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-[#EFECE5]">
          <input
            type="text"
            required
            placeholder="New category name"
            value={catForm.name}
            onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
            className="px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md"
          />
          <input
            type="text"
            placeholder="Short description"
            value={catForm.description}
            onChange={(e) => setCatForm((f) => ({ ...f, description: e.target.value }))}
            className="px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#111113] hover:bg-neutral-800 rounded-md cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Category</span>
          </button>
        </form>
      </div>
    </div>
  );
}
