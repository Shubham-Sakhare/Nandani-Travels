/**
 * One-time/full sync: pushes ALL local SQLite data (Nandini Travel)
 * into the local Strapi CMS, replacing whatever is currently there.
 *
 * Run from backend/:  node scripts/push-to-strapi.cjs
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const env = {};
for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
  const i = line.indexOf('=');
  if (i > 0 && !line.trim().startsWith('#')) env[line.slice(0, i)] = line.slice(i + 1).replace(/^["']|["']$/g, '');
}
const TOKEN = env.STRAPI_API_TOKEN;
const BASE = (env.STRAPI_API_URL || 'http://localhost:1337').replace(/\/+$/, '');

if (!TOKEN) {
  console.error('STRAPI_API_TOKEN missing in backend/.env');
  process.exit(1);
}

const db = require('better-sqlite3')(path.join(root, 'data', 'nandini_travel.db'));
db.pragma('busy_timeout = 10000');

async function api(method, endpoint, body) {
  const res = await fetch(BASE + endpoint, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${method} ${endpoint} -> ${res.status}: ${JSON.stringify(data).slice(0, 300)}`);
  }
  return data;
}

async function clearCollection(collection) {
  const res = await api('GET', `/api/${collection}?pagination[pageSize]=100&sort=createdAt:asc`);
  const entries = Array.isArray(res.data) ? res.data : [];
  for (const e of entries) {
    if (e.documentId) {
      await api('DELETE', `/api/${collection}/${e.documentId}`);
    }
  }
  return entries.length;
}

async function push(collection, payload) {
  const res = await api('POST', `/api/${collection}`, { data: payload });
  return res.data?.documentId;
}

async function main() {
  const stats = {};

  // 1. Vehicle categories
  stats.categoriesCleared = await clearCollection('vehicle-categories');
  const cats = db.prepare('SELECT * FROM vehicle_categories ORDER BY sort_order, id').all();
  const catIds = [];
  for (const c of cats) {
    const docId = await push('vehicle-categories', {
      name: c.name,
      slug: c.slug,
      description: c.description,
      sortOrder: c.sort_order || 0,
    });
    catIds.push({ id: c.id, docId });
  }
  stats.categoriesPushed = catIds.length;

  // 2. Vehicles
  stats.vehiclesCleared = await clearCollection('vehicles');
  const vehicles = db.prepare('SELECT * FROM vehicles ORDER BY id').all();
  for (const v of vehicles) {
    const docId = await push('vehicles', {
      name: v.name,
      model: v.model,
      seatingCapacity: v.seating_capacity,
      luggageCapacity: v.luggage_capacity,
      ratePerKm: v.rate_per_km,
      baseFare: v.base_fare,
      imageUrl: v.image_url,
      features: v.features,
      isAvailable: Boolean(v.is_available),
    });
    if (docId) db.prepare('UPDATE vehicles SET strapi_document_id = ? WHERE id = ?').run(docId, v.id);
  }
  stats.vehiclesPushed = vehicles.length;

  // 3. Drivers
  stats.driversCleared = await clearCollection('drivers');
  const drivers = db.prepare('SELECT * FROM drivers ORDER BY id').all();
  for (const d of drivers) {
    const docId = await push('drivers', {
      fullName: d.full_name,
      phone: d.phone,
      licenseNumber: d.license_number,
      experienceYears: d.experience_years,
      languages: d.languages,
      status: d.status,
    });
    if (docId) db.prepare('UPDATE drivers SET strapi_document_id = ? WHERE id = ?').run(docId, d.id);
  }
  stats.driversPushed = drivers.length;

  // 4. Testimonials
  stats.testimonialsCleared = await clearCollection('testimonials');
  const testimonials = db.prepare('SELECT * FROM testimonials ORDER BY id').all();
  for (const t of testimonials) {
    const docId = await push('testimonials', {
      customerName: t.customer_name,
      roleOrCompany: t.role_or_company,
      tripRoute: t.trip_route,
      rating: t.rating,
      quote: t.quote,
      isPublished: Boolean(t.is_published),
    });
    if (docId) db.prepare('UPDATE testimonials SET strapi_document_id = ? WHERE id = ?').run(docId, t.id);
  }
  stats.testimonialsPushed = testimonials.length;

  // 5. Bookings
  stats.bookingsCleared = await clearCollection('bookings');
  const bookings = db.prepare('SELECT * FROM bookings ORDER BY id').all();
  for (const b of bookings) {
    const docId = await push('bookings', {
      bookingId: b.booking_id,
      customerName: b.customer_name,
      customerEmail: b.customer_email,
      customerPhone: b.customer_phone,
      pickupLocation: b.pickup_location,
      destination: b.destination,
      journeyType: b.journey_type,
      pickupDate: String(b.pickup_date || '').slice(0, 10),
      pickupTime: /^\d{2}:\d{2}$/.test(String(b.pickup_time || '')) ? `${b.pickup_time}:00` : String(b.pickup_time || '00:00:00'),
      returnDate: b.return_date ? String(b.return_date).slice(0, 10) : null,
      passengers: b.passengers,
      vehiclePreference: b.vehicle_preference,
      estimatedPrice: b.estimated_price,
      additionalRequirements: b.additional_requirements,
      bookingStatus: b.booking_status,
      adminNotes: b.admin_notes,
      rejectionReason: b.rejection_reason,
    });
    if (docId) db.prepare('UPDATE bookings SET strapi_document_id = ? WHERE id = ?').run(docId, b.id);
  }
  stats.bookingsPushed = bookings.length;

  // 6. Website settings (single type)
  const s = db.prepare('SELECT * FROM website_settings WHERE id = 1').get();
  if (s) {
    await api('PUT', '/api/website-setting', {
      data: {
        brandName: s.brand_name,
        heroHeading: s.hero_heading,
        heroSubheading: s.hero_subheading,
        contactPhone: s.contact_phone,
        whatsappNumber: s.whatsapp_number,
        contactEmail: s.contact_email,
        businessAddress: s.business_address,
      },
    });
    stats.settingsPushed = true;
  }

  console.log('SYNC COMPLETE');
  console.log(JSON.stringify(stats, null, 2));
}

main().catch((e) => {
  console.error('SYNC FAILED:', e.message);
  process.exit(1);
});
