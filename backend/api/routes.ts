import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express from 'express';
import { z } from 'zod';
import { db } from './db.ts';
import {
  createSession,
  hasClaimedAdmin,
  hasEnvAdminConfigured,
  hashPassword,
  hashToken,
  optionalAuth,
  requireAdminAuth,
  requireCustomerAuth,
  revokeSession,
  verifyEnvAdminCredentials,
  verifyPassword,
  type AuthRequest,
} from './auth.ts';
import {
  buildCompletionInvoicePdf,
  buildContactEnquiryEmail,
  dispatchEmail,
  getIntegrationStatus,
  notifyBookingCreated,
  notifyBookingStatusUpdated,
} from './notifications.ts';
import {
  checkStrapiHealth,
  deleteEntityFromStrapi,
  getRecentStrapiSyncLogs,
  pushEntityToStrapi,
  runBidirectionalStrapiSync,
  upsertCmsEntryFromStrapi,
  upsertBookingFromStrapi,
} from './strapi.ts';
import {
  cancelRemindersForBooking,
  listAdminReminders,
  respondToReminder,
  resumeRemindersForBooking,
  scheduleBookingReminders,
  triggerBookingReminderStage,
  verifyReminderActionToken,
} from './reminders.ts';

export const apiRouter = express.Router();

const SAFE_IMAGE_REGEX = /^(\/src\/assets\/[a-zA-Z0-9._/-]+|\/uploads\/vehicles\/[a-zA-Z0-9._-]+|https?:\/\/[^\s"'<>]+)$/;
const VEHICLE_UPLOADS_DIR = path.resolve(import.meta.dirname, '..', 'data', 'uploads', 'vehicles');
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function detectImageExtension(buf: Buffer): '.jpg' | '.png' | '.webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return '.png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return '.webp';
  }
  return null;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'category';
}

function normalizeIndianMobileNumber(value: string): string | null {
  if (!/^[\d\s()+-]+$/.test(value)) return null;
  const digits = value.replace(/\D/g, '');
  const nationalNumber = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(nationalNumber) ? `+91${nationalNumber}` : null;
}

function generateBookingId(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  for (let i = 0; i < 8; i++) {
    const suffix = crypto.randomInt(1000, 9999);
    const candidate = `NT-${y}${m}${d}-${suffix}`;
    const exists = db.prepare('SELECT 1 FROM bookings WHERE booking_id = ?').get(candidate);
    if (!exists) return candidate;
  }
  return `NT-${y}${m}${d}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function mapVehicle(row: Record<string, any>) {
  return {
    id: row.id,
    name: row.name,
    categoryId: row.category_id,
    categoryName: row.category_name,
    model: row.model,
    seatingCapacity: row.seating_capacity,
    luggageCapacity: row.luggage_capacity,
    transmission: row.transmission,
    fuelType: row.fuel_type,
    ratePerKm: row.rate_per_km,
    baseFare: row.base_fare,
    ratePerKmAc: row.rate_per_km_ac ?? null,
    ratePerKmNonAc: row.rate_per_km_non_ac ?? null,
    driverBetta: row.driver_betta ?? null,
    imageUrl: row.image_url,
    features: row.features,
    isAvailable: Boolean(row.is_available),
    featured: Boolean(row.featured),
  };
}

function mapBooking(row: Record<string, any>) {
  return {
    id: row.id,
    bookingId: row.booking_id,
    customerId: row.customer_id ?? null,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    pickupLocation: row.pickup_location,
    destination: row.destination,
    journeyType: row.journey_type,
    pickupDate: row.pickup_date,
    pickupTime: row.pickup_time,
    returnDate: row.return_date ?? null,
    passengers: row.passengers,
    vehiclePreference: row.vehicle_preference,
    assignedVehicleId: row.assigned_vehicle_id ?? null,
    assignedVehicleName: row.assigned_vehicle_name ?? null,
    assignedDriverId: row.assigned_driver_id ?? null,
    assignedDriverName: row.assigned_driver_name ?? null,
    assignedDriverPhone: row.assigned_driver_phone ?? null,
    estimatedPrice: row.estimated_price ?? null,
    distanceKm: row.distance_km ?? null,
    durationText: row.duration_text ?? null,
    additionalRequirements: row.additional_requirements ?? null,
    bookingStatus: row.booking_status,
    adminNotes: row.admin_notes ?? null,
    rejectionReason: row.rejection_reason ?? null,
    remindersStopped: Boolean(row.reminders_stopped),
    remindersStoppedAt: row.reminders_stopped_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSettings(row: Record<string, any>) {
  return {
    brandName: row.brand_name,
    heroHeading: row.hero_heading,
    heroSubheading: row.hero_subheading,
    aboutHeading: row.about_heading,
    aboutDescription: row.about_description,
    contactPhone: row.contact_phone,
    whatsappNumber: row.whatsapp_number,
    contactEmail: row.contact_email,
    businessAddress: row.business_address,
    operatingHours: row.operating_hours,
    emailNotificationsEnabled: Boolean(row.email_notifications_enabled),
    smsNotificationsEnabled: Boolean(row.sms_notifications_enabled),
    whatsappNotificationsEnabled: Boolean(row.whatsapp_notifications_enabled),
    adminNotificationWhatsApp: row.admin_notification_whatsapp || row.whatsapp_number,
    adminNotificationEmail: row.admin_notification_email,
    adminNotificationPhone: row.admin_notification_phone,
  };
}

function mapPublicSettings(row: Record<string, any>) {
  return {
    ...mapSettings(row),
    adminNotificationWhatsApp: '',
    adminNotificationEmail: '',
    adminNotificationPhone: '',
  };
}

function logAdminAudit(
  req: AuthRequest,
  action: string,
  entityType: string,
  entityId: string | number | null,
  detail: string
) {
  try {
    db.prepare(`
      INSERT INTO admin_audit_logs (admin_user_id, admin_name, action, entity_type, entity_id, detail)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      req.user?.id || null,
      req.user?.fullName || 'Administrator',
      action,
      entityType,
      entityId === null ? null : String(entityId),
      detail.slice(0, 1000)
    );
  } catch (err) {
    console.error('Failed to record admin audit log:', err);
  }
}

const BOOKING_SELECT_SQL = `
  SELECT
    b.*,
    v.name AS assigned_vehicle_name,
    d.full_name AS assigned_driver_name,
    d.phone AS assigned_driver_phone
  FROM bookings b
  LEFT JOIN vehicles v ON v.id = b.assigned_vehicle_id
  LEFT JOIN drivers d ON d.id = b.assigned_driver_id
`;

// ==========================================
// PUBLIC STOREFRONT & CATALOG ROUTES
// ==========================================

apiRouter.get('/public/bootstrap', (_req, res) => {
  try {
    const categories = db
      .prepare('SELECT id, name, slug, description, sort_order as sortOrder FROM vehicle_categories ORDER BY sort_order ASC, id ASC')
      .all();

    const vehicles = (
      db
        .prepare(`
          SELECT v.*, c.name AS category_name
          FROM vehicles v
          INNER JOIN vehicle_categories c ON c.id = v.category_id
          ORDER BY c.sort_order ASC, v.id ASC
        `)
        .all() as Record<string, any>[]
    ).map(mapVehicle);

    const testimonials = (
      db
        .prepare(`
          SELECT id, customer_name as customerName, role_or_company as roleOrCompany,
                 trip_route as tripRoute, rating, quote, is_published as isPublished, created_at as createdAt
          FROM testimonials
          WHERE is_published = 1
          ORDER BY id DESC
        `)
        .all() as Record<string, any>[]
    ).map((t) => ({ ...t, isPublished: Boolean(t.isPublished) }));

    const settingsRow = db.prepare('SELECT * FROM website_settings WHERE id = 1').get() as Record<string, any>;

    res.json({
      categories,
      vehicles,
      testimonials,
      settings: mapPublicSettings(settingsRow),
      integrations: getIntegrationStatus(),
    });
  } catch (err) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ error: 'Unable to load travel catalog.' });
  }
});

apiRouter.get('/public/locations', (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (query.length < 2) return res.json({ locations: [] });

  try {
    const pattern = `%${query}%`;
    const prefix = `${query}%`;
    const rows = db.prepare(`
      SELECT id, name, place_type AS placeType,
             state_or_region AS stateOrRegion, country
      FROM managed_locations
      WHERE is_active = 1
        AND (name LIKE ? COLLATE NOCASE
          OR state_or_region LIKE ? COLLATE NOCASE
          OR country LIKE ? COLLATE NOCASE)
      ORDER BY
        CASE WHEN name = ? COLLATE NOCASE THEN 0
             WHEN name LIKE ? COLLATE NOCASE THEN 1
             ELSE 2 END,
        name COLLATE NOCASE
      LIMIT 15
    `).all(pattern, pattern, pattern, query, prefix) as Record<string, any>[];

    res.json({
      locations: rows.map((row) => ({
        ...row,
        displayName: row.placeType === 'Country'
          ? row.name
          : [row.name, row.stateOrRegion, row.country].filter(Boolean).join(', '),
      })),
    });
  } catch (err) {
    console.error('Public location search error:', err);
    res.status(500).json({ error: 'Unable to search saved places.' });
  }
});

// ==========================================
// PUBLIC & AUTHENTICATED BOOKING SUBMISSION
// ==========================================

const createBookingSchema = z.object({
  customerName: z.string().trim().min(2, 'Full name is required').max(120),
  customerEmail: z.string().trim().email('Valid email address is required').max(160),
  customerPhone: z.string().trim().max(25).refine(
    (value) => normalizeIndianMobileNumber(value) !== null,
    'Enter a valid 10-digit Indian mobile number.'
  ),
  pickupLocation: z.string().trim().min(2, 'Pickup location is required').max(200),
  destination: z.string().trim().min(2, 'Destination is required').max(200),
  journeyType: z.enum(['One Way', 'Round Trip', 'Local', 'Outstation']),
  pickupDate: z.string().trim().min(8, 'Pickup date is required').max(20),
  pickupTime: z.string().trim().min(3, 'Pickup time is required').max(20),
  returnDate: z.string().trim().max(20).optional().nullable(),
  passengers: z.coerce.number().int().min(1).max(40),
  vehiclePreference: z.string().trim().min(2, 'Vehicle preference is required').max(120),
  distanceKm: z.coerce.number().nonnegative().max(10000).optional().nullable(),
  durationText: z.string().trim().max(80).optional().nullable(),
  estimatedPrice: z.coerce.number().nonnegative().max(10000000).optional().nullable(),
  additionalRequirements: z.string().trim().max(1000).optional().nullable(),
});

apiRouter.post('/bookings', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = createBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid booking details.' });
  }

  const data = parsed.data;
  const normalizedCustomerPhone = normalizeIndianMobileNumber(data.customerPhone);
  if (!normalizedCustomerPhone) {
    return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
  }
  if (data.journeyType === 'Round Trip' && data.returnDate && data.returnDate < data.pickupDate) {
    return res.status(400).json({ error: 'Return date cannot be earlier than pickup date.' });
  }

  try {
    const bookingId = generateBookingId();
    const customerId = req.user?.role === 'customer' ? req.user.id : null;

    const result = db.prepare(`
      INSERT INTO bookings (
        booking_id, customer_id, customer_name, customer_email, customer_phone,
        pickup_location, destination, journey_type, pickup_date, pickup_time, return_date,
        passengers, vehicle_preference, estimated_price, distance_km, duration_text,
        additional_requirements, booking_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New Enquiry')
    `).run(
      bookingId,
      customerId,
      data.customerName,
      data.customerEmail.toLowerCase(),
      normalizedCustomerPhone,
      data.pickupLocation,
      data.destination,
      data.journeyType,
      data.pickupDate,
      data.pickupTime,
      data.returnDate || null,
      data.passengers,
      data.vehiclePreference,
      data.estimatedPrice ?? null,
      data.distanceKm ?? null,
      data.durationText || null,
      data.additionalRequirements || null
    );

    const localId = Number(result.lastInsertRowid);
    scheduleBookingReminders(localId);
    const createdRow = db
      .prepare(`${BOOKING_SELECT_SQL} WHERE b.id = ?`)
      .get(localId) as Record<string, any>;

    const dispatchReport = await notifyBookingCreated({
      bookingId,
      createdAt: createdRow.created_at,
      customerName: data.customerName,
      customerEmail: data.customerEmail,
      customerPhone: normalizedCustomerPhone,
      pickupLocation: data.pickupLocation,
      destination: data.destination,
      pickupDate: data.pickupDate,
      pickupTime: data.pickupTime,
      vehiclePreference: data.vehiclePreference,
      distanceKm: data.distanceKm ?? null,
      estimatedPrice: data.estimatedPrice ?? null,
    });

    void pushEntityToStrapi({
      collection: 'bookings',
      localTable: 'bookings',
      localId,
      payload: {
        bookingId,
        customerName: data.customerName,
        customerEmail: data.customerEmail,
        customerPhone: normalizedCustomerPhone,
        pickupLocation: data.pickupLocation,
        destination: data.destination,
        journeyType: data.journeyType,
        pickupDate: data.pickupDate,
        pickupTime: data.pickupTime,
        returnDate: data.returnDate || null,
        passengers: data.passengers,
        vehiclePreference: data.vehiclePreference,
        estimatedPrice: data.estimatedPrice ?? null,
        additionalRequirements: data.additionalRequirements || null,
        bookingStatus: 'New Enquiry',
      },
    });

    res.status(201).json({
      booking: mapBooking(createdRow),
      dispatchReport,
      integrations: getIntegrationStatus(),
    });
  } catch (err) {
    console.error('Booking creation error:', err);
    res.status(500).json({ error: 'Unable to save booking enquiry. Please try again.' });
  }
});

// Guest booking status lookup (requires Booking ID + matching phone/email to safeguard PII)
apiRouter.post('/bookings/track', (req, res) => {
  const schema = z.object({
    bookingId: z.string().trim().min(4).max(40),
    contact: z.string().trim().min(4).max(160),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please enter both Booking ID and your registered mobile number or email.' });
  }

  const bookingId = parsed.data.bookingId.toUpperCase();
  const contactRaw = parsed.data.contact.toLowerCase();
  const normalizedContactPhone = normalizeIndianMobileNumber(parsed.data.contact);

  const row = db.prepare(`${BOOKING_SELECT_SQL} WHERE UPPER(b.booking_id) = ?`).get(bookingId) as Record<string, any> | undefined;
  if (!row) {
    return res.status(404).json({ error: 'No booking enquiry found with that reference ID.' });
  }

  const emailMatches = row.customer_email.toLowerCase() === contactRaw;
  const phoneMatches =
    normalizedContactPhone !== null &&
    normalizeIndianMobileNumber(String(row.customer_phone)) === normalizedContactPhone;

  if (!emailMatches && !phoneMatches) {
    return res.status(403).json({ error: 'Contact details do not match this booking reference.' });
  }

  const mapped = mapBooking(row);
  // Hide internal admin notes from public tracking response
  mapped.adminNotes = null;
  res.json({ booking: mapped });
});

// Public Contact Form
apiRouter.post('/contact', async (req, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(160),
    phone: z.string().trim().max(25).refine(
      (value) => normalizeIndianMobileNumber(value) !== null,
      'Enter a valid 10-digit Indian mobile number.'
    ),
    subject: z.string().trim().min(2).max(160),
    message: z.string().trim().min(5).max(2000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please complete all contact fields.' });
  }

  const phone = normalizeIndianMobileNumber(parsed.data.phone);
  if (!phone) {
    return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
  }

  try {
    const info = db.prepare(`
      INSERT INTO contact_enquiries (full_name, email, phone, subject, message)
      VALUES (?, ?, ?, ?, ?)
    `).run(parsed.data.fullName, parsed.data.email, phone, parsed.data.subject, parsed.data.message);

    const adminEmail = process.env.ADMIN_EMAIL?.trim();
    if (adminEmail) {
      await dispatchEmail(
        adminEmail,
        `New Contact Enquiry: ${parsed.data.subject}`,
        [
          `Name: ${parsed.data.fullName}`,
          `Email: ${parsed.data.email}`,
          `Phone: ${phone}`,
          `Subject: ${parsed.data.subject}`,
          `Message: ${parsed.data.message}`,
        ].join('\n'),
        buildContactEnquiryEmail({
          fullName: parsed.data.fullName,
          email: parsed.data.email,
          phone,
          subject: parsed.data.subject,
          message: parsed.data.message,
        })
      );
    }

    res.status(201).json({
      id: info.lastInsertRowid,
      message: 'Your message has been delivered to our concierge desk.',
    });
  } catch (err) {
    console.error('Contact submit error:', err);
    res.status(500).json({ error: 'Could not submit contact enquiry.' });
  }
});

// ==========================================
// CUSTOMER AUTHENTICATION & DASHBOARD ROUTES
// ==========================================

apiRouter.post('/auth/register', (req, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2, 'Full name is required').max(120),
    username: z.string().trim().min(3, 'Username must be at least 3 characters').max(40).regex(/^[a-zA-Z0-9_.-]+$/, 'Username may contain letters, numbers, dots, underscores, or hyphens'),
    email: z.string().trim().email('Valid email address is required').max(160),
    phone: z.string().trim().max(25).refine(
      (value) => normalizeIndianMobileNumber(value) !== null,
      'Enter a valid 10-digit Indian mobile number.'
    ),
    password: z.string().min(8, 'Password must be at least 8 characters').max(120),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration details.' });
  }

  const email = parsed.data.email.toLowerCase();
  const username = parsed.data.username.toLowerCase();
  const phone = normalizeIndianMobileNumber(parsed.data.phone);
  if (!phone) {
    return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
  }

  const conflict = db
    .prepare('SELECT id, email, username FROM users WHERE LOWER(email) = ? OR LOWER(username) = ?')
    .get(email, username) as Record<string, any> | undefined;

  if (conflict) {
    if (conflict.email.toLowerCase() === email) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    return res.status(409).json({ error: 'This username is already taken.' });
  }

  try {
    const hash = hashPassword(parsed.data.password);
    const info = db.prepare(`
      INSERT INTO users (full_name, username, email, phone, password_hash, role, auth_provider, is_active)
      VALUES (?, ?, ?, ?, ?, 'customer', 'local', 1)
    `).run(parsed.data.fullName, username, email, phone, hash);

    const userId = Number(info.lastInsertRowid);
    db.prepare('INSERT INTO customer_profiles (user_id) VALUES (?)').run(userId);

    // Link any previous guest bookings matching this verified email
    db.prepare('UPDATE bookings SET customer_id = ? WHERE customer_id IS NULL AND LOWER(customer_email) = ?').run(userId, email);

    const token = createSession(userId, 'customer');
    const userRow = db.prepare('SELECT id, full_name, username, email, phone, role, auth_provider, is_active, created_at FROM users WHERE id = ?').get(userId) as Record<string, any>;

    res.status(201).json({
      token,
      user: {
        id: userRow.id,
        fullName: userRow.full_name,
        username: userRow.username,
        email: userRow.email,
        phone: userRow.phone,
        role: userRow.role,
        authProvider: userRow.auth_provider,
        isActive: Boolean(userRow.is_active),
        createdAt: userRow.created_at,
        address: '',
        city: '',
      },
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

apiRouter.post('/auth/login', (req, res) => {
  const schema = z.object({
    identifier: z.string().trim().min(2, 'Email or username is required').max(160),
    password: z.string().min(1, 'Password is required').max(120),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
  }

  const idLower = parsed.data.identifier.toLowerCase();
  const row = db.prepare(`
    SELECT u.*, cp.address, cp.city
    FROM users u
    LEFT JOIN customer_profiles cp ON cp.user_id = u.id
    WHERE u.role = 'customer' AND (LOWER(u.email) = ? OR LOWER(u.username) = ?)
  `).get(idLower, idLower) as Record<string, any> | undefined;

  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    return res.status(401).json({ error: 'Invalid email/username or password.' });
  }
  if (!row.is_active) {
    return res.status(403).json({ error: 'This customer account is currently suspended. Contact concierge support.' });
  }

  const token = createSession(row.id, 'customer');
  res.json({
    token,
    user: {
      id: row.id,
      fullName: row.full_name,
      username: row.username,
      email: row.email,
      phone: row.phone,
      role: row.role,
      authProvider: row.auth_provider,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
      address: row.address || '',
      city: row.city || '',
    },
  });
});

apiRouter.get('/invoices/:id/pdf', optionalAuth, async (req: AuthRequest, res) => {
  const identifier = String(req.params.id || '').trim();
  if (!identifier) {
    return res.status(400).json({ error: 'Invalid invoice identifier.' });
  }
  if (!req.user) {
    return res.status(401).json({ error: 'Sign in to download this invoice.' });
  }

  const numericId = /^\d+$/.test(identifier) ? Number(identifier) : null;
  const row = db.prepare(`
    ${BOOKING_SELECT_SQL}
    WHERE ${numericId !== null ? 'b.id = ?' : 'UPPER(b.booking_id) = ?'}
  `).get(numericId !== null ? numericId : identifier.toUpperCase()) as Record<string, any> | undefined;

  if (!row) {
    return res.status(404).json({ error: 'Invoice not found.' });
  }
  if (row.booking_status !== 'Completed') {
    return res.status(409).json({ error: 'The invoice is available only after the booking is completed.' });
  }
  if (row.estimated_price === null || row.estimated_price === undefined || Number(row.estimated_price) <= 0) {
    return res.status(409).json({ error: 'A final fare is required before this invoice can be downloaded.' });
  }
  if (
    req.user.role !== 'admin' &&
    row.customer_id !== req.user.id &&
    String(row.customer_email).toLowerCase() !== req.user.email.toLowerCase()
  ) {
    return res.status(403).json({ error: 'You do not have permission to download this invoice.' });
  }

  const settings = db.prepare('SELECT * FROM website_settings WHERE id = 1').get() as Record<string, any> | undefined;
  const pdf = await buildCompletionInvoicePdf({
    bookingId: row.booking_id,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    pickupLocation: row.pickup_location || 'Not recorded',
    destination: row.destination || 'Not recorded',
    pickupDate: row.pickup_date || 'Not recorded',
    pickupTime: row.pickup_time || 'Not recorded',
    vehicleName: row.assigned_vehicle_name || row.vehicle_preference || 'Not recorded',
    chauffeurName: `${row.assigned_driver_name || ''}${row.assigned_driver_phone ? ` (${row.assigned_driver_phone})` : ''}`.trim(),
    fare: Number(row.estimated_price),
    issuedOn: new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date()),
    contactPhone: settings?.contact_phone || '+91 90963 373434',
    contactEmail: settings?.contact_email || process.env.ADMIN_EMAIL || '',
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Nandini-Travel-Invoice-${row.booking_id}.pdf"`);
  res.setHeader('Cache-Control', 'private, max-age=300');
  return res.send(pdf);
});

apiRouter.post('/auth/forgot-password', (req, res) => {
  const schema = z.object({ email: z.string().trim().email('Valid email address is required') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }

  const email = parsed.data.email.toLowerCase();
  const user = db.prepare(`SELECT id, email FROM users WHERE role = 'customer' AND LOWER(email) = ?`).get(email) as { id: number; email: string } | undefined;

  if (!user) {
    // Avoid enumerating whether an email exists
    return res.json({
      message: 'If an account matches that email, a password reset code has been generated.',
      smtpConfigured: getIntegrationStatus().smtpConfigured,
    });
  }

  const resetCode = crypto.randomBytes(4).toString('hex').toUpperCase();
  const tokenHash = hashToken(resetCode);
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

  db.prepare(`
    INSERT INTO password_resets (user_id, token_hash, expires_at)
    VALUES (?, ?, ?)
  `).run(user.id, tokenHash, expiresAt);

  const smtpConfigured = getIntegrationStatus().smtpConfigured;
  if (!smtpConfigured) {
    return res.json({
      message: 'SMTP email delivery is not configured in environment secrets yet. Configure SMTP_HOST, SMTP_USER, and SMTP_PASSWORD to deliver reset emails automatically.',
      smtpConfigured: false,
    });
  }

  res.json({
    message: 'Password reset instructions have been sent to your registered email address.',
    smtpConfigured: true,
  });
});

apiRouter.post('/auth/reset-password', (req, res) => {
  const schema = z.object({
    email: z.string().trim().email(),
    resetCode: z.string().trim().min(4).max(32),
    newPassword: z.string().min(8, 'New password must be at least 8 characters').max(120),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request.' });
  }

  const user = db.prepare(`SELECT id FROM users WHERE role = 'customer' AND LOWER(email) = ?`).get(parsed.data.email.toLowerCase()) as { id: number } | undefined;
  if (!user) {
    return res.status(400).json({ error: 'Invalid or expired reset code.' });
  }

  const tokenHash = hashToken(parsed.data.resetCode.trim().toUpperCase());
  const resetRow = db.prepare(`
    SELECT id, expires_at, used FROM password_resets
    WHERE user_id = ? AND token_hash = ? AND used = 0
    ORDER BY id DESC LIMIT 1
  `).get(user.id, tokenHash) as { id: number; expires_at: string; used: number } | undefined;

  if (!resetRow || new Date(resetRow.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'Invalid or expired reset code.' });
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(parsed.data.newPassword), user.id);
  db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(resetRow.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);

  res.json({ message: 'Password updated successfully. You may now sign in.' });
});

apiRouter.get('/auth/google/url', (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return res.status(503).json({
      configured: false,
      error: 'Google Login requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in environment secrets.',
    });
  }

  const appUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  const redirectUri = `${appUrl}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account',
  });
  res.json({
    configured: true,
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
  });
});

apiRouter.post('/auth/logout', optionalAuth, (req: AuthRequest, res) => {
  if (req.authToken) revokeSession(req.authToken);
  res.json({ success: true });
});

apiRouter.get('/auth/me', requireCustomerAuth, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});

// ==========================================
// OTP EMAIL LOGIN
// ==========================================

// Step 1 — Send OTP to email
apiRouter.post('/auth/otp/send', async (req, res) => {
  const schema = z.object({ email: z.string().trim().email('Valid email required') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter a valid email address.' });

  const email = parsed.data.email.toLowerCase();
  const user = db.prepare(`SELECT id, full_name, email FROM users WHERE role = 'customer' AND LOWER(email) = ?`).get(email) as { id: number; full_name: string; email: string } | undefined;

  // Always return success to avoid email enumeration
  if (!user) {
    return res.json({ message: 'If an account with that email exists, a login code has been sent.' });
  }

  const otp = String(Math.floor(100000 + Math.random() * 900000)); // 6-digit OTP
  const tokenHash = hashToken(otp);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 min expiry

  // Reuse password_resets table for OTP storage
  db.prepare(`DELETE FROM password_resets WHERE user_id = ?`).run(user.id);
  db.prepare(`INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)`).run(user.id, tokenHash, expiresAt);

  const { dispatchEmail } = await import('./notifications.ts');
  await dispatchEmail(
    user.email,
    `Your Nandini Travel Login Code: ${otp}`,
    `Hello ${user.full_name},\n\nYour one-time login code is: ${otp}\n\nThis code expires in 10 minutes.\n\nIf you did not request this, please ignore this email.\n\nNandini Travel Team`,
    `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;">
      <h2 style="color:#073B4C;margin-bottom:4px;">Your Login Code</h2>
      <p style="color:#6B7280;font-size:14px;margin-bottom:24px;">Use this code to sign in to your Nandini Travel account</p>
      <div style="background:#F4F4F5;border-radius:12px;padding:24px;text-align:center;margin-bottom:24px;">
        <span style="font-size:36px;font-weight:800;letter-spacing:8px;color:#073B4C;">${otp}</span>
      </div>
      <p style="color:#6B7280;font-size:13px;">This code expires in <strong>10 minutes</strong>. If you did not request this, please ignore this email.</p>
      <hr style="border:none;border-top:1px solid #E5E7EB;margin:20px 0;" />
      <p style="color:#9CA3AF;font-size:12px;">Nandini Travel &mdash; Premium Chauffeur Service</p>
    </div>`
  );

  res.json({ message: 'A 6-digit login code has been sent to your email address. Please check your inbox.' });
});

// Step 2 — Verify OTP and login
apiRouter.post('/auth/otp/verify', (req, res) => {
  const schema = z.object({
    email: z.string().trim().email(),
    otp: z.string().trim().length(6, 'Enter the 6-digit code'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input.' });

  const email = parsed.data.email.toLowerCase();
  const user = db.prepare(`
    SELECT u.*, cp.address, cp.city FROM users u
    LEFT JOIN customer_profiles cp ON cp.user_id = u.id
    WHERE u.role = 'customer' AND LOWER(u.email) = ?
  `).get(email) as Record<string, any> | undefined;

  if (!user) return res.status(401).json({ error: 'Invalid or expired code. Please request a new one.' });

  const tokenHash = hashToken(parsed.data.otp);
  const reset = db.prepare(`
    SELECT id, expires_at FROM password_resets
    WHERE user_id = ? AND token_hash = ? AND used = 0
  `).get(user.id, tokenHash) as { id: number; expires_at: string } | undefined;

  if (!reset || new Date(reset.expires_at) < new Date()) {
    return res.status(401).json({ error: 'Invalid or expired code. Please request a new one.' });
  }

  db.prepare(`UPDATE password_resets SET used = 1 WHERE id = ?`).run(reset.id);

  if (!user.is_active) {
    return res.status(403).json({ error: 'This account is suspended. Contact support.' });
  }

  const token = createSession(user.id, 'customer');
  res.json({
    token,
    user: {
      id: user.id, fullName: user.full_name, username: user.username,
      email: user.email, phone: user.phone, role: user.role,
      authProvider: user.auth_provider, isActive: Boolean(user.is_active),
      createdAt: user.created_at, address: user.address || '', city: user.city || '',
    },
  });
});

apiRouter.patch('/auth/profile', requireCustomerAuth, (req: AuthRequest, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(160),
    phone: z.string().trim().max(25).refine(
      (value) => normalizeIndianMobileNumber(value) !== null,
      'Enter a valid 10-digit Indian mobile number.'
    ),
    address: z.string().trim().max(300).optional(),
    city: z.string().trim().max(100).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile fields.' });
  }

  const phone = normalizeIndianMobileNumber(parsed.data.phone);
  if (!phone) {
    return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
  }

  const userId = req.user!.id;
  const email = parsed.data.email.toLowerCase();
  const conflict = db.prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?').get(email, userId);
  if (conflict) {
    return res.status(409).json({ error: 'Another account already uses this email address.' });
  }

  db.prepare('UPDATE users SET full_name = ?, email = ?, phone = ? WHERE id = ?').run(
    parsed.data.fullName,
    email,
    phone,
    userId
  );

  db.prepare(`
    INSERT INTO customer_profiles (user_id, address, city, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET
      address = excluded.address,
      city = excluded.city,
      updated_at = datetime('now')
  `).run(userId, parsed.data.address || '', parsed.data.city || '');

  const updated = db.prepare(`
    SELECT u.id, u.full_name, u.username, u.email, u.phone, u.role, u.auth_provider, u.is_active, u.created_at,
           cp.address, cp.city
    FROM users u
    LEFT JOIN customer_profiles cp ON cp.user_id = u.id
    WHERE u.id = ?
  `).get(userId) as Record<string, any>;

  res.json({
    user: {
      id: updated.id,
      fullName: updated.full_name,
      username: updated.username,
      email: updated.email,
      phone: updated.phone,
      role: updated.role,
      authProvider: updated.auth_provider,
      isActive: Boolean(updated.is_active),
      createdAt: updated.created_at,
      address: updated.address || '',
      city: updated.city || '',
    },
  });
});

apiRouter.get('/customer/bookings', requireCustomerAuth, (req: AuthRequest, res) => {
  const rows = db
    .prepare(`
      ${BOOKING_SELECT_SQL}
      WHERE b.customer_id = ? OR LOWER(b.customer_email) = ?
      ORDER BY b.created_at DESC, b.id DESC
    `)
    .all(req.user!.id, req.user!.email.toLowerCase()) as Record<string, any>[];

  const bookings = rows.map((row) => {
    const mapped = mapBooking(row);
    mapped.adminNotes = null; // Internal admin notes stay private
    return mapped;
  });

  res.json({ bookings });
});

apiRouter.patch('/customer/bookings/:id/cancel', requireCustomerAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid booking identifier.' });
  }

  const existing = db
    .prepare(`${BOOKING_SELECT_SQL} WHERE b.id = ?`)
    .get(id) as Record<string, any> | undefined;

  if (!existing) {
    return res.status(404).json({ error: 'Booking not found.' });
  }

  const ownsBooking =
    existing.customer_id === req.user!.id ||
    String(existing.customer_email).toLowerCase() === req.user!.email.toLowerCase();

  if (!ownsBooking) {
    return res.status(403).json({ error: 'You do not have permission to modify this booking.' });
  }

  const cancellableStatuses = new Set(['New Enquiry', 'Pending', 'Accepted']);
  if (!cancellableStatuses.has(existing.booking_status)) {
    return res.status(400).json({
      error: `Bookings with status "${existing.booking_status}" cannot be cancelled online. Please contact our concierge desk.`,
    });
  }

  db.prepare(`UPDATE bookings SET booking_status = 'Cancelled', updated_at = datetime('now') WHERE id = ?`).run(id);
  cancelRemindersForBooking(id);
  const updated = db.prepare(`${BOOKING_SELECT_SQL} WHERE b.id = ?`).get(id) as Record<string, any>;

  await notifyBookingStatusUpdated({
    bookingId: updated.booking_id,
    customerName: updated.customer_name,
    customerEmail: updated.customer_email,
    customerPhone: updated.customer_phone,
    bookingStatus: 'Cancelled',
  });

  void pushEntityToStrapi({
    collection: 'bookings',
    localTable: 'bookings',
    localId: id,
    existingDocumentId: updated.strapi_document_id,
    payload: {
      bookingId: updated.booking_id,
      bookingStatus: 'Cancelled',
    },
  });

  const mapped = mapBooking(updated);
  mapped.adminNotes = null;
  res.json({ booking: mapped });
});

// ==========================================
// SEPARATE ADMIN AUTHENTICATION ROUTES
// ==========================================

apiRouter.get('/admin/auth/status', (_req, res) => {
  const envConfigured = hasEnvAdminConfigured();
  const claimed = hasClaimedAdmin();
  res.json({
    envConfigured,
    requiresClaim: !envConfigured && !claimed,
  });
});

apiRouter.post('/admin/auth/claim', (req, res) => {
  if (hasEnvAdminConfigured() || hasClaimedAdmin()) {
    return res.status(403).json({ error: 'Administrator account is already configured. Please sign in.' });
  }

  const schema = z.object({
    fullName: z.string().trim().min(2).max(120),
    username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/),
    email: z.string().trim().email().max(160),
    password: z.string().min(8, 'Admin password must be at least 8 characters').max(120),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid admin setup details.' });
  }

  const email = parsed.data.email.toLowerCase();
  const username = parsed.data.username.toLowerCase();

  try {
    // Atomic transaction guarantees only one initial admin can claim
    const claimTx = db.transaction(() => {
      const countRow = db.prepare(`SELECT COUNT(*) as count FROM users WHERE role = 'admin'`).get() as { count: number };
      if (countRow.count > 0) {
        throw new Error('ALREADY_CLAIMED');
      }
      const info = db.prepare(`
        INSERT INTO users (full_name, username, email, phone, password_hash, role, auth_provider, is_active)
        VALUES (?, ?, ?, '', ?, 'admin', 'local', 1)
      `).run(parsed.data.fullName, username, email, hashPassword(parsed.data.password));
      return Number(info.lastInsertRowid);
    });

    const adminId = claimTx();
    const token = createSession(adminId, 'admin');
    const row = db.prepare('SELECT id, full_name, username, email, phone, role, auth_provider, is_active, created_at FROM users WHERE id = ?').get(adminId) as Record<string, any>;

    res.status(201).json({
      token,
      admin: {
        id: row.id,
        fullName: row.full_name,
        username: row.username,
        email: row.email,
        phone: row.phone,
        role: row.role,
        authProvider: row.auth_provider,
        isActive: true,
        createdAt: row.created_at,
      },
    });
  } catch (err: any) {
    if (err?.message === 'ALREADY_CLAIMED') {
      return res.status(403).json({ error: 'Administrator account has already been claimed.' });
    }
    return res.status(409).json({ error: 'Email or username is already in use.' });
  }
});

apiRouter.post('/admin/auth/login', (req, res) => {
  const schema = z.object({
    identifier: z.string().trim().min(2, 'Admin email or username is required').max(160),
    password: z.string().min(1, 'Password is required').max(120),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
  }

  // Env passcode overrides claimed fallback whenever configured
  if (hasEnvAdminConfigured()) {
    const envAdmin = verifyEnvAdminCredentials(parsed.data.identifier, parsed.data.password);
    if (!envAdmin) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }
    const token = createSession(envAdmin.id, 'admin');
    return res.json({ token, admin: envAdmin });
  }

  const idLower = parsed.data.identifier.toLowerCase();
  const row = db
    .prepare(`SELECT * FROM users WHERE role = 'admin' AND (LOWER(email) = ? OR LOWER(username) = ?)`)
    .get(idLower, idLower) as Record<string, any> | undefined;

  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    return res.status(401).json({ error: 'Invalid administrator credentials.' });
  }

  const token = createSession(row.id, 'admin');
  res.json({
    token,
    admin: {
      id: row.id,
      fullName: row.full_name,
      username: row.username,
      email: row.email,
      phone: row.phone,
      role: row.role,
      authProvider: row.auth_provider,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
    },
  });
});

apiRouter.post('/admin/auth/logout', optionalAuth, (req: AuthRequest, res) => {
  if (req.authToken) revokeSession(req.authToken);
  res.json({ success: true });
});

apiRouter.get('/admin/auth/me', requireAdminAuth, (req: AuthRequest, res) => {
  res.json({ admin: req.user });
});

apiRouter.get('/admin/audit-logs', requireAdminAuth, (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
  const rows = db.prepare(`
    SELECT id, admin_user_id as adminUserId, admin_name as adminName, action,
           entity_type as entityType, entity_id as entityId, detail, created_at as createdAt
    FROM admin_audit_logs
    ORDER BY id DESC
    LIMIT ?
  `).all(limit);
  res.json({ logs: rows });
});

// ==========================================
// PROTECTED ADMIN MANAGEMENT ROUTES
// ==========================================

apiRouter.get('/admin/stats', requireAdminAuth, (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const bookingCounts = db.prepare(`
    SELECT
      COUNT(*) AS totalEnquiries,
      SUM(CASE WHEN substr(created_at, 1, 10) = ? THEN 1 ELSE 0 END) AS todaysEnquiries,
      SUM(CASE WHEN booking_status IN ('New Enquiry', 'Pending') THEN 1 ELSE 0 END) AS pendingEnquiries,
      SUM(CASE WHEN booking_status IN ('Accepted', 'Confirmed', 'In Progress') THEN 1 ELSE 0 END) AS acceptedBookings,
      SUM(CASE WHEN booking_status = 'Rejected' THEN 1 ELSE 0 END) AS rejectedBookings,
      SUM(CASE WHEN booking_status = 'Completed' THEN 1 ELSE 0 END) AS completedTrips,
      COALESCE(SUM(CASE WHEN booking_status = 'Completed' THEN estimated_price ELSE 0 END), 0) AS completedRevenue
    FROM bookings
  `).get(today) as Record<string, number | null>;

  const custCount = db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'customer'`).get() as { count: number };
  const fleetCount = db.prepare(`SELECT COUNT(*) AS count FROM vehicles WHERE is_available = 1`).get() as { count: number };

  res.json({
    stats: {
      totalEnquiries: bookingCounts.totalEnquiries || 0,
      todaysEnquiries: bookingCounts.todaysEnquiries || 0,
      pendingEnquiries: bookingCounts.pendingEnquiries || 0,
      acceptedBookings: bookingCounts.acceptedBookings || 0,
      rejectedBookings: bookingCounts.rejectedBookings || 0,
      completedTrips: bookingCounts.completedTrips || 0,
      totalCustomers: custCount.count || 0,
      completedRevenue: bookingCounts.completedRevenue || 0,
      availableFleet: fleetCount.count || 0,
    },
  });
});

apiRouter.get('/admin/bookings', requireAdminAuth, (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';

  const clauses: string[] = [];
  const params: unknown[] = [];

  if (search) {
    clauses.push(`(b.booking_id LIKE ? OR b.customer_name LIKE ? OR b.customer_phone LIKE ? OR b.customer_email LIKE ?)`);
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern, pattern);
  }
  if (status && status !== 'All') {
    clauses.push(`b.booking_status = ?`);
    params.push(status);
  }
  if (date) {
    clauses.push(`(b.pickup_date = ? OR substr(b.created_at, 1, 10) = ?)`);
    params.push(date, date);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`${BOOKING_SELECT_SQL} ${whereSql} ORDER BY b.created_at DESC, b.id DESC`)
    .all(...params) as Record<string, any>[];

  res.json({ bookings: rows.map(mapBooking) });
});

apiRouter.patch('/admin/bookings/:id', requireAdminAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid booking ID.' });
  }

  const schema = z.object({
    bookingStatus: z.enum([
      'New Enquiry',
      'Pending',
      'Accepted',
      'Rejected',
      'Confirmed',
      'In Progress',
      'Completed',
      'Cancelled',
    ]).optional(),
    assignedVehicleId: z.number().int().positive().nullable().optional(),
    assignedDriverId: z.number().int().positive().nullable().optional(),
    estimatedPrice: z.number().nonnegative().nullable().optional(),
    adminNotes: z.string().max(2000).nullable().optional(),
    rejectionReason: z.string().max(1000).nullable().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid booking update payload.' });
  }

  const existing = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id) as Record<string, any> | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'Booking not found.' });
  }

  const nextStatus = parsed.data.bookingStatus ?? existing.booking_status;
  const nextVehicleId = parsed.data.assignedVehicleId !== undefined ? parsed.data.assignedVehicleId : existing.assigned_vehicle_id;
  const nextDriverId = parsed.data.assignedDriverId !== undefined ? parsed.data.assignedDriverId : existing.assigned_driver_id;
  const nextPrice = parsed.data.estimatedPrice !== undefined ? parsed.data.estimatedPrice : existing.estimated_price;
  const nextNotes = parsed.data.adminNotes !== undefined ? parsed.data.adminNotes : existing.admin_notes;
  const nextRejection = parsed.data.rejectionReason !== undefined ? parsed.data.rejectionReason : existing.rejection_reason;

  if (nextStatus === 'Completed' && (nextPrice === null || nextPrice === undefined || Number(nextPrice) <= 0)) {
    return res.status(400).json({
      error: 'Enter a final fare greater than INR 0 before marking the booking as Completed.',
    });
  }

  if (
    parsed.data.assignedVehicleId !== undefined &&
    parsed.data.assignedVehicleId !== null &&
    parsed.data.assignedVehicleId !== existing.assigned_vehicle_id
  ) {
    const vehicle = db.prepare(`
      SELECT v.name, v.is_available, c.name AS category_name
      FROM vehicles v
      INNER JOIN vehicle_categories c ON c.id = v.category_id
      WHERE v.id = ?
    `).get(parsed.data.assignedVehicleId) as
      | { name: string; is_available: number; category_name: string }
      | undefined;

    if (!vehicle) {
      return res.status(400).json({ error: 'The selected fleet vehicle does not exist.' });
    }

    const requestedVehicle = String(existing.vehicle_preference).trim().toLowerCase();
    const matchesCustomerRequest = [
      vehicle.name,
      `${vehicle.name} (${vehicle.category_name})`,
      vehicle.category_name,
    ].some((option) => option.toLowerCase() === requestedVehicle);

    if (!matchesCustomerRequest) {
      return res.status(400).json({
        error: `Assign a vehicle matching the customer's request: ${existing.vehicle_preference}.`,
      });
    }
    if (!vehicle.is_available) {
      return res.status(409).json({ error: 'The selected fleet vehicle is currently unavailable.' });
    }
  }

  if (nextVehicleId || nextDriverId) {
    const conflicts = db.prepare(`
      SELECT booking_id, customer_name
      FROM bookings
      WHERE id != ?
        AND pickup_date = ?
        AND booking_status NOT IN ('Rejected', 'Cancelled', 'Completed')
        AND (
          (? IS NOT NULL AND assigned_vehicle_id = ?)
          OR (? IS NOT NULL AND assigned_driver_id = ?)
        )
      LIMIT 1
    `).get(
      id,
      existing.pickup_date,
      nextVehicleId,
      nextVehicleId,
      nextDriverId,
      nextDriverId
    ) as { booking_id: string; customer_name: string } | undefined;

    if (conflicts) {
      return res.status(409).json({
        error: `Fleet or chauffeur conflict: already assigned to ${conflicts.booking_id} (${conflicts.customer_name}) on ${existing.pickup_date}.`,
      });
    }
  }

  db.prepare(`
    UPDATE bookings
    SET booking_status = ?,
        assigned_vehicle_id = ?,
        assigned_driver_id = ?,
        estimated_price = ?,
        admin_notes = ?,
        rejection_reason = ?,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(nextStatus, nextVehicleId, nextDriverId, nextPrice, nextNotes, nextRejection, id);

  if (['Rejected', 'Cancelled', 'Completed'].includes(nextStatus)) {
    cancelRemindersForBooking(id);
  }

  const updated = db.prepare(`${BOOKING_SELECT_SQL} WHERE b.id = ?`).get(id) as Record<string, any>;

  void pushEntityToStrapi({
    collection: 'bookings',
    localTable: 'bookings',
    localId: id,
    existingDocumentId: updated.strapi_document_id,
    payload: {
      bookingId: updated.booking_id,
      bookingStatus: updated.booking_status,
      estimatedPrice: updated.estimated_price,
      adminNotes: updated.admin_notes,
      rejectionReason: updated.rejection_reason,
    },
  });

  let invoiceDelivery:
    | {
        email: { status: 'sent' | 'not_configured' | 'failed'; note: string };
        whatsapp: { status: 'sent' | 'not_configured' | 'failed'; note: string };
      }
    | undefined;
  if (nextStatus !== existing.booking_status) {
    const notificationResult = await notifyBookingStatusUpdated({
      bookingId: updated.booking_id,
      customerName: updated.customer_name,
      customerEmail: updated.customer_email,
      customerPhone: updated.customer_phone,
      bookingStatus: nextStatus,
      pickupLocation: updated.pickup_location,
      destination: updated.destination,
      journeyType: updated.journey_type,
      pickupDate: updated.pickup_date,
      pickupTime: updated.pickup_time,
      returnDate: updated.return_date,
      passengers: updated.passengers,
      vehiclePreference: updated.vehicle_preference,
      distanceKm: updated.distance_km,
      durationText: updated.duration_text,
      additionalRequirements: updated.additional_requirements,
      rejectionReason: updated.rejection_reason,
      estimatedPrice: updated.estimated_price,
      assignedDriverName: updated.assigned_driver_name,
      assignedDriverPhone: updated.assigned_driver_phone,
      assignedVehicleName: updated.assigned_vehicle_name,
    });
    invoiceDelivery = notificationResult?.invoiceDelivery;
  }

  logAdminAudit(
    req as AuthRequest,
    'booking.updated',
    'booking',
    id,
    `Status: ${nextStatus}; vehicle ID: ${nextVehicleId ?? 'unassigned'}; driver ID: ${nextDriverId ?? 'unassigned'}; fare: ${nextPrice ?? 'unset'}`
  );

  res.json({ booking: mapBooking(updated), invoiceDelivery });
});

// Admin Customers
apiRouter.get('/admin/customers', requireAdminAuth, (_req, res) => {
  const rows = db.prepare(`
    SELECT
      u.id, u.full_name, u.username, u.email, u.phone, u.role, u.auth_provider, u.is_active, u.created_at,
      cp.address, cp.city,
      (SELECT COUNT(*) FROM bookings b WHERE b.customer_id = u.id OR LOWER(b.customer_email) = LOWER(u.email)) AS booking_count
    FROM users u
    LEFT JOIN customer_profiles cp ON cp.user_id = u.id
    WHERE u.role = 'customer'
    ORDER BY u.created_at DESC
  `).all() as Record<string, any>[];

  res.json({
    customers: rows.map((r) => ({
      id: r.id,
      fullName: r.full_name,
      username: r.username,
      email: r.email,
      phone: r.phone,
      role: r.role,
      authProvider: r.auth_provider,
      isActive: Boolean(r.is_active),
      createdAt: r.created_at,
      address: r.address || '',
      city: r.city || '',
      bookingCount: r.booking_count || 0,
    })),
  });
});

apiRouter.get('/admin/customers/:id/bookings', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const cust = db.prepare(`SELECT email FROM users WHERE id = ? AND role = 'customer'`).get(id) as { email: string } | undefined;
  if (!cust) return res.status(404).json({ error: 'Customer not found.' });

  const rows = db
    .prepare(`${BOOKING_SELECT_SQL} WHERE b.customer_id = ? OR LOWER(b.customer_email) = ? ORDER BY b.created_at DESC`)
    .all(id, cust.email.toLowerCase()) as Record<string, any>[];

  res.json({ bookings: rows.map(mapBooking) });
});

apiRouter.patch('/admin/customers/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({ isActive: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid customer update.' });

  db.prepare(`UPDATE users SET is_active = ? WHERE id = ? AND role = 'customer'`).run(parsed.data.isActive ? 1 : 0, id);
  if (!parsed.data.isActive) {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  }
  res.json({ success: true });
});

apiRouter.get('/admin/locations', requireAdminAuth, (_req, res) => {
  const locations = db.prepare(`
    SELECT id, name, place_type AS placeType,
           state_or_region AS stateOrRegion, country
    FROM managed_locations
    WHERE is_active = 1
    ORDER BY country COLLATE NOCASE, state_or_region COLLATE NOCASE, name COLLATE NOCASE
  `).all();
  res.json({ locations });
});

apiRouter.post('/admin/locations', requireAdminAuth, (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2, 'Place name must be at least 2 characters.').max(120),
    placeType: z.enum(['Country', 'State / UT', 'City', 'Town', 'Village', 'Other']),
    stateOrRegion: z.string().trim().max(120).optional().default(''),
    country: z.string().trim().min(2).max(100).optional().default('India'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter a valid place name and type.' });

  const place = {
    ...parsed.data,
    stateOrRegion: parsed.data.placeType === 'Country' ? '' : parsed.data.stateOrRegion,
    country: parsed.data.placeType === 'Country' ? parsed.data.name : parsed.data.country,
  };
  const existing = db.prepare(`
    SELECT id FROM managed_locations
    WHERE name = ? COLLATE NOCASE
      AND place_type = ?
      AND state_or_region = ? COLLATE NOCASE
      AND country = ? COLLATE NOCASE
      AND is_active = 1
  `).get(place.name, place.placeType, place.stateOrRegion, place.country);
  if (existing) return res.status(409).json({ error: 'This place is already in the directory.' });

  const result = db.prepare(`
    INSERT INTO managed_locations (name, place_type, state_or_region, country)
    VALUES (?, ?, ?, ?)
  `).run(place.name, place.placeType, place.stateOrRegion, place.country);
  const id = Number(result.lastInsertRowid);
  logAdminAudit(req as AuthRequest, 'create', 'managed_location', id, `${place.placeType}: ${place.name}`);
  res.status(201).json({
    location: {
      id,
      ...place,
    },
  });
});

apiRouter.delete('/admin/locations/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid place ID.' });

  const result = db.prepare('DELETE FROM managed_locations WHERE id = ?').run(id);
  if (result.changes === 0) return res.status(404).json({ error: 'Place not found.' });
  logAdminAudit(req as AuthRequest, 'delete', 'managed_location', id, 'Removed saved place from directory.');
  res.json({ success: true });
});

// Admin Vehicle Categories CRUD
apiRouter.post('/admin/vehicle-categories', requireAdminAuth, (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(300).optional(),
    sortOrder: z.coerce.number().int().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Category name is required.' });

  try {
    const slug = slugify(parsed.data.name);
    const info = db.prepare(`
      INSERT INTO vehicle_categories (name, slug, description, sort_order)
      VALUES (?, ?, ?, ?)
    `).run(parsed.data.name, slug, parsed.data.description || '', parsed.data.sortOrder ?? 10);
    const localId = Number(info.lastInsertRowid);
    const row = db.prepare('SELECT id, name, slug, description, sort_order as sortOrder FROM vehicle_categories WHERE id = ?').get(localId) as Record<string, any>;
    void pushEntityToStrapi({
      collection: 'vehicle-categories',
      localTable: 'vehicle_categories',
      localId,
      payload: {
        name: row.name,
        slug: row.slug,
        description: row.description,
        sortOrder: row.sortOrder,
      },
    });
    res.status(201).json({ category: row });
  } catch {
    res.status(409).json({ error: 'A vehicle category with that name already exists.' });
  }
});

apiRouter.delete('/admin/vehicle-categories/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const inUse = db.prepare('SELECT COUNT(*) as count FROM vehicles WHERE category_id = ?').get(id) as { count: number };
  if (inUse.count > 0) {
    return res.status(400).json({ error: 'Reassign or delete vehicles in this category first.' });
  }
  const existing = db.prepare('SELECT strapi_document_id FROM vehicle_categories WHERE id = ?').get(id) as { strapi_document_id?: string | null } | undefined;
  db.prepare('DELETE FROM vehicle_categories WHERE id = ?').run(id);
  void deleteEntityFromStrapi('vehicle-categories', existing?.strapi_document_id);
  res.json({ success: true });
});

// Admin Vehicle Photo Upload (Authenticated, magic-byte verified)
apiRouter.post('/admin/uploads/vehicle-photo', requireAdminAuth, (req, res) => {
  const schema = z.object({
    dataUrl: z.string().min(20).max(8_000_000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please select a valid image file (max 5 MB).' });
  }

  const match = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\r\n]+)$/.exec(parsed.data.dataUrl.trim());
  if (!match) {
    return res.status(400).json({ error: 'Only JPG, PNG, and WebP photos are supported.' });
  }

  const buffer = Buffer.from(match[1], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    return res.status(400).json({ error: 'Photo size must be under 5 MB.' });
  }

  const ext = detectImageExtension(buffer);
  if (!ext) {
    return res.status(400).json({ error: 'Unrecognized image file content. Please upload a real JPG, PNG, or WebP image.' });
  }

  fs.mkdirSync(VEHICLE_UPLOADS_DIR, { recursive: true });
  const filename = `veh-${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(VEHICLE_UPLOADS_DIR, filename);
  if (!targetPath.startsWith(VEHICLE_UPLOADS_DIR + path.sep)) {
    return res.status(400).json({ error: 'Invalid upload destination.' });
  }

  fs.writeFileSync(targetPath, buffer);
  return res.status(201).json({
    url: `/uploads/vehicles/${filename}`,
    sizeBytes: buffer.length,
  });
});

// Admin Vehicles CRUD
const vehicleSchema = z.object({
  name: z.string().trim().min(2).max(120),
  categoryId: z.coerce.number().int().positive(),
  model: z.string().trim().min(2).max(120),
  seatingCapacity: z.coerce.number().int().min(1).max(60),
  luggageCapacity: z.coerce.number().int().min(0).max(60),
  transmission: z.string().trim().min(2).max(40).default('Automatic'),
  fuelType: z.string().trim().min(2).max(40).default('Diesel'),
  ratePerKm: z.coerce.number().nonnegative().default(20),
  baseFare: z.coerce.number().nonnegative().default(2500),
  ratePerKmAc: z.coerce.number().nonnegative().nullable().optional(),
  ratePerKmNonAc: z.coerce.number().nonnegative().nullable().optional(),
  driverBetta: z.coerce.number().nonnegative().nullable().optional(),
  imageUrl: z.string().trim().regex(SAFE_IMAGE_REGEX, 'Image URL must be an uploaded photo, local asset, or https:// URL'),
  features: z.string().trim().max(500).default(''),
  isAvailable: z.boolean().default(true),
  featured: z.boolean().default(true),
});

apiRouter.post('/admin/vehicles', requireAdminAuth, (req, res) => {
  const parsed = vehicleSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid vehicle details.' });
  const d = parsed.data;
  const info = db.prepare(`
    INSERT INTO vehicles (
      name, category_id, model, seating_capacity, luggage_capacity,
      transmission, fuel_type, rate_per_km, base_fare,
      rate_per_km_ac, rate_per_km_non_ac, driver_betta,
      image_url, features, is_available, featured
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    d.name, d.categoryId, d.model, d.seatingCapacity, d.luggageCapacity,
    d.transmission, d.fuelType, d.ratePerKm, d.baseFare,
    d.ratePerKmAc ?? null, d.ratePerKmNonAc ?? null, d.driverBetta ?? null,
    d.imageUrl, d.features,
    d.isAvailable ? 1 : 0, d.featured ? 1 : 0
  );

  const localId = Number(info.lastInsertRowid);
  const row = db.prepare(`
    SELECT v.*, c.name AS category_name FROM vehicles v
    INNER JOIN vehicle_categories c ON c.id = v.category_id
    WHERE v.id = ?
  `).get(localId) as Record<string, any>;
  const mapped = mapVehicle(row);
  void pushEntityToStrapi({
    collection: 'vehicles',
    localTable: 'vehicles',
    localId,
    payload: {
      name: mapped.name,
      model: mapped.model,
      seatingCapacity: mapped.seatingCapacity,
      luggageCapacity: mapped.luggageCapacity,
      ratePerKm: mapped.ratePerKm,
      baseFare: mapped.baseFare,
      imageUrl: mapped.imageUrl,
      features: mapped.features,
      isAvailable: mapped.isAvailable,
    },
  });
  res.status(201).json({ vehicle: mapped });
});

apiRouter.patch('/admin/vehicles/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const parsed = vehicleSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid vehicle update.' });

  const existing = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id) as Record<string, any> | undefined;
  if (!existing) return res.status(404).json({ error: 'Vehicle not found.' });

  const d = parsed.data;
  db.prepare(`
    UPDATE vehicles
    SET name = ?, category_id = ?, model = ?, seating_capacity = ?, luggage_capacity = ?,
        transmission = ?, fuel_type = ?, rate_per_km = ?, base_fare = ?,
        rate_per_km_ac = ?, rate_per_km_non_ac = ?, driver_betta = ?,
        image_url = ?, features = ?, is_available = ?, featured = ?
    WHERE id = ?
  `).run(
    d.name ?? existing.name,
    d.categoryId ?? existing.category_id,
    d.model ?? existing.model,
    d.seatingCapacity ?? existing.seating_capacity,
    d.luggageCapacity ?? existing.luggage_capacity,
    d.transmission ?? existing.transmission,
    d.fuelType ?? existing.fuel_type,
    d.ratePerKm ?? existing.rate_per_km,
    d.baseFare ?? existing.base_fare,
    d.ratePerKmAc !== undefined ? (d.ratePerKmAc ?? null) : (existing.rate_per_km_ac ?? null),
    d.ratePerKmNonAc !== undefined ? (d.ratePerKmNonAc ?? null) : (existing.rate_per_km_non_ac ?? null),
    d.driverBetta !== undefined ? (d.driverBetta ?? null) : (existing.driver_betta ?? null),
    d.imageUrl ?? existing.image_url,
    d.features ?? existing.features,
    d.isAvailable !== undefined ? (d.isAvailable ? 1 : 0) : existing.is_available,
    d.featured !== undefined ? (d.featured ? 1 : 0) : existing.featured,
    id
  );

  const row = db.prepare(`
    SELECT v.*, c.name AS category_name FROM vehicles v
    INNER JOIN vehicle_categories c ON c.id = v.category_id
    WHERE v.id = ?
  `).get(id) as Record<string, any>;
  const mapped = mapVehicle(row);
  void pushEntityToStrapi({
    collection: 'vehicles',
    localTable: 'vehicles',
    localId: id,
    existingDocumentId: row.strapi_document_id,
    payload: {
      name: mapped.name,
      model: mapped.model,
      seatingCapacity: mapped.seatingCapacity,
      luggageCapacity: mapped.luggageCapacity,
      ratePerKm: mapped.ratePerKm,
      baseFare: mapped.baseFare,
      imageUrl: mapped.imageUrl,
      features: mapped.features,
      isAvailable: mapped.isAvailable,
    },
  });
  res.json({ vehicle: mapped });
});

apiRouter.delete('/admin/vehicles/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT strapi_document_id FROM vehicles WHERE id = ?').get(id) as { strapi_document_id?: string | null } | undefined;
  db.prepare('DELETE FROM vehicles WHERE id = ?').run(id);
  void deleteEntityFromStrapi('vehicles', existing?.strapi_document_id);
  res.json({ success: true });
});

// Admin Drivers CRUD
apiRouter.get('/admin/drivers', requireAdminAuth, (_req, res) => {
  const rows = db.prepare(`
    SELECT id, full_name as fullName, phone, license_number as licenseNumber,
           experience_years as experienceYears, languages, status
    FROM drivers ORDER BY id DESC
  `).all();
  res.json({ drivers: rows });
});

apiRouter.post('/admin/drivers', requireAdminAuth, (req, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2).max(120),
    phone: z.string().trim().max(25).refine(
      (value) => normalizeIndianMobileNumber(value) !== null,
      'Enter a valid 10-digit Indian mobile number.'
    ),
    licenseNumber: z.string().trim().min(4).max(40),
    experienceYears: z.coerce.number().int().min(1).max(50),
    languages: z.string().trim().min(2).max(120),
    status: z.enum(['Available', 'On Trip', 'Off Duty']).default('Available'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid driver details.' });
  const phone = normalizeIndianMobileNumber(parsed.data.phone);
  if (!phone) return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });

  try {
    const info = db.prepare(`
      INSERT INTO drivers (full_name, phone, license_number, experience_years, languages, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(parsed.data.fullName, phone, parsed.data.licenseNumber, parsed.data.experienceYears, parsed.data.languages, parsed.data.status);

    const localId = Number(info.lastInsertRowid);
    const row = db.prepare(`
      SELECT id, full_name as fullName, phone, license_number as licenseNumber,
             experience_years as experienceYears, languages, status
      FROM drivers WHERE id = ?
    `).get(localId) as Record<string, any>;
    void pushEntityToStrapi({
      collection: 'drivers',
      localTable: 'drivers',
      localId,
      payload: {
        fullName: row.fullName,
        phone: row.phone,
        licenseNumber: row.licenseNumber,
        experienceYears: row.experienceYears,
        languages: row.languages,
        status: row.status,
      },
    });
    res.status(201).json({ driver: row });
  } catch {
    res.status(409).json({ error: 'A chauffeur with this license number already exists.' });
  }
});

apiRouter.patch('/admin/drivers/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    status: z.enum(['Available', 'On Trip', 'Off Duty']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid driver status.' });
  db.prepare('UPDATE drivers SET status = ? WHERE id = ?').run(parsed.data.status, id);
  const row = db.prepare('SELECT strapi_document_id, status FROM drivers WHERE id = ?').get(id) as { strapi_document_id?: string | null; status: string } | undefined;
  if (row) {
    void pushEntityToStrapi({
      collection: 'drivers',
      localTable: 'drivers',
      localId: id,
      existingDocumentId: row.strapi_document_id,
      payload: { status: row.status },
    });
  }
  res.json({ success: true });
});

apiRouter.delete('/admin/drivers/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT strapi_document_id FROM drivers WHERE id = ?').get(id) as { strapi_document_id?: string | null } | undefined;
  db.prepare('DELETE FROM drivers WHERE id = ?').run(id);
  void deleteEntityFromStrapi('drivers', existing?.strapi_document_id);
  res.json({ success: true });
});

// Admin Testimonials CRUD
apiRouter.get('/admin/testimonials', requireAdminAuth, (_req, res) => {
  const rows = (
    db.prepare(`
      SELECT id, customer_name as customerName, role_or_company as roleOrCompany,
             trip_route as tripRoute, rating, quote, is_published as isPublished, created_at as createdAt
      FROM testimonials ORDER BY id DESC
    `).all() as Record<string, any>[]
  ).map((t) => ({ ...t, isPublished: Boolean(t.isPublished) }));
  res.json({ testimonials: rows });
});

apiRouter.post('/admin/testimonials', requireAdminAuth, (req, res) => {
  const schema = z.object({
    customerName: z.string().trim().min(2).max(120),
    roleOrCompany: z.string().trim().min(2).max(120),
    tripRoute: z.string().trim().min(2).max(160),
    rating: z.coerce.number().int().min(1).max(5).default(5),
    quote: z.string().trim().min(10).max(800),
    isPublished: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid testimonial.' });

  const info = db.prepare(`
    INSERT INTO testimonials (customer_name, role_or_company, trip_route, rating, quote, is_published)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(parsed.data.customerName, parsed.data.roleOrCompany, parsed.data.tripRoute, parsed.data.rating, parsed.data.quote, parsed.data.isPublished ? 1 : 0);

  const localId = Number(info.lastInsertRowid);
  const row = db.prepare(`
    SELECT id, customer_name as customerName, role_or_company as roleOrCompany,
           trip_route as tripRoute, rating, quote, is_published as isPublished, created_at as createdAt
    FROM testimonials WHERE id = ?
  `).get(localId) as Record<string, any>;
  void pushEntityToStrapi({
    collection: 'testimonials',
    localTable: 'testimonials',
    localId,
    payload: {
      customerName: row.customerName,
      roleOrCompany: row.roleOrCompany,
      tripRoute: row.tripRoute,
      rating: row.rating,
      quote: row.quote,
      isPublished: Boolean(row.isPublished),
    },
  });
  res.status(201).json({ testimonial: { ...row, isPublished: Boolean(row.isPublished) } });
});

apiRouter.patch('/admin/testimonials/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({ isPublished: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid status.' });
  db.prepare('UPDATE testimonials SET is_published = ? WHERE id = ?').run(parsed.data.isPublished ? 1 : 0, id);
  const existing = db.prepare('SELECT strapi_document_id FROM testimonials WHERE id = ?').get(id) as { strapi_document_id?: string | null } | undefined;
  void pushEntityToStrapi({
    collection: 'testimonials',
    localTable: 'testimonials',
    localId: id,
    existingDocumentId: existing?.strapi_document_id,
    payload: { isPublished: parsed.data.isPublished },
  });
  res.json({ success: true });
});

apiRouter.delete('/admin/testimonials/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT strapi_document_id FROM testimonials WHERE id = ?').get(id) as { strapi_document_id?: string | null } | undefined;
  db.prepare('DELETE FROM testimonials WHERE id = ?').run(id);
  void deleteEntityFromStrapi('testimonials', existing?.strapi_document_id);
  res.json({ success: true });
});

// Admin Contact Enquiries
apiRouter.get('/admin/contact-enquiries', requireAdminAuth, (_req, res) => {
  const rows = db.prepare(`
    SELECT id, full_name as fullName, email, phone, subject, message, status, created_at as createdAt
    FROM contact_enquiries ORDER BY id DESC
  `).all();
  res.json({ enquiries: rows });
});

apiRouter.patch('/admin/contact-enquiries/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({ status: z.enum(['New', 'Reviewed', 'Resolved']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid status.' });
  db.prepare('UPDATE contact_enquiries SET status = ? WHERE id = ?').run(parsed.data.status, id);
  res.json({ success: true });
});

// Admin Notifications & Integrations
apiRouter.get('/admin/notifications', requireAdminAuth, (_req, res) => {
  const rows = db.prepare(`
    SELECT id, booking_id as bookingId, recipient_type as recipientType,
           recipient_contact as recipientContact, channel, event_type as eventType,
           message, delivery_status as deliveryStatus, provider_note as providerNote,
           created_at as createdAt
    FROM notifications ORDER BY id DESC LIMIT 120
  `).all();
  res.json({ notifications: rows, integrations: getIntegrationStatus() });
});

// Admin Website & Notification Settings
apiRouter.get('/admin/settings', requireAdminAuth, (_req, res) => {
  const row = db.prepare('SELECT * FROM website_settings WHERE id = 1').get() as Record<string, any>;
  res.json({ settings: mapSettings(row) });
});

apiRouter.patch('/admin/settings', requireAdminAuth, (req, res) => {
  const schema = z.object({
    brandName: z.string().trim().min(2).max(80).optional(),
    heroHeading: z.string().trim().min(4).max(160).optional(),
    heroSubheading: z.string().trim().min(4).max(240).optional(),
    aboutHeading: z.string().trim().min(4).max(160).optional(),
    aboutDescription: z.string().trim().min(10).max(1000).optional(),
    contactPhone: z.string().trim().min(6).max(30).optional(),
    whatsappNumber: z.string().trim().min(6).max(25).optional(),
    contactEmail: z.string().trim().email().max(160).optional(),
    businessAddress: z.string().trim().min(5).max(300).optional(),
    operatingHours: z.string().trim().min(3).max(120).optional(),
    emailNotificationsEnabled: z.boolean().optional(),
    smsNotificationsEnabled: z.boolean().optional(),
    whatsappNotificationsEnabled: z.boolean().optional(),
    adminNotificationWhatsApp: z.string().trim().min(8).max(25)
      .regex(/^\+?[0-9\s()-]+$/, 'Enter a valid WhatsApp number with country code.')
      .refine((value) => {
        const digitCount = value.replace(/\D/g, '').length;
        return digitCount >= 8 && digitCount <= 15;
      }, 'WhatsApp number must contain 8 to 15 digits including the country code.')
      .optional(),
    adminNotificationEmail: z.string().trim().email().max(160).optional(),
    adminNotificationPhone: z.string().trim().min(6).max(30).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings payload.' });
  }

  const cur = db.prepare('SELECT * FROM website_settings WHERE id = 1').get() as Record<string, any>;
  const d = parsed.data;

  db.prepare(`
    UPDATE website_settings
    SET brand_name = ?, hero_heading = ?, hero_subheading = ?, about_heading = ?,
        about_description = ?, contact_phone = ?, whatsapp_number = ?, contact_email = ?,
        business_address = ?, operating_hours = ?,
        email_notifications_enabled = ?, sms_notifications_enabled = ?, whatsapp_notifications_enabled = ?,
        admin_notification_whatsapp = ?, admin_notification_email = ?, admin_notification_phone = ?,
        updated_at = datetime('now')
    WHERE id = 1
  `).run(
    d.brandName ?? cur.brand_name,
    d.heroHeading ?? cur.hero_heading,
    d.heroSubheading ?? cur.hero_subheading,
    d.aboutHeading ?? cur.about_heading,
    d.aboutDescription ?? cur.about_description,
    d.contactPhone ?? cur.contact_phone,
    d.whatsappNumber ?? cur.whatsapp_number,
    d.contactEmail ?? cur.contact_email,
    d.businessAddress ?? cur.business_address,
    d.operatingHours ?? cur.operating_hours,
    d.emailNotificationsEnabled !== undefined ? (d.emailNotificationsEnabled ? 1 : 0) : cur.email_notifications_enabled,
    d.smsNotificationsEnabled !== undefined ? (d.smsNotificationsEnabled ? 1 : 0) : cur.sms_notifications_enabled,
    d.whatsappNotificationsEnabled !== undefined ? (d.whatsappNotificationsEnabled ? 1 : 0) : cur.whatsapp_notifications_enabled,
    d.adminNotificationWhatsApp ?? cur.admin_notification_whatsapp ?? cur.whatsapp_number,
    d.adminNotificationEmail ?? cur.admin_notification_email,
    d.adminNotificationPhone ?? cur.admin_notification_phone
  );

  const updated = db.prepare('SELECT * FROM website_settings WHERE id = 1').get() as Record<string, any>;
  const mappedSettings = mapSettings(updated);

  void pushEntityToStrapi({
    collection: 'website-setting',
    localTable: 'website_settings',
    localId: 1,
    isSingleType: true,
    payload: {
      brandName: mappedSettings.brandName,
      heroHeading: mappedSettings.heroHeading,
      heroSubheading: mappedSettings.heroSubheading,
      contactPhone: mappedSettings.contactPhone,
      whatsappNumber: mappedSettings.whatsappNumber,
      contactEmail: mappedSettings.contactEmail,
      businessAddress: mappedSettings.businessAddress,
    },
  });

  res.json({ settings: mappedSettings });
});

// ==========================================
// BIDIRECTIONAL STRAPI SYNC & WEBHOOK ROUTES
// ==========================================

apiRouter.get('/admin/strapi/status', requireAdminAuth, async (_req, res) => {
  const health = await checkStrapiHealth();
  const logs = getRecentStrapiSyncLogs();
  res.json({ health, logs });
});

apiRouter.post('/admin/strapi/sync', requireAdminAuth, async (_req, res) => {
  const result = await runBidirectionalStrapiSync();
  const logs = getRecentStrapiSyncLogs();
  res.json({ result, logs });
});

// Webhook endpoint for Strapi v5 -> Frontend Admin real-time sync
apiRouter.post('/strapi/webhook', (req, res) => {
  const expectedSecret = process.env.STRAPI_WEBHOOK_SECRET?.trim();
  if (expectedSecret) {
    const provided = String(req.headers['x-strapi-webhook-secret'] || '');
    const expectedBuf = Buffer.from(expectedSecret);
    const providedBuf = Buffer.from(provided);
    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      return res.status(401).json({ error: 'Invalid Strapi webhook secret.' });
    }
  }

  const { event, model, entry } = req.body || {};
  if (!model || !entry) {
    return res.status(400).json({ error: 'Missing Strapi webhook model or entry payload.' });
  }

  try {
    const docId: string = String(entry.documentId || entry.id || '');

    if (model === 'booking') {
      if (event === 'entry.create' || event === 'entry.update' || event === 'entry.publish') {
        upsertBookingFromStrapi(entry);
        db.prepare(`INSERT INTO strapi_sync_logs (direction, entity_type, status, detail) VALUES ('webhook_from_strapi', 'bookings', 'synced', ?)`).run(`Applied ${event} for booking ${entry.bookingId || docId}`);
      } else if (event === 'entry.delete') {
        if (entry.bookingId) db.prepare(`UPDATE bookings SET booking_status = 'Cancelled', updated_at = datetime('now') WHERE booking_id = ?`).run(entry.bookingId);
        else if (docId) db.prepare(`UPDATE bookings SET booking_status = 'Cancelled', updated_at = datetime('now') WHERE strapi_document_id = ?`).run(docId);
        db.prepare(`INSERT INTO strapi_sync_logs (direction, entity_type, status, detail) VALUES ('webhook_from_strapi', 'bookings', 'synced', ?)`).run(`Cancelled booking ${entry.bookingId || docId} after Strapi delete`);
      }

    } else if (model === 'vehicle-category') {
      if (event === 'entry.delete') {
        if (docId) {
          const cat = db.prepare('SELECT id FROM vehicle_categories WHERE strapi_document_id = ?').get(docId) as { id: number } | undefined;
          if (cat) {
            const inUse = db.prepare('SELECT COUNT(*) as c FROM vehicles WHERE category_id = ?').get(cat.id) as { c: number };
            if (inUse.c === 0) db.prepare('DELETE FROM vehicle_categories WHERE id = ?').run(cat.id);
          }
        }
        db.prepare(`INSERT INTO strapi_sync_logs (direction, entity_type, status, detail) VALUES ('webhook_from_strapi', 'vehicle-category', 'synced', ?)`).run(`Deleted vehicle-category ${docId}`);
      } else {
        const applied = upsertCmsEntryFromStrapi('vehicle-category', entry);
        db.prepare(`INSERT INTO strapi_sync_logs (direction, entity_type, status, detail) VALUES ('webhook_from_strapi', 'vehicle-category', ?, ?)`).run(applied ? 'synced' : 'skipped', applied ? `Applied ${event}` : 'Missing required fields');
      }

    } else if (model === 'vehicle') {
      if (event === 'entry.delete') {
        if (docId) db.prepare('DELETE FROM vehicles WHERE strapi_document_id = ?').run(docId);
        db.prepare(`INSERT INTO strapi_sync_logs (direction, entity_type, status, detail) VALUES ('webhook_from_strapi', 'vehicle', 'synced', ?)`).run(`Deleted vehicle ${docId}`);
      } else {
        const applied = upsertCmsEntryFromStrapi('vehicle', entry);
        db.prepare(`INSERT INTO strapi_sync_logs (direction, entity_type, status, detail) VALUES ('webhook_from_strapi', 'vehicle', ?, ?)`).run(applied ? 'synced' : 'skipped', applied ? `Applied ${event}` : 'Missing required fields');
      }

    } else if (model === 'driver') {
      if (event === 'entry.delete') {
        if (docId) {
          const drv = db.prepare('SELECT id FROM drivers WHERE strapi_document_id = ?').get(docId) as { id: number } | undefined;
          if (drv) {
            db.prepare('UPDATE bookings SET assigned_driver_id = NULL WHERE assigned_driver_id = ?').run(drv.id);
            db.prepare('DELETE FROM drivers WHERE id = ?').run(drv.id);
          }
        }
        db.prepare(`INSERT INTO strapi_sync_logs (direction, entity_type, status, detail) VALUES ('webhook_from_strapi', 'driver', 'synced', ?)`).run(`Deleted driver ${docId}`);
      } else {
        const applied = upsertCmsEntryFromStrapi('driver', entry);
        db.prepare(`INSERT INTO strapi_sync_logs (direction, entity_type, status, detail) VALUES ('webhook_from_strapi', 'driver', ?, ?)`).run(applied ? 'synced' : 'skipped', applied ? `Applied ${event}` : 'Missing required fields');
      }

    } else if (model === 'testimonial') {
      if (event === 'entry.delete') {
        if (docId) db.prepare('DELETE FROM testimonials WHERE strapi_document_id = ?').run(docId);
        db.prepare(`INSERT INTO strapi_sync_logs (direction, entity_type, status, detail) VALUES ('webhook_from_strapi', 'testimonial', 'synced', ?)`).run(`Deleted testimonial ${docId}`);
      } else {
        const applied = upsertCmsEntryFromStrapi('testimonial', entry);
        db.prepare(`INSERT INTO strapi_sync_logs (direction, entity_type, status, detail) VALUES ('webhook_from_strapi', 'testimonial', ?, ?)`).run(applied ? 'synced' : 'skipped', applied ? `Applied ${event}` : 'Missing required fields');
      }

    } else if (model === 'website-setting') {
      db.prepare(`
        UPDATE website_settings
        SET brand_name       = COALESCE(?, brand_name),
            hero_heading     = COALESCE(?, hero_heading),
            hero_subheading  = COALESCE(?, hero_subheading),
            contact_phone    = COALESCE(?, contact_phone),
            whatsapp_number  = COALESCE(?, whatsapp_number),
            contact_email    = COALESCE(?, contact_email),
            business_address = COALESCE(?, business_address),
            updated_at       = datetime('now')
        WHERE id = 1
      `).run(
        entry.brandName || null, entry.heroHeading || null, entry.heroSubheading || null,
        entry.contactPhone || null, entry.whatsappNumber || null,
        entry.contactEmail || null, entry.businessAddress || null
      );
      db.prepare(`INSERT INTO strapi_sync_logs (direction, entity_type, status, detail) VALUES ('webhook_from_strapi', 'website-setting', 'synced', 'Updated website settings')`).run();
    }

    res.json({ received: true });
  } catch (err) {
    console.error('Strapi webhook processing error:', err);
    res.status(500).json({ error: 'Failed to process Strapi webhook.' });
  }
});

// ==========================================
// WHATSAPP PICKUP REMINDERS (1hr, 30m, 15m, 5m)
// ==========================================

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

apiRouter.get('/admin/reminders', requireAdminAuth, (_req, res) => {
  res.json(listAdminReminders());
});

apiRouter.post('/admin/reminders/:bookingRowId/respond', requireAdminAuth, (req, res) => {
  const bookingRowId = Number(req.params.bookingRowId);
  if (!Number.isInteger(bookingRowId) || bookingRowId <= 0) {
    return res.status(400).json({ error: 'Invalid booking ID.' });
  }
  const schema = z.object({
    choice: z.enum(['remind_later', 'dont_remind']),
    stageMinutes: z.union([z.literal(60), z.literal(30), z.literal(15), z.literal(5)]).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid reminder choice.' });
  }

  const outcome = respondToReminder({
    bookingRowId,
    stageMinutes: parsed.data.stageMinutes,
    choice: parsed.data.choice,
    source: 'admin_panel',
  });
  if (!outcome.ok) {
    return res.status(404).json({ error: outcome.summary });
  }

  res.json({
    ...outcome,
    ...listAdminReminders(),
  });
});

apiRouter.post('/admin/reminders/:bookingRowId/trigger', requireAdminAuth, async (req, res) => {
  const bookingRowId = Number(req.params.bookingRowId);
  if (!Number.isInteger(bookingRowId) || bookingRowId <= 0) {
    return res.status(400).json({ error: 'Invalid booking ID.' });
  }
  const schema = z.object({
    stageMinutes: z.union([z.literal(60), z.literal(30), z.literal(15), z.literal(5)]).default(60),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Stage must be 60, 30, 15, or 5 minutes.' });
  }

  const result = await triggerBookingReminderStage(bookingRowId, parsed.data.stageMinutes, true);
  if (!result.ok) {
    return res.status(404).json({ error: result.note });
  }
  res.json({
    ...result,
    ...listAdminReminders(),
  });
});

apiRouter.post('/admin/reminders/:bookingRowId/resume', requireAdminAuth, (req, res) => {
  const bookingRowId = Number(req.params.bookingRowId);
  if (!Number.isInteger(bookingRowId) || bookingRowId <= 0) {
    return res.status(400).json({ error: 'Invalid booking ID.' });
  }
  resumeRemindersForBooking(bookingRowId);
  res.json({
    ok: true,
    summary: 'Pickup reminders resumed for this booking.',
    ...listAdminReminders(),
  });
});

// Signed one-tap WhatsApp reminder action link ("Remind Me Later" or "Don't Remind Me")
apiRouter.get('/reminders/respond', (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  const verified = verifyReminderActionToken(token);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (!verified) {
    return res.status(400).send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Nandini Travel Reminder</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#09090B;color:#FAF9F6;font-family:system-ui,-apple-system,sans-serif;padding:24px;">
  <div style="max-width:440px;width:100%;background:#121215;border:1px solid #2A2A32;border-radius:12px;padding:28px;text-align:center;">
    <p style="color:#C6A15B;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;margin:0 0 8px;">Nandini Travel Dispatch</p>
    <h1 style="font-size:22px;margin:0 0 12px;">Link Expired or Invalid</h1>
    <p style="color:#A1A1AA;font-size:14px;line-height:1.5;margin:0;">Please open the Admin Panel to manage pickup reminders for this booking.</p>
  </div>
</body></html>`);
  }

  const outcome = respondToReminder({
    bookingRowId: verified.bookingRowId,
    stageMinutes: verified.stageMinutes,
    choice: verified.action,
    source: 'whatsapp_link',
  });

  const heading =
    verified.action === 'dont_remind' ? 'Reminders Stopped' : 'Remind Me Later Confirmed';

  return res.status(200).send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(heading)} — Nandini Travel</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#09090B;color:#FAF9F6;font-family:system-ui,-apple-system,sans-serif;padding:24px;">
  <div style="max-width:460px;width:100%;background:#121215;border:1px solid #C6A15B;border-radius:12px;padding:30px;text-align:center;">
    <p style="color:#C6A15B;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;margin:0 0 8px;">Nandini Travel Dispatch</p>
    <h1 style="font-size:24px;margin:0 0 12px;color:#FFFFFF;">${escapeHtml(heading)}</h1>
    <p style="color:#D4D4D8;font-size:14px;line-height:1.6;margin:0 0 20px;">${escapeHtml(outcome.summary)}</p>
    <a href="/" style="display:inline-block;padding:10px 20px;background:#C6A15B;color:#09090B;font-weight:600;font-size:13px;border-radius:6px;text-decoration:none;">Open Nandini Travel</a>
  </div>
</body></html>`);
});

// Meta WhatsApp Business Cloud API Webhook (Verification + Interactive Button / Text Reply handler)
apiRouter.get('/webhooks/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim();

  if (mode === 'subscribe' && expectedToken && token === expectedToken && typeof challenge === 'string') {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(200).send(challenge);
  }
  return res.status(403).json({ error: 'Webhook verification failed.' });
});

apiRouter.post('/webhooks/whatsapp', (req, res) => {
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
  if (appSecret) {
    const signatureHeader = String(req.headers['x-hub-signature-256'] || '');
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
    if (!rawBody || !signatureHeader.startsWith('sha256=')) {
      return res.status(401).json({ error: 'Missing WhatsApp webhook signature.' });
    }
    const expectedSig = 'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
    const a = Buffer.from(signatureHeader);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: 'Invalid WhatsApp webhook signature.' });
    }
  }

  try {
    const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const messages = Array.isArray(change?.value?.messages) ? change.value.messages : [];
        for (const msg of messages) {
          // 1. Interactive Button Reply ("Remind Me Later" / "Don't Remind Me")
          const buttonId: string | undefined = msg?.interactive?.button_reply?.id;
          if (buttonId) {
            const m = /^(REMIND_LATER|DONT_REMIND):(\d+):(60|30|15|5)$/.exec(buttonId);
            if (m) {
              const choice = m[1] === 'DONT_REMIND' ? 'dont_remind' : 'remind_later';
              respondToReminder({
                bookingRowId: Number(m[2]),
                stageMinutes: Number(m[3]) as 60 | 30 | 15 | 5,
                choice,
                source: 'whatsapp_webhook',
              });
            }
            continue;
          }

          // 2. Plain Text Reply ("no", "don't remind me", "remind me later", "yes")
          const textBody = String(msg?.text?.body || '').trim().toLowerCase();
          if (!textBody) continue;

          const wantsStop =
            textBody === 'no' ||
            textBody.includes("don't remind") ||
            textBody.includes('dont remind') ||
            textBody === 'stop' ||
            textBody.includes('nahi');
          const wantsLater =
            textBody === 'yes' ||
            textBody.includes('remind me later') ||
            textBody.includes('later') ||
            textBody.includes('baad');

          if (wantsStop || wantsLater) {
            // Find most recent sent reminder awaiting response
            const latestSent = db
              .prepare(`
                SELECT r.booking_row_id, r.stage_minutes
                FROM booking_reminders r
                INNER JOIN bookings b ON b.id = r.booking_row_id
                WHERE r.status = 'sent' AND b.reminders_stopped = 0
                ORDER BY r.sent_at DESC
                LIMIT 1
              `)
              .get() as { booking_row_id: number; stage_minutes: 60 | 30 | 15 | 5 } | undefined;

            if (latestSent) {
              respondToReminder({
                bookingRowId: latestSent.booking_row_id,
                stageMinutes: latestSent.stage_minutes,
                choice: wantsStop ? 'dont_remind' : 'remind_later',
                source: 'whatsapp_webhook',
              });
            }
          }
        }
      }
    }
    return res.status(200).json({ received: true });
  } catch (err) {
    console.error('WhatsApp webhook error:', err);
    return res.status(500).json({ error: 'Unable to process WhatsApp webhook.' });
  }
});

