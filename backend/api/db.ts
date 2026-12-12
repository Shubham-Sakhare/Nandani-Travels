import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const dataDir = path.resolve(import.meta.dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'nandini_travel.db');
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT,
      role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'admin')),
      auth_provider TEXT NOT NULL DEFAULT 'local' CHECK(auth_provider IN ('local', 'google')),
      google_sub TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customer_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      address TEXT DEFAULT '',
      city TEXT DEFAULT '',
      preferred_vehicle TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_hash TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('customer', 'admin')),
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS vehicle_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS managed_locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      place_type TEXT NOT NULL CHECK(place_type IN ('Country', 'State / UT', 'City', 'Town', 'Village', 'Other')),
      state_or_region TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT 'India',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category_id INTEGER NOT NULL REFERENCES vehicle_categories(id) ON DELETE RESTRICT,
      model TEXT NOT NULL,
      seating_capacity INTEGER NOT NULL,
      luggage_capacity INTEGER NOT NULL,
      transmission TEXT NOT NULL DEFAULT 'Automatic',
      fuel_type TEXT NOT NULL DEFAULT 'Diesel / Hybrid',
      rate_per_km REAL NOT NULL DEFAULT 18,
      base_fare REAL NOT NULL DEFAULT 2500,
      image_url TEXT NOT NULL,
      features TEXT NOT NULL DEFAULT '',
      is_available INTEGER NOT NULL DEFAULT 1,
      featured INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS drivers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      license_number TEXT NOT NULL UNIQUE,
      experience_years INTEGER NOT NULL DEFAULT 5,
      languages TEXT NOT NULL DEFAULT 'English, Hindi',
      status TEXT NOT NULL DEFAULT 'Available' CHECK(status IN ('Available', 'On Trip', 'Off Duty')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id TEXT NOT NULL UNIQUE,
      customer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      pickup_location TEXT NOT NULL,
      destination TEXT NOT NULL,
      journey_type TEXT NOT NULL CHECK(journey_type IN ('One Way', 'Round Trip', 'Local', 'Outstation')),
      pickup_date TEXT NOT NULL,
      pickup_time TEXT NOT NULL,
      return_date TEXT,
      passengers INTEGER NOT NULL DEFAULT 1,
      vehicle_preference TEXT NOT NULL,
      assigned_vehicle_id INTEGER REFERENCES vehicles(id) ON DELETE SET NULL,
      assigned_driver_id INTEGER REFERENCES drivers(id) ON DELETE SET NULL,
      estimated_price REAL,
      additional_requirements TEXT,
      booking_status TEXT NOT NULL DEFAULT 'New Enquiry' CHECK(booking_status IN (
        'New Enquiry', 'Pending', 'Accepted', 'Rejected', 'Confirmed', 'In Progress', 'Completed', 'Cancelled'
      )),
      admin_notes TEXT,
      rejection_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS testimonials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_name TEXT NOT NULL,
      role_or_company TEXT NOT NULL,
      trip_route TEXT NOT NULL,
      rating INTEGER NOT NULL DEFAULT 5,
      quote TEXT NOT NULL,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_enquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'New' CHECK(status IN ('New', 'Reviewed', 'Resolved')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id TEXT,
      recipient_type TEXT NOT NULL CHECK(recipient_type IN ('customer', 'admin')),
      recipient_contact TEXT NOT NULL,
      channel TEXT NOT NULL CHECK(channel IN ('email', 'sms', 'whatsapp', 'in_app')),
      event_type TEXT NOT NULL,
      message TEXT NOT NULL,
      delivery_status TEXT NOT NULL CHECK(delivery_status IN ('sent', 'logged', 'not_configured', 'failed')),
      provider_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS website_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      brand_name TEXT NOT NULL,
      hero_heading TEXT NOT NULL,
      hero_subheading TEXT NOT NULL,
      about_heading TEXT NOT NULL,
      about_description TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      whatsapp_number TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      business_address TEXT NOT NULL,
      operating_hours TEXT NOT NULL,
      email_notifications_enabled INTEGER NOT NULL DEFAULT 1,
      sms_notifications_enabled INTEGER NOT NULL DEFAULT 1,
      whatsapp_notifications_enabled INTEGER NOT NULL DEFAULT 1,
      admin_notification_whatsapp TEXT NOT NULL DEFAULT '',
      admin_notification_email TEXT NOT NULL,
      admin_notification_phone TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS strapi_sync_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      direction TEXT NOT NULL CHECK(direction IN ('push_to_strapi', 'pull_from_strapi', 'webhook_from_strapi')),
      entity_type TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('synced', 'skipped', 'failed')),
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_user_id INTEGER,
      admin_name TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS booking_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_row_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      booking_id TEXT NOT NULL,
      stage_minutes INTEGER NOT NULL CHECK(stage_minutes IN (60, 30, 15, 5)),
      scheduled_for TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN (
        'scheduled', 'sent', 'snoozed', 'stopped', 'skipped'
      )),
      sent_at TEXT,
      responded_at TEXT,
      response_choice TEXT CHECK(response_choice IN ('remind_later', 'dont_remind')),
      whatsapp_delivery TEXT,
      provider_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(booking_row_id, stage_minutes)
    );

    CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(booking_status);
    CREATE INDEX IF NOT EXISTS idx_bookings_customer ON bookings(customer_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_created ON bookings(created_at);
    CREATE INDEX IF NOT EXISTS idx_sessions_hash ON sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_reminders_due ON booking_reminders(status, scheduled_for);
    CREATE INDEX IF NOT EXISTS idx_managed_locations_search ON managed_locations(is_active, name);
  `);

  const ensureColumn = (table: string, col: string, def: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    if (!cols.some((c) => c.name === col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    }
  };

  ensureColumn('bookings', 'strapi_document_id', 'TEXT');
  ensureColumn('bookings', 'distance_km', 'REAL');
  ensureColumn('bookings', 'duration_text', 'TEXT');
  ensureColumn('bookings', 'reminders_stopped', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('bookings', 'reminders_stopped_at', 'TEXT');
  ensureColumn('vehicles', 'strapi_document_id', 'TEXT');
  ensureColumn('vehicles', 'rate_per_km_ac', 'REAL');
  ensureColumn('vehicles', 'rate_per_km_non_ac', 'REAL');
  ensureColumn('vehicles', 'driver_betta', 'REAL');
  ensureColumn('vehicle_categories', 'strapi_document_id', 'TEXT');
  ensureColumn('drivers', 'strapi_document_id', 'TEXT');
  ensureColumn('testimonials', 'strapi_document_id', 'TEXT');
  ensureColumn('website_settings', 'admin_notification_whatsapp', "TEXT NOT NULL DEFAULT ''");

  db.prepare(`
    DELETE FROM notifications
    WHERE id NOT IN (
      SELECT MAX(id)
      FROM notifications
      WHERE booking_id IS NOT NULL
      GROUP BY booking_id, recipient_type, recipient_contact, channel, event_type
    )
  `).run();
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_idempotency
    ON notifications(booking_id, recipient_type, recipient_contact, channel, event_type)
    WHERE booking_id IS NOT NULL
  `);

  db.prepare(`
    UPDATE website_settings
    SET admin_notification_whatsapp = whatsapp_number
    WHERE admin_notification_whatsapp = ''
  `).run();

  seedInitialCatalog();
  const adminEmail = process.env.ADMIN_EMAIL?.trim();
  if (adminEmail) {
    db.prepare(`
      UPDATE website_settings
      SET admin_notification_email = ?
      WHERE id = 1
    `).run(adminEmail);
  }

  // Migrate old placeholder phone/WhatsApp defaults to 9096337434 if not customized by admin
  db.prepare(`
    UPDATE website_settings
    SET contact_phone = CASE WHEN contact_phone IN ('+91 98204 51100', '+91 90963 37434') THEN '+91 77218 05987' ELSE contact_phone END,
        whatsapp_number = CASE WHEN whatsapp_number IN ('919820451100', '919096337434') THEN '917721805987' ELSE whatsapp_number END,
        admin_notification_phone = CASE WHEN admin_notification_phone IN ('+91 98204 51100', '+91 90963 37434') THEN '+91 77218 05987' ELSE admin_notification_phone END,
        contact_email = CASE WHEN contact_email IN ('concierge@nandinitravel.com', 'dispatch@nandinitravel.com') THEN 'nandinimh2463@gmail.com' ELSE contact_email END,
        admin_notification_whatsapp = CASE WHEN admin_notification_whatsapp IN ('919820451100', '919096337434') THEN '917721805987' ELSE admin_notification_whatsapp END,
        updated_at = datetime('now')
    WHERE id = 1
  `).run();
}

function seedInitialCatalog() {
  const settingsCount = db.prepare('SELECT COUNT(*) as count FROM website_settings').get() as { count: number };
  if (settingsCount.count === 0) {
    db.prepare(`
      INSERT INTO website_settings (
        id, brand_name, hero_heading, hero_subheading, about_heading, about_description,
        contact_phone, whatsapp_number, contact_email, business_address, operating_hours,
        email_notifications_enabled, sms_notifications_enabled, whatsapp_notifications_enabled,
        admin_notification_whatsapp, admin_notification_email, admin_notification_phone
      ) VALUES (
        1,
        'NANDINI TRAVEL',
        'Your Journey, Our Responsibility',
        'Book your perfect ride with Nandini Travel.',
        'Chauffeur-Driven Precision Across Every Mile',
        'Nandini Travel delivers punctual, private ground transportation for airport transfers, executive schedules, outstation itineraries, and family journeys. Every reservation is personally reviewed by our dispatch desk to pair you with a vetted chauffeur and immaculate vehicle.',
        '+91 77218 05987',
        '917721805987',
        'nandinimh2463@gmail.com',
        'Suite 402, Meridian Business Plaza, Bandra Kurla Complex, Mumbai 400051',
        '24/7 Dispatch & Concierge Desk',
        1, 1, 1,
        '917721805987',
        'nandinimh2463@gmail.com',
        '+91 77218 05987'
      )
    `).run();
  }

  const catCount = db.prepare('SELECT COUNT(*) as count FROM vehicle_categories').get() as { count: number };
  if (catCount.count === 0) {
    const insertCat = db.prepare(
      'INSERT INTO vehicle_categories (name, slug, description, sort_order) VALUES (?, ?, ?, ?)'
    );
    const categories = [
      ['Sedan', 'sedan', 'Refined four-door sedans tailored for business travel and airport transfers.', 1],
      ['SUV', 'suv', 'Commanding all-terrain SUVs built for executive highway comfort and presence.', 2],
      ['Innova', 'innova', 'Reliable multi-purpose vehicles engineered for smooth intercity family tours.', 3],
      ['Innova Crysta', 'innova-crysta', 'Captain-seat premium MPVs offering generous legroom and luggage space.', 4],
      ['Tempo Traveller', 'tempo-traveller', 'Spacious luxury group coaches ideal for corporate delegations and family retreats.', 5],
      ['Luxury Cars', 'luxury-cars', 'Flagship German luxury limousines for VIP transfers, weddings, and diplomacy.', 6],
    ];
    for (const c of categories) {
      insertCat.run(...c);
    }
  }

  const vehCount = db.prepare('SELECT COUNT(*) as count FROM vehicles').get() as { count: number };
  if (vehCount.count === 0) {
    const getCatId = db.prepare('SELECT id FROM vehicle_categories WHERE slug = ?');
    const insertVeh = db.prepare(`
      INSERT INTO vehicles (
        name, category_id, model, seating_capacity, luggage_capacity,
        transmission, fuel_type, rate_per_km, base_fare, image_url, features, is_available, featured
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
    `);

    const sedanId = (getCatId.get('sedan') as { id: number }).id;
    const suvId = (getCatId.get('suv') as { id: number }).id;
    const innovaId = (getCatId.get('innova') as { id: number }).id;
    const crystaId = (getCatId.get('innova-crysta') as { id: number }).id;
    const tempoId = (getCatId.get('tempo-traveller') as { id: number }).id;
    const luxuryId = (getCatId.get('luxury-cars') as { id: number }).id;

    const vehicles = [
      [
        'Executive Sedan',
        sedanId,
        'Honda City / Skoda Slavia',
        4,
        3,
        'Automatic',
        'Petrol Hybrid',
        16,
        2200,
        '/src/assets/images/fleet_sedan_1796588332554.jpg',
        'Dual-Zone Climate, Bottled Water, Leather Upholstery, Wi-Fi Hotspot',
      ],
      [
        'Signature SUV',
        suvId,
        'Toyota Fortuner Legender',
        6,
        4,
        'Automatic',
        'Diesel',
        26,
        4200,
        '/src/assets/images/fleet_suv_1796588334478.jpg',
        'All-Terrain Suspension, Privacy Glass, Plush Leather Cabin, USB-C Charging',
      ],
      [
        'Innova Touring',
        innovaId,
        'Toyota Innova Touring Edition',
        7,
        4,
        'Manual / Auto',
        'Diesel',
        19,
        2800,
        '/src/assets/images/fleet_innova_crysta_1796588334419.jpg',
        'Rear AC Vents, Reclining Bench Seats, Highway Stability, First-Aid Kit',
      ],
      [
        'Innova Crysta Captain',
        crystaId,
        'Toyota Innova Crysta ZX',
        6,
        5,
        'Automatic',
        'Diesel',
        22,
        3400,
        '/src/assets/images/fleet_innova_crysta_1796588334419.jpg',
        'Captain Lounge Seats, Ambient Cabin Lighting, Flight Tracking, Chauffeur Attire',
      ],
      [
        'Luxury Tempo Traveller',
        tempoId,
        'Force Urbania / Executive Coach',
        12,
        10,
        'Manual',
        'Diesel',
        32,
        5800,
        '/src/assets/images/fleet_tempo_traveller_1796588335434.jpg',
        '12 Maharaja Recliners, Panoramic Windows, Individual Reading Lamps, PA System',
      ],
      [
        'Flagship Luxury Limousine',
        luxuryId,
        'Mercedes-Benz S-Class / E-Class LWB',
        3,
        3,
        'Automatic',
        'Mild Hybrid',
        65,
        11500,
        '/src/assets/images/fleet_luxury_car_1796588336005.jpg',
        'Executive Rear Lounge, Acoustic Glass, Complimentary Refreshments, VIP Meet & Greet',
      ],
    ];

    for (const v of vehicles) {
      insertVeh.run(...v);
    }
  }

  const driverCount = db.prepare('SELECT COUNT(*) as count FROM drivers').get() as { count: number };
  if (driverCount.count === 0) {
    const insertDriver = db.prepare(`
      INSERT INTO drivers (full_name, phone, license_number, experience_years, languages, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertDriver.run('Rajesh Deshmukh', '+91 98201 44210', 'MH01-2014-0084921', 12, 'English, Hindi, Marathi', 'Available');
    insertDriver.run('Vikram Singh Rathore', '+91 98201 44218', 'MH02-2016-0039104', 10, 'English, Hindi', 'Available');
    insertDriver.run('Arvind Nair', '+91 98201 44225', 'MH01-2015-0072819', 11, 'English, Hindi, Malayalam', 'Available');
    insertDriver.run('Suresh Patil', '+91 98201 44239', 'MH04-2018-0051640', 8, 'English, Hindi, Marathi', 'Available');
  }

  const testCount = db.prepare('SELECT COUNT(*) as count FROM testimonials').get() as { count: number };
  if (testCount.count === 0) {
    const insertTest = db.prepare(`
      INSERT INTO testimonials (customer_name, role_or_company, trip_route, rating, quote, is_published)
      VALUES (?, ?, ?, ?, ?, 1)
    `);
    insertTest.run(
      'Ananya Kulkarni',
      'VP of Operations, Meridian FinTech',
      'Mumbai Airport to Pune Executive Round Trip',
      5,
      'Our visiting board directors needed four coordinated transfers across two days. Nandini Travel assigned uniformed chauffeurs, tracked every flight landing, and confirmed every vehicle number 12 hours ahead of schedule.',
    );
    insertTest.run(
      'Siddharth Mehta',
      'Managing Partner, Mehta & Associates',
      'Mumbai to Lonavala Weekend Family Retreat',
      5,
      'The Innova Crysta arrived fifteen minutes early in immaculate condition. Our chauffeur knew every highway bypass and made a five-hour family journey feel effortless from door to door.',
    );
    insertTest.run(
      'Priya Raghavan',
      'Head of Hospitality, Atelier Events',
      'Corporate Summit Fleet — 12-Seater Coach & Luxury Sedans',
      5,
      'Having a single dispatch team approve bookings, assign dedicated drivers, and share live status updates eliminated every transport headache during our three-day leadership summit.',
    );
  }
}
