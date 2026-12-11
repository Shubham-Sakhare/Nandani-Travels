import { db } from './db.ts';

export function getStrapiBaseUrl(): string {
  return (process.env.STRAPI_API_URL || 'http://localhost:1337').replace(/\/+$/, '');
}

export function isStrapiTokenConfigured(): boolean {
  return Boolean(process.env.STRAPI_API_TOKEN && process.env.STRAPI_API_TOKEN.trim().length > 0);
}

function getHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = process.env.STRAPI_API_TOKEN?.trim();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

function logSyncEvent(
  direction: 'push_to_strapi' | 'pull_from_strapi' | 'webhook_from_strapi',
  entityType: string,
  status: 'synced' | 'skipped' | 'failed',
  detail: string
) {
  try {
    db.prepare(`
      INSERT INTO strapi_sync_logs (direction, entity_type, status, detail)
      VALUES (?, ?, ?, ?)
    `).run(direction, entityType, status, detail.slice(0, 400));
  } catch (err) {
    console.error('Failed to record strapi sync log:', err);
  }
}

async function strapiFetch(endpoint: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data?: any; error?: string }> {
  const baseUrl = getStrapiBaseUrl();
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    return { ok: false, status: 0, error: 'Invalid STRAPI_API_URL format.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, status: 0, error: 'STRAPI_API_URL must use http:// or https://.' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${baseUrl}${endpoint}`, {
      ...init,
      headers: { ...getHeaders(), ...(init?.headers as Record<string, string> | undefined) },
      signal: controller.signal,
    });
    const payload = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: payload?.error?.message || `Strapi responded with HTTP ${res.status}`,
      };
    }
    return { ok: true, status: res.status, data: payload };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      error: err?.name === 'AbortError'
        ? `Strapi timed out at ${baseUrl}`
        : `Strapi unreachable at ${baseUrl} (${err?.code || err?.message || 'connection refused'})`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function checkStrapiHealth(): Promise<{
  strapiUrl: string;
  tokenConfigured: boolean;
  reachable: boolean;
  message: string;
}> {
  const strapiUrl = getStrapiBaseUrl();
  const tokenConfigured = isStrapiTokenConfigured();
  const ping = await strapiFetch('/api/bookings?pagination[pageSize]=1');
  if (ping.ok) {
    return {
      strapiUrl,
      tokenConfigured,
      reachable: true,
      message: `Connected to Strapi at ${strapiUrl}`,
    };
  }
  return {
    strapiUrl,
    tokenConfigured,
    reachable: false,
    message: ping.error || `Strapi offline at ${strapiUrl}`,
  };
}

/**
 * Push a local entity create/update to Strapi v5 (Frontend Admin -> Strapi)
 */
export async function pushEntityToStrapi(params: {
  collection: 'bookings' | 'vehicles' | 'vehicle-categories' | 'drivers' | 'testimonials' | 'website-setting';
  localTable: string;
  localId: number;
  existingDocumentId?: string | null;
  payload: Record<string, unknown>;
  isSingleType?: boolean;
}): Promise<{ synced: boolean; documentId?: string; message: string }> {
  const baseUrl = getStrapiBaseUrl();
  if (!isStrapiTokenConfigured()) {
    const msg = `Queued locally — set STRAPI_API_TOKEN to push ${params.collection} to ${baseUrl}`;
    logSyncEvent('push_to_strapi', params.collection, 'skipped', msg);
    return { synced: false, message: msg };
  }

  const endpoint = params.isSingleType
    ? `/api/${params.collection}`
    : params.existingDocumentId
      ? `/api/${params.collection}/${encodeURIComponent(params.existingDocumentId)}`
      : `/api/${params.collection}`;

  const method = params.isSingleType || params.existingDocumentId ? 'PUT' : 'POST';
  const res = await strapiFetch(endpoint, {
    method,
    body: JSON.stringify({ data: params.payload }),
  });

  if (!res.ok) {
    logSyncEvent('push_to_strapi', params.collection, 'failed', res.error || 'Push failed');
    return { synced: false, message: res.error || 'Push failed' };
  }

  const docId: string | undefined = res.data?.data?.documentId || (res.data?.data?.id ? String(res.data.data.id) : undefined);
  if (!params.isSingleType && docId) {
    const allowedTables = new Set(['bookings', 'vehicles', 'vehicle_categories', 'drivers', 'testimonials']);
    if (allowedTables.has(params.localTable)) {
      db.prepare(`UPDATE ${params.localTable} SET strapi_document_id = ? WHERE id = ?`).run(docId, params.localId);
    }
  }

  const okMsg = `Pushed ${params.collection} #${params.localId} to Strapi (${docId || 'single-type'})`;
  logSyncEvent('push_to_strapi', params.collection, 'synced', okMsg);
  return { synced: true, documentId: docId, message: okMsg };
}

export async function deleteEntityFromStrapi(collection: string, documentId: string | null | undefined): Promise<void> {
  if (!documentId || !isStrapiTokenConfigured()) return;
  const res = await strapiFetch(`/api/${collection}/${encodeURIComponent(documentId)}`, { method: 'DELETE' });
  logSyncEvent(
    'push_to_strapi',
    collection,
    res.ok ? 'synced' : 'failed',
    res.ok ? `Deleted ${collection}/${documentId} from Strapi` : res.error || 'Delete failed'
  );
}

/**
 * Apply an incoming Strapi booking update/create into local SQLite (Strapi -> Frontend Admin)
 */
export function upsertBookingFromStrapi(entry: Record<string, any>) {
  const attrs = entry.attributes || entry;
  const docId = String(entry.documentId || entry.id || '');
  const bookingId = attrs.bookingId;
  if (!bookingId) return false;

  const existing = db
    .prepare('SELECT id FROM bookings WHERE booking_id = ? OR (strapi_document_id IS NOT NULL AND strapi_document_id = ?)')
    .get(bookingId, docId) as { id: number } | undefined;

  const validStatuses = new Set([
    'New Enquiry', 'Pending', 'Accepted', 'Rejected', 'Confirmed', 'In Progress', 'Completed', 'Cancelled',
  ]);
  const status = validStatuses.has(attrs.bookingStatus) ? attrs.bookingStatus : 'New Enquiry';
  const validTypes = new Set(['One Way', 'Round Trip', 'Local', 'Outstation']);
  const journeyType = validTypes.has(attrs.journeyType) ? attrs.journeyType : 'Outstation';

  if (existing) {
    db.prepare(`
      UPDATE bookings
      SET customer_name = COALESCE(?, customer_name),
          customer_email = COALESCE(?, customer_email),
          customer_phone = COALESCE(?, customer_phone),
          pickup_location = COALESCE(?, pickup_location),
          destination = COALESCE(?, destination),
          journey_type = ?,
          pickup_date = COALESCE(?, pickup_date),
          pickup_time = COALESCE(?, pickup_time),
          return_date = ?,
          passengers = COALESCE(?, passengers),
          vehicle_preference = COALESCE(?, vehicle_preference),
          estimated_price = ?,
          additional_requirements = ?,
          booking_status = ?,
          admin_notes = ?,
          rejection_reason = ?,
          strapi_document_id = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      attrs.customerName || null,
      attrs.customerEmail || null,
      attrs.customerPhone || null,
      attrs.pickupLocation || null,
      attrs.destination || null,
      journeyType,
      attrs.pickupDate || null,
      attrs.pickupTime || null,
      attrs.returnDate ?? null,
      attrs.passengers ? Number(attrs.passengers) : null,
      attrs.vehiclePreference || null,
      attrs.estimatedPrice != null ? Number(attrs.estimatedPrice) : null,
      attrs.additionalRequirements ?? null,
      status,
      attrs.adminNotes ?? null,
      attrs.rejectionReason ?? null,
      docId || null,
      existing.id
    );
    return true;
  }

  db.prepare(`
    INSERT INTO bookings (
      booking_id, customer_name, customer_email, customer_phone,
      pickup_location, destination, journey_type, pickup_date, pickup_time, return_date,
      passengers, vehicle_preference, estimated_price, additional_requirements,
      booking_status, admin_notes, rejection_reason, strapi_document_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    bookingId,
    attrs.customerName || 'Strapi Customer',
    attrs.customerEmail || 'customer@nandinitravel.com',
    attrs.customerPhone || '',
    attrs.pickupLocation || '',
    attrs.destination || '',
    journeyType,
    attrs.pickupDate || new Date().toISOString().slice(0, 10),
    attrs.pickupTime || '09:00',
    attrs.returnDate ?? null,
    Number(attrs.passengers) || 1,
    attrs.vehiclePreference || 'Sedan',
    attrs.estimatedPrice != null ? Number(attrs.estimatedPrice) : null,
    attrs.additionalRequirements ?? null,
    status,
    attrs.adminNotes ?? null,
    attrs.rejectionReason ?? null,
    docId || null
  );
  return true;
}

/** Apply CMS-managed catalogue records received from a Strapi webhook. */
export function upsertCmsEntryFromStrapi(model: string, entry: Record<string, any>): boolean {
  const value = entry.attributes || entry;
  const documentId = String(entry.documentId || entry.id || '');
  if (!documentId) return false;

  if (model === 'vehicle-category' && value.name) {
    const slug = String(value.slug || value.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const found = db.prepare('SELECT id FROM vehicle_categories WHERE strapi_document_id = ? OR name = ?').get(documentId, value.name) as { id: number } | undefined;
    if (found) db.prepare('UPDATE vehicle_categories SET name=?, slug=?, description=?, sort_order=?, strapi_document_id=? WHERE id=?').run(value.name, slug, value.description || '', Number(value.sortOrder) || 0, documentId, found.id);
    else db.prepare('INSERT INTO vehicle_categories (name, slug, description, sort_order, strapi_document_id) VALUES (?, ?, ?, ?, ?)').run(value.name, slug, value.description || '', Number(value.sortOrder) || 0, documentId);
    return true;
  }
  if (model === 'vehicle' && value.name && value.model) {
    const category = db.prepare('SELECT id FROM vehicle_categories ORDER BY sort_order, id LIMIT 1').get() as { id: number } | undefined;
    if (!category) return false;
    const found = db.prepare('SELECT id FROM vehicles WHERE strapi_document_id = ?').get(documentId) as { id: number } | undefined;
    const params = [value.name, value.model, Number(value.seatingCapacity) || 4, Number(value.luggageCapacity) || 2, Number(value.ratePerKm) || 0, Number(value.baseFare) || 0, value.imageUrl || '', value.features || '', value.isAvailable === false ? 0 : 1, documentId];
    if (found) db.prepare('UPDATE vehicles SET name=?, model=?, seating_capacity=?, luggage_capacity=?, rate_per_km=?, base_fare=?, image_url=?, features=?, is_available=?, strapi_document_id=? WHERE id=?').run(...params, found.id);
    else db.prepare('INSERT INTO vehicles (name, category_id, model, seating_capacity, luggage_capacity, rate_per_km, base_fare, image_url, features, is_available, strapi_document_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(value.name, category.id, ...params.slice(1));
    return true;
  }
  if (model === 'driver' && value.licenseNumber) {
    const found = db.prepare('SELECT id FROM drivers WHERE strapi_document_id = ? OR license_number = ?').get(documentId, value.licenseNumber) as { id: number } | undefined;
    const params = [value.fullName || 'Driver', value.phone || '', value.licenseNumber, Number(value.experienceYears) || 0, value.languages || '', value.status || 'Available', documentId];
    if (found) db.prepare('UPDATE drivers SET full_name=?, phone=?, license_number=?, experience_years=?, languages=?, status=?, strapi_document_id=? WHERE id=?').run(...params, found.id);
    else db.prepare('INSERT INTO drivers (full_name, phone, license_number, experience_years, languages, status, strapi_document_id) VALUES (?, ?, ?, ?, ?, ?, ?)').run(...params);
    return true;
  }
  if (model === 'testimonial' && value.customerName && value.quote) {
    const found = db.prepare('SELECT id FROM testimonials WHERE strapi_document_id = ?').get(documentId) as { id: number } | undefined;
    const params = [value.customerName, value.roleOrCompany || '', value.tripRoute || '', Number(value.rating) || 5, value.quote, value.isPublished === false ? 0 : 1, documentId];
    if (found) db.prepare('UPDATE testimonials SET customer_name=?, role_or_company=?, trip_route=?, rating=?, quote=?, is_published=?, strapi_document_id=? WHERE id=?').run(...params, found.id);
    else db.prepare('INSERT INTO testimonials (customer_name, role_or_company, trip_route, rating, quote, is_published, strapi_document_id) VALUES (?, ?, ?, ?, ?, ?, ?)').run(...params);
    return true;
  }
  return false;
}

/**
 * Full Bidirectional Sync:
 * 1) Pull latest Bookings & Website Settings from Strapi -> Local SQLite
 * 2) Push unsynced local Bookings, Vehicles, Testimonials & Settings -> Strapi
 */
export async function runBidirectionalStrapiSync(): Promise<{
  ok: boolean;
  strapiUrl: string;
  pulled: Record<string, number>;
  pushed: Record<string, number>;
  message: string;
}> {
  const strapiUrl = getStrapiBaseUrl();

  const empty = { ok: false, strapiUrl, pulled: {}, pushed: {}, message: '' };

  if (!isStrapiTokenConfigured()) {
    const msg = `STRAPI_API_TOKEN is not set. Add it to backend/.env to activate two-way sync with ${strapiUrl}.`;
    logSyncEvent('pull_from_strapi', 'all', 'skipped', msg);
    return { ...empty, message: msg };
  }

  const pulled: Record<string, number> = {};
  const pushed: Record<string, number> = {};

  // ── PULL: all CMS collections from Strapi → local SQLite ──────────────────

  // Helper: fetch all pages of a collection
  async function fetchAll(endpoint: string): Promise<any[]> {
    const res = await strapiFetch(`${endpoint}&pagination[pageSize]=200`);
    if (!res.ok) {
      logSyncEvent('pull_from_strapi', endpoint, 'failed', res.error || 'Pull failed');
      return [];
    }
    return Array.isArray(res.data?.data) ? res.data.data : [];
  }

  // 1. Pull vehicle-categories
  const remoteCategories = await fetchAll('/api/vehicle-categories?sort=sortOrder:asc');
  pulled['vehicle-categories'] = 0;
  for (const item of remoteCategories) {
    if (upsertCmsEntryFromStrapi('vehicle-category', item)) pulled['vehicle-categories']++;
  }
  // Delete local categories removed from Strapi
  if (remoteCategories.length > 0) {
    const remoteDocIds = remoteCategories.map((i: any) => i.documentId).filter(Boolean);
    const localCats = db.prepare('SELECT id, strapi_document_id FROM vehicle_categories WHERE strapi_document_id IS NOT NULL').all() as { id: number; strapi_document_id: string }[];
    for (const lc of localCats) {
      if (!remoteDocIds.includes(lc.strapi_document_id)) {
        const inUse = db.prepare('SELECT COUNT(*) as c FROM vehicles WHERE category_id = ?').get(lc.id) as { c: number };
        if (inUse.c === 0) db.prepare('DELETE FROM vehicle_categories WHERE id = ?').run(lc.id);
      }
    }
  }
  logSyncEvent('pull_from_strapi', 'vehicle-categories', 'synced', `Pulled ${pulled['vehicle-categories']} categories`);

  // 2. Pull vehicles
  const remoteVehicles = await fetchAll('/api/vehicles?sort=createdAt:asc');
  pulled['vehicles'] = 0;
  for (const item of remoteVehicles) {
    if (upsertCmsEntryFromStrapi('vehicle', item)) pulled['vehicles']++;
  }
  // Delete local vehicles removed from Strapi
  if (remoteVehicles.length > 0) {
    const remoteDocIds = remoteVehicles.map((i: any) => i.documentId).filter(Boolean);
    const localVehs = db.prepare('SELECT id, strapi_document_id FROM vehicles WHERE strapi_document_id IS NOT NULL').all() as { id: number; strapi_document_id: string }[];
    for (const lv of localVehs) {
      if (!remoteDocIds.includes(lv.strapi_document_id)) {
        db.prepare('DELETE FROM vehicles WHERE id = ?').run(lv.id);
      }
    }
  }
  logSyncEvent('pull_from_strapi', 'vehicles', 'synced', `Pulled ${pulled['vehicles']} vehicles`);

  // 3. Pull drivers
  const remoteDrivers = await fetchAll('/api/drivers?sort=createdAt:asc');
  pulled['drivers'] = 0;
  for (const item of remoteDrivers) {
    if (upsertCmsEntryFromStrapi('driver', item)) pulled['drivers']++;
  }
  if (remoteDrivers.length > 0) {
    const remoteDocIds = remoteDrivers.map((i: any) => i.documentId).filter(Boolean);
    const localDrivers = db.prepare('SELECT id, strapi_document_id FROM drivers WHERE strapi_document_id IS NOT NULL').all() as { id: number; strapi_document_id: string }[];
    for (const ld of localDrivers) {
      if (!remoteDocIds.includes(ld.strapi_document_id)) {
        db.prepare('UPDATE bookings SET assigned_driver_id = NULL WHERE assigned_driver_id = ?').run(ld.id);
        db.prepare('DELETE FROM drivers WHERE id = ?').run(ld.id);
      }
    }
  }
  logSyncEvent('pull_from_strapi', 'drivers', 'synced', `Pulled ${pulled['drivers']} drivers`);

  // 4. Pull testimonials
  const remoteTestimonials = await fetchAll('/api/testimonials?sort=createdAt:asc');
  pulled['testimonials'] = 0;
  for (const item of remoteTestimonials) {
    if (upsertCmsEntryFromStrapi('testimonial', item)) pulled['testimonials']++;
  }
  if (remoteTestimonials.length > 0) {
    const remoteDocIds = remoteTestimonials.map((i: any) => i.documentId).filter(Boolean);
    const localTests = db.prepare('SELECT id, strapi_document_id FROM testimonials WHERE strapi_document_id IS NOT NULL').all() as { id: number; strapi_document_id: string }[];
    for (const lt of localTests) {
      if (!remoteDocIds.includes(lt.strapi_document_id)) {
        db.prepare('DELETE FROM testimonials WHERE id = ?').run(lt.id);
      }
    }
  }
  logSyncEvent('pull_from_strapi', 'testimonials', 'synced', `Pulled ${pulled['testimonials']} testimonials`);

  // 5. Pull bookings
  const remoteBookings = await fetchAll('/api/bookings?sort=createdAt:desc');
  pulled['bookings'] = 0;
  for (const item of remoteBookings) {
    if (upsertBookingFromStrapi(item)) pulled['bookings']++;
  }
  logSyncEvent('pull_from_strapi', 'bookings', 'synced', `Pulled ${pulled['bookings']} bookings`);

  // 6. Pull website settings (single type)
  const settingsRes = await strapiFetch('/api/website-setting');
  if (settingsRes.ok && settingsRes.data?.data) {
    const s = settingsRes.data.data;
    db.prepare(`
      UPDATE website_settings
      SET brand_name        = COALESCE(?, brand_name),
          hero_heading      = COALESCE(?, hero_heading),
          hero_subheading   = COALESCE(?, hero_subheading),
          contact_phone     = COALESCE(?, contact_phone),
          whatsapp_number   = COALESCE(?, whatsapp_number),
          contact_email     = COALESCE(?, contact_email),
          business_address  = COALESCE(?, business_address),
          updated_at        = datetime('now')
      WHERE id = 1
    `).run(
      s.brandName || null, s.heroHeading || null, s.heroSubheading || null,
      s.contactPhone || null, s.whatsappNumber || null, s.contactEmail || null,
      s.businessAddress || null
    );
    pulled['website-setting'] = 1;
    logSyncEvent('pull_from_strapi', 'website-setting', 'synced', 'Pulled website settings');
  }

  // ── PUSH: unsynced local records → Strapi ─────────────────────────────────

  // Push unsynced vehicle-categories
  pushed['vehicle-categories'] = 0;
  const unsyncedCats = db.prepare('SELECT * FROM vehicle_categories WHERE strapi_document_id IS NULL').all() as Record<string, any>[];
  for (const c of unsyncedCats) {
    const r = await pushEntityToStrapi({ collection: 'vehicle-categories', localTable: 'vehicle_categories', localId: c.id, payload: { name: c.name, slug: c.slug, description: c.description, sortOrder: c.sort_order || 0 } });
    if (r.synced) pushed['vehicle-categories']++;
  }

  // Push unsynced vehicles
  pushed['vehicles'] = 0;
  const unsyncedVehicles = db.prepare('SELECT * FROM vehicles WHERE strapi_document_id IS NULL').all() as Record<string, any>[];
  for (const v of unsyncedVehicles) {
    const r = await pushEntityToStrapi({ collection: 'vehicles', localTable: 'vehicles', localId: v.id, payload: { name: v.name, model: v.model, seatingCapacity: v.seating_capacity, luggageCapacity: v.luggage_capacity, ratePerKm: v.rate_per_km, baseFare: v.base_fare, imageUrl: v.image_url, features: v.features, isAvailable: Boolean(v.is_available) } });
    if (r.synced) pushed['vehicles']++;
  }

  // Push unsynced drivers
  pushed['drivers'] = 0;
  const unsyncedDrivers = db.prepare('SELECT * FROM drivers WHERE strapi_document_id IS NULL').all() as Record<string, any>[];
  for (const d of unsyncedDrivers) {
    const r = await pushEntityToStrapi({ collection: 'drivers', localTable: 'drivers', localId: d.id, payload: { fullName: d.full_name, phone: d.phone, licenseNumber: d.license_number, experienceYears: d.experience_years, languages: d.languages, status: d.status } });
    if (r.synced) pushed['drivers']++;
  }

  // Push unsynced testimonials
  pushed['testimonials'] = 0;
  const unsyncedTests = db.prepare('SELECT * FROM testimonials WHERE strapi_document_id IS NULL').all() as Record<string, any>[];
  for (const t of unsyncedTests) {
    const r = await pushEntityToStrapi({ collection: 'testimonials', localTable: 'testimonials', localId: t.id, payload: { customerName: t.customer_name, roleOrCompany: t.role_or_company, tripRoute: t.trip_route, rating: t.rating, quote: t.quote, isPublished: Boolean(t.is_published) } });
    if (r.synced) pushed['testimonials']++;
  }

  // Push unsynced bookings
  pushed['bookings'] = 0;
  const unsyncedBookings = db.prepare('SELECT * FROM bookings WHERE strapi_document_id IS NULL').all() as Record<string, any>[];
  for (const b of unsyncedBookings) {
    const r = await pushEntityToStrapi({ collection: 'bookings', localTable: 'bookings', localId: b.id, payload: { bookingId: b.booking_id, customerName: b.customer_name, customerEmail: b.customer_email, customerPhone: b.customer_phone, pickupLocation: b.pickup_location, destination: b.destination, journeyType: b.journey_type, pickupDate: b.pickup_date, pickupTime: b.pickup_time, returnDate: b.return_date, passengers: b.passengers, vehiclePreference: b.vehicle_preference, estimatedPrice: b.estimated_price, additionalRequirements: b.additional_requirements, bookingStatus: b.booking_status, adminNotes: b.admin_notes, rejectionReason: b.rejection_reason } });
    if (r.synced) pushed['bookings']++;
  }

  const pulledSummary = Object.entries(pulled).map(([k, v]) => `${v} ${k}`).join(', ');
  const pushedSummary = Object.entries(pushed).map(([k, v]) => `${v} ${k}`).join(', ');
  const message = `Full two-way sync complete — pulled: ${pulledSummary} | pushed: ${pushedSummary}`;

  return { ok: true, strapiUrl, pulled, pushed, message };
}

export function getRecentStrapiSyncLogs() {
  return db
    .prepare(`
      SELECT id, direction, entity_type as entityType, status, detail, created_at as createdAt
      FROM strapi_sync_logs
      ORDER BY id DESC
      LIMIT 40
    `)
    .all();
}
