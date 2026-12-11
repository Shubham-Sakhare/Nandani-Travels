import crypto from 'crypto';
import { db } from './db.ts';
import type {
  BookingReminderGroup,
  BookingReminderStage,
  ReminderChoice,
  ReminderStageMinutes,
  ReminderStatus,
} from '../../frontend/src/types/index.ts';

export const REMINDER_STAGES: readonly ReminderStageMinutes[] = [60, 30, 15, 5] as const;
const ACTIVE_BOOKING_STATUSES = new Set(['New Enquiry', 'Pending', 'Accepted', 'Confirmed']);

const SIGNING_SECRET =
  process.env.REMINDER_SIGNING_SECRET ||
  process.env.WHATSAPP_APP_SECRET ||
  crypto.randomBytes(32).toString('hex');

export function formatStageLabel(stageMinutes: number): string {
  if (stageMinutes === 60) return '1 hr before pickup';
  return `${stageMinutes} min before pickup`;
}

export function formatStageShort(stageMinutes: number): string {
  return stageMinutes === 60 ? '1 hr' : `${stageMinutes} min`;
}

/**
 * Parses pickup_date (YYYY-MM-DD) + pickup_time (HH:MM or 12-hour AM/PM) into a Date.
 */
export function parsePickupDateTime(pickupDate: string, pickupTime: string): Date | null {
  if (!pickupDate || !pickupTime) return null;
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(pickupDate.trim());
  if (!dateMatch) return null;

  const t = pickupTime.trim().toUpperCase();
  let hours = 0;
  let minutes = 0;

  const m24 = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(t);
  const m12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/.exec(t);
  if (m12) {
    hours = Number(m12[1]);
    minutes = Number(m12[2]);
    const meridiem = m12[3];
    if (meridiem === 'PM' && hours < 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;
  } else if (m24) {
    hours = Number(m24[1]);
    minutes = Number(m24[2]);
  } else {
    return null;
  }

  const dt = new Date(
    Number(dateMatch[1]),
    Number(dateMatch[2]) - 1,
    Number(dateMatch[3]),
    hours,
    minutes,
    0,
    0
  );
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function signReminderActionToken(
  bookingRowId: number,
  stageMinutes: ReminderStageMinutes,
  action: ReminderChoice
): string {
  const payload = Buffer.from(
    JSON.stringify({
      b: bookingRowId,
      s: stageMinutes,
      a: action,
      exp: Date.now() + 14 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyReminderActionToken(
  token: string
): { bookingRowId: number; stageMinutes: ReminderStageMinutes; action: ReminderChoice } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expected = crypto.createHmac('sha256', SIGNING_SECRET).update(payloadB64).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (
      typeof parsed.b !== 'number' ||
      ![60, 30, 15, 5].includes(parsed.s) ||
      !['remind_later', 'dont_remind'].includes(parsed.a) ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return {
      bookingRowId: parsed.b,
      stageMinutes: parsed.s as ReminderStageMinutes,
      action: parsed.a as ReminderChoice,
    };
  } catch {
    return null;
  }
}

function getAppBaseUrl(): string {
  const raw = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (raw && raw.startsWith('http') && raw !== 'MY_APP_URL') {
    return raw;
  }
  return '';
}

function buildReminderText(
  booking: Record<string, any>,
  stageMinutes: ReminderStageMinutes,
  brandName: string,
  includeLinks: boolean
): string {
  const vehicle = booking.assigned_vehicle_name || booking.vehicle_preference;
  const driverPart = booking.assigned_driver_name
    ? `Chauffeur: ${booking.assigned_driver_name}`
    : 'Chauffeur: Not assigned yet';
  const lines = [
    `⏰ *${brandName} Pickup Reminder (${formatStageLabel(stageMinutes)})*`,
    `Booking ID: *${booking.booking_id}*`,
    `Customer: ${booking.customer_name} (${booking.customer_phone})`,
    `Route: ${booking.pickup_location} → ${booking.destination}`,
    `Pickup: ${booking.pickup_date} at ${booking.pickup_time}`,
    `Vehicle: ${vehicle} | ${driverPart}`,
  ];

  const baseUrl = includeLinks ? getAppBaseUrl() : '';
  if (baseUrl) {
    const laterToken = signReminderActionToken(booking.id, stageMinutes, 'remind_later');
    const stopToken = signReminderActionToken(booking.id, stageMinutes, 'dont_remind');
    lines.push(
      '',
      `👉 *Remind Me Later* (send next reminder):`,
      `${baseUrl}/api/reminders/respond?token=${encodeURIComponent(laterToken)}`,
      `✅ *Don't Remind Me* (stop all reminders for this ride):`,
      `${baseUrl}/api/reminders/respond?token=${encodeURIComponent(stopToken)}`
    );
  } else {
    lines.push(
      '',
      `Reply *Remind Me Later* (keep reminding at next alert) or *Don't Remind Me* / *No* (stop future reminders).`
    );
  }

  return lines.join('\n');
}

function buildDirectWhatsAppUrl(phone: string, text: string): string {
  const clean = phone.replace(/[^\d]/g, '');
  return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}

/**
 * Dispatches a WhatsApp Interactive Button Reminder via Meta Cloud API when configured,
 * otherwise cleanly logs status so the Admin Panel & one-tap WhatsApp link remain active.
 */
async function sendWhatsAppInteractiveReminder(params: {
  toPhone: string;
  booking: Record<string, any>;
  stageMinutes: ReminderStageMinutes;
  brandName: string;
}): Promise<{ status: 'sent' | 'not_configured' | 'failed'; note: string; messageText: string }> {
  const messageText = buildReminderText(params.booking, params.stageMinutes, params.brandName, true);
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;

  if (!phoneNumberId || !accessToken) {
    return {
      status: 'not_configured',
      note: 'WhatsApp Cloud API credentials not set — reminder active in Admin Panel with 1-click WhatsApp dispatch.',
      messageText,
    };
  }

  const sanitizedPhone = params.toPhone.replace(/[^\d]/g, '');
  const interactiveBody = buildReminderText(params.booking, params.stageMinutes, params.brandName, false).slice(0, 1000);

  try {
    const response = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: sanitizedPhone,
          type: 'interactive',
          interactive: {
            type: 'button',
            header: {
              type: 'text',
              text: `Pickup in ${formatStageShort(params.stageMinutes)}`,
            },
            body: {
              text: interactiveBody,
            },
            footer: {
              text: `${params.brandName} Dispatch`,
            },
            action: {
              buttons: [
                {
                  type: 'reply',
                  reply: {
                    id: `REMIND_LATER:${params.booking.id}:${params.stageMinutes}`,
                    title: 'Remind Me Later',
                  },
                },
                {
                  type: 'reply',
                  reply: {
                    id: `DONT_REMIND:${params.booking.id}:${params.stageMinutes}`,
                    title: "Don't Remind Me",
                  },
                },
              ],
            },
          },
        }),
      }
    );

    if (!response.ok) {
      const errBody = await response.text();
      return {
        status: 'failed',
        note: `WhatsApp Interactive API error ${response.status}: ${errBody.slice(0, 140)}`,
        messageText,
      };
    }

    return {
      status: 'sent',
      note: `WhatsApp interactive reminder (${formatStageShort(params.stageMinutes)}) sent with Remind Me Later / Don't Remind Me buttons.`,
      messageText,
    };
  } catch (err: any) {
    return {
      status: 'failed',
      note: err?.message || 'WhatsApp interactive request failed.',
      messageText,
    };
  }
}

/**
 * Schedules the 4 WhatsApp pickup reminder stages (60m, 30m, 15m, 5m) for a booking.
 */
export function scheduleBookingReminders(bookingRowId: number) {
  const booking = db
    .prepare('SELECT id, booking_id, pickup_date, pickup_time, booking_status, reminders_stopped FROM bookings WHERE id = ?')
    .get(bookingRowId) as Record<string, any> | undefined;

  if (!booking) return;
  if (!ACTIVE_BOOKING_STATUSES.has(booking.booking_status) || booking.reminders_stopped) {
    return;
  }

  const pickupDt = parsePickupDateTime(booking.pickup_date, booking.pickup_time);
  if (!pickupDt) return;

  const nowMs = Date.now();
  const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO booking_reminders (
      booking_row_id, booking_id, stage_minutes, scheduled_for, status
    ) VALUES (?, ?, ?, ?, ?)
  `);

  for (const stage of REMINDER_STAGES) {
    const scheduledMs = pickupDt.getTime() - stage * 60 * 1000;
    const scheduledIso = new Date(scheduledMs).toISOString();
    // If pickup itself already passed > 15 minutes ago, mark skipped
    const isPastPickup = pickupDt.getTime() < nowMs - 15 * 60 * 1000;
    // If stage window passed > 10 minutes ago (e.g. booking made 20m before pickup, skip 60m & 30m so 15m & 5m fire cleanly)
    const stageExpired = scheduledMs < nowMs - 10 * 60 * 1000;
    const initialStatus: ReminderStatus = isPastPickup || stageExpired ? 'skipped' : 'scheduled';
    insertStmt.run(booking.id, booking.booking_id, stage, scheduledIso, initialStatus);
  }
}

export function cancelRemindersForBooking(bookingRowId: number) {
  db.prepare(`
    UPDATE booking_reminders
    SET status = 'stopped',
        responded_at = COALESCE(responded_at, datetime('now'))
    WHERE booking_row_id = ? AND status IN ('scheduled', 'sent')
  `).run(bookingRowId);
}

/**
 * Triggers a specific reminder stage (called automatically by scheduler or manually by admin).
 */
export async function triggerBookingReminderStage(
  bookingRowId: number,
  stageMinutes: ReminderStageMinutes,
  manualTrigger = false
): Promise<{ ok: boolean; status: string; note: string; whatsappUrl: string }> {
  const booking = db
    .prepare(`
      SELECT b.*, v.name AS assigned_vehicle_name, d.full_name AS assigned_driver_name
      FROM bookings b
      LEFT JOIN vehicles v ON v.id = b.assigned_vehicle_id
      LEFT JOIN drivers d ON d.id = b.assigned_driver_id
      WHERE b.id = ?
    `)
    .get(bookingRowId) as Record<string, any> | undefined;

  if (!booking) {
    return { ok: false, status: 'not_found', note: 'Booking not found.', whatsappUrl: '' };
  }

  if (booking.reminders_stopped && !manualTrigger) {
    return {
      ok: false,
      status: 'stopped',
      note: 'Reminders already silenced for this booking.',
      whatsappUrl: '',
    };
  }

  scheduleBookingReminders(bookingRowId);

  const settings = db.prepare('SELECT * FROM website_settings WHERE id = 1').get() as Record<string, any> | undefined;
  const brandName = settings?.brand_name || 'Nandini Travel';
  const adminWhatsApp = settings?.whatsapp_number || settings?.admin_notification_phone || '919096337434';

  const delivery = await sendWhatsAppInteractiveReminder({
    toPhone: adminWhatsApp,
    booking,
    stageMinutes,
    brandName,
  });

  // If manual trigger on a stopped booking, re-open only if explicitly forced; otherwise keep standard flow
  const nowIso = new Date().toISOString();
  const existingRow = db
    .prepare('SELECT id FROM booking_reminders WHERE booking_row_id = ? AND stage_minutes = ?')
    .get(bookingRowId, stageMinutes) as { id: number } | undefined;

  if (existingRow) {
    db.prepare(`
      UPDATE booking_reminders
      SET status = 'sent',
          sent_at = ?,
          whatsapp_delivery = ?,
          provider_note = ?
      WHERE id = ?
    `).run(nowIso, delivery.status, delivery.note, existingRow.id);
  } else {
    db.prepare(`
      INSERT INTO booking_reminders (
        booking_row_id, booking_id, stage_minutes, scheduled_for, status, sent_at, whatsapp_delivery, provider_note
      ) VALUES (?, ?, ?, ?, 'sent', ?, ?, ?)
    `).run(
      booking.id,
      booking.booking_id,
      stageMinutes,
      nowIso,
      nowIso,
      delivery.status,
      delivery.note
    );
  }

  db.prepare(`
    INSERT INTO notifications (
      booking_id, recipient_type, recipient_contact, channel, event_type, message, delivery_status, provider_note
    ) VALUES (?, 'admin', ?, 'whatsapp', ?, ?, ?, ?)
  `).run(
    booking.booking_id,
    adminWhatsApp,
    `ADMIN_PICKUP_REMINDER_${stageMinutes}M`,
    delivery.messageText,
    delivery.status === 'not_configured' ? 'logged' : delivery.status,
    delivery.note
  );

  return {
    ok: true,
    status: delivery.status,
    note: delivery.note,
    whatsappUrl: buildDirectWhatsAppUrl(adminWhatsApp, delivery.messageText),
  };
}

/**
 * Handles Admin choice: 'remind_later' (keep reminding at next stage) or 'dont_remind' (stop all future reminders).
 */
export function respondToReminder(params: {
  bookingRowId: number;
  stageMinutes?: ReminderStageMinutes;
  choice: ReminderChoice;
  source: 'admin_panel' | 'whatsapp_webhook' | 'whatsapp_link';
}): {
  ok: boolean;
  bookingId: string;
  choice: ReminderChoice;
  nextStageMinutes: ReminderStageMinutes | null;
  summary: string;
} {
  const booking = db
    .prepare('SELECT id, booking_id, reminders_stopped FROM bookings WHERE id = ?')
    .get(params.bookingRowId) as { id: number; booking_id: string; reminders_stopped: number } | undefined;

  if (!booking) {
    return {
      ok: false,
      bookingId: '',
      choice: params.choice,
      nextStageMinutes: null,
      summary: 'Booking not found.',
    };
  }

  scheduleBookingReminders(booking.id);

  const nowIso = new Date().toISOString();

  if (params.choice === 'dont_remind') {
    // Stop ALL remaining reminders for this booking immediately
    db.prepare(`
      UPDATE bookings
      SET reminders_stopped = 1,
          reminders_stopped_at = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(nowIso, booking.id);

    if (params.stageMinutes) {
      db.prepare(`
        UPDATE booking_reminders
        SET status = 'stopped',
            response_choice = 'dont_remind',
            responded_at = ?
        WHERE booking_row_id = ? AND stage_minutes = ?
      `).run(nowIso, booking.id, params.stageMinutes);
    }

    db.prepare(`
      UPDATE booking_reminders
      SET status = 'stopped',
          response_choice = COALESCE(response_choice, 'dont_remind'),
          responded_at = COALESCE(responded_at, ?)
      WHERE booking_row_id = ? AND status IN ('scheduled', 'sent', 'snoozed')
    `).run(nowIso, booking.id);

    db.prepare(`
      INSERT INTO notifications (
        booking_id, recipient_type, recipient_contact, channel, event_type, message, delivery_status, provider_note
      ) VALUES (?, 'admin', 'Admin Dispatch', 'in_app', 'REMINDER_STOPPED', ?, 'logged', ?)
    `).run(
      booking.booking_id,
      `Admin selected "Don't Remind Me" for ${booking.booking_id}. All future pickup reminders cancelled.`,
      `Handled via ${params.source}`
    );

    return {
      ok: true,
      bookingId: booking.booking_id,
      choice: 'dont_remind',
      nextStageMinutes: null,
      summary: `Reminders stopped for ${booking.booking_id}. No further WhatsApp alerts will be sent for this booking.`,
    };
  }

  // choice === 'remind_later': mark current stage snoozed and keep remaining checkpoints active!
  db.prepare(`
    UPDATE bookings
    SET reminders_stopped = 0,
        reminders_stopped_at = NULL
    WHERE id = ?
  `).run(booking.id);

  const targetStage =
    params.stageMinutes ||
    (
      db
        .prepare(
          `SELECT stage_minutes FROM booking_reminders WHERE booking_row_id = ? AND status = 'sent' ORDER BY stage_minutes DESC LIMIT 1`
        )
        .get(booking.id) as { stage_minutes: ReminderStageMinutes } | undefined
    )?.stage_minutes;

  if (targetStage) {
    db.prepare(`
      UPDATE booking_reminders
      SET status = 'snoozed',
          response_choice = 'remind_later',
          responded_at = ?
      WHERE booking_row_id = ? AND stage_minutes = ?
    `).run(nowIso, booking.id, targetStage);
  }

  // Re-open any future stages smaller than targetStage if they were previously stopped
  const nextRow = db
    .prepare(
      `SELECT stage_minutes FROM booking_reminders WHERE booking_row_id = ? AND status = 'scheduled' ORDER BY stage_minutes DESC LIMIT 1`
    )
    .get(booking.id) as { stage_minutes: ReminderStageMinutes } | undefined;

  db.prepare(`
    INSERT INTO notifications (
      booking_id, recipient_type, recipient_contact, channel, event_type, message, delivery_status, provider_note
    ) VALUES (?, 'admin', 'Admin Dispatch', 'in_app', 'REMINDER_SNOOZED', ?, 'logged', ?)
  `).run(
    booking.booking_id,
    nextRow
      ? `Admin selected "Remind Me Later" for ${booking.booking_id}. Next WhatsApp reminder scheduled for ${formatStageLabel(nextRow.stage_minutes)}.`
      : `Admin acknowledged reminder for ${booking.booking_id} (final 5 min alert reached).`,
    `Handled via ${params.source}`
  );

  return {
    ok: true,
    bookingId: booking.booking_id,
    choice: 'remind_later',
    nextStageMinutes: nextRow ? nextRow.stage_minutes : null,
    summary: nextRow
      ? `Got it — next WhatsApp reminder for ${booking.booking_id} will go ${formatStageLabel(nextRow.stage_minutes)}.`
      : `Acknowledged for ${booking.booking_id} (final 5 min checkpoint reached).`,
  };
}

/**
 * Re-enables reminders for a booking if admin previously tapped Don't Remind Me by mistake.
 */
export function resumeRemindersForBooking(bookingRowId: number) {
  const booking = db
    .prepare('SELECT id, booking_id, pickup_date, pickup_time FROM bookings WHERE id = ?')
    .get(bookingRowId) as Record<string, any> | undefined;
  if (!booking) return;

  db.prepare(`UPDATE bookings SET reminders_stopped = 0, reminders_stopped_at = NULL WHERE id = ?`).run(bookingRowId);
  const pickupDt = parsePickupDateTime(booking.pickup_date, booking.pickup_time);
  const nowMs = Date.now();

  for (const stage of REMINDER_STAGES) {
    const scheduledMs = pickupDt ? pickupDt.getTime() - stage * 60 * 1000 : nowMs;
    const nextStatus: ReminderStatus = scheduledMs > nowMs - 10 * 60 * 1000 ? 'scheduled' : 'skipped';
    db.prepare(`
      UPDATE booking_reminders
      SET status = ?, response_choice = NULL, responded_at = NULL
      WHERE booking_row_id = ? AND stage_minutes = ? AND status = 'stopped'
    `).run(nextStatus, bookingRowId, stage);
  }
}

/**
 * Returns structured reminder groups for all active bookings (for the Admin Panel).
 */
export function listAdminReminders(): {
  reminders: BookingReminderGroup[];
  dueCount: number;
  activeCount: number;
} {
  const settings = db.prepare('SELECT brand_name, whatsapp_number, admin_notification_phone FROM website_settings WHERE id = 1').get() as Record<string, any> | undefined;
  const brandName = settings?.brand_name || 'Nandini Travel';
  const adminWa = settings?.whatsapp_number || settings?.admin_notification_phone || '919096337434';

  const bookings = db
    .prepare(`
      SELECT b.*, v.name AS assigned_vehicle_name, d.full_name AS assigned_driver_name
      FROM bookings b
      LEFT JOIN vehicles v ON v.id = b.assigned_vehicle_id
      LEFT JOIN drivers d ON d.id = b.assigned_driver_id
      WHERE b.booking_status IN ('New Enquiry', 'Pending', 'Accepted', 'Confirmed')
      ORDER BY b.pickup_date ASC, b.pickup_time ASC, b.id DESC
    `)
    .all() as Record<string, any>[];

  const nowMs = Date.now();
  let dueCount = 0;
  let activeCount = 0;

  const groups: BookingReminderGroup[] = bookings.map((b) => {
    scheduleBookingReminders(b.id);
    const stageRows = db
      .prepare('SELECT * FROM booking_reminders WHERE booking_row_id = ? ORDER BY stage_minutes DESC')
      .all(b.id) as Record<string, any>[];

    const stages: BookingReminderStage[] = stageRows.map((r) => ({
      id: r.id,
      bookingRowId: r.booking_row_id,
      bookingId: r.booking_id,
      stageMinutes: r.stage_minutes as ReminderStageMinutes,
      scheduledFor: r.scheduled_for,
      status: r.status as ReminderStatus,
      sentAt: r.sent_at ?? null,
      respondedAt: r.responded_at ?? null,
      responseChoice: (r.response_choice ?? null) as ReminderChoice | null,
      whatsappDelivery: r.whatsapp_delivery ?? null,
      providerNote: r.provider_note ?? null,
    }));

    const pickupDt = parsePickupDateTime(b.pickup_date, b.pickup_time);
    const minutesUntilPickup = pickupDt ? Math.round((pickupDt.getTime() - nowMs) / 60000) : null;
    const activeAwaitingStage =
      !b.reminders_stopped
        ? stages.find((s) => s.status === 'sent') || null
        : null;

    if (activeAwaitingStage) dueCount++;
    if (!b.reminders_stopped && stages.some((s) => s.status === 'scheduled' || s.status === 'sent')) {
      activeCount++;
    }

    const previewStage: ReminderStageMinutes =
      activeAwaitingStage?.stageMinutes ||
      stages.find((s) => s.status === 'scheduled')?.stageMinutes ||
      60;
    const previewText = buildReminderText(b, previewStage, brandName, true);

    return {
      bookingRowId: b.id,
      bookingId: b.booking_id,
      customerName: b.customer_name,
      customerPhone: b.customer_phone,
      pickupLocation: b.pickup_location,
      destination: b.destination,
      pickupDate: b.pickup_date,
      pickupTime: b.pickup_time,
      vehicleLabel: b.assigned_vehicle_name || b.vehicle_preference,
      assignedDriverName: b.assigned_driver_name ?? null,
      bookingStatus: b.booking_status,
      remindersStopped: Boolean(b.reminders_stopped),
      remindersStoppedAt: b.reminders_stopped_at ?? null,
      pickupIso: pickupDt ? pickupDt.toISOString() : null,
      minutesUntilPickup,
      stages,
      activeAwaitingStage,
      whatsappReminderUrl: buildDirectWhatsAppUrl(adminWa, previewText),
    };
  });

  // Sort: awaiting response first, then upcoming soonest
  groups.sort((a, b) => {
    if (a.activeAwaitingStage && !b.activeAwaitingStage) return -1;
    if (!a.activeAwaitingStage && b.activeAwaitingStage) return 1;
    if (a.remindersStopped !== b.remindersStopped) return a.remindersStopped ? 1 : -1;
    return (a.minutesUntilPickup ?? 999999) - (b.minutesUntilPickup ?? 999999);
  });

  return { reminders: groups, dueCount, activeCount };
}

/**
 * Scans for any due reminders (scheduled_for <= now) whose booking is still active and not stopped.
 */
export async function processDueReminders() {
  try {
    const activeBookings = db
      .prepare(`SELECT id FROM bookings WHERE booking_status IN ('New Enquiry', 'Pending', 'Accepted', 'Confirmed') AND reminders_stopped = 0`)
      .all() as { id: number }[];
    for (const b of activeBookings) {
      scheduleBookingReminders(b.id);
    }

    const nowIso = new Date().toISOString();
    const dueRows = db
      .prepare(`
        SELECT r.booking_row_id, r.stage_minutes
        FROM booking_reminders r
        INNER JOIN bookings b ON b.id = r.booking_row_id
        WHERE r.status = 'scheduled'
          AND r.scheduled_for <= ?
          AND b.reminders_stopped = 0
          AND b.booking_status IN ('New Enquiry', 'Pending', 'Accepted', 'Confirmed')
        ORDER BY r.scheduled_for ASC
      `)
      .all(nowIso) as { booking_row_id: number; stage_minutes: ReminderStageMinutes }[];

    for (const row of dueRows) {
      await triggerBookingReminderStage(row.booking_row_id, row.stage_minutes, false);
    }
  } catch (err) {
    console.error('Reminder scheduler tick error:', err);
  }
}

let schedulerTimer: ReturnType<typeof setInterval> | null = null;

export function startReminderScheduler() {
  if (schedulerTimer) return;
  void processDueReminders();
  schedulerTimer = setInterval(() => {
    void processDueReminders();
  }, 30_000);
}
