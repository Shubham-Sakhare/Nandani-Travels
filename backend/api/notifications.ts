import nodemailer from 'nodemailer';
import PDFDocument from 'pdfkit';
import { db } from './db.ts';
import type { IntegrationStatus } from '../../frontend/src/types/index.ts';
import { getStrapiBaseUrl, isStrapiTokenConfigured } from './strapi.ts';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function emailShell(content: string, accent = 'blue'): string {
  const accentColor = accent === 'green' ? '#16815d' : '#124ea2';
  return `
<!doctype html>
<html>
<body style="margin:0;padding:24px 8px;background:#edf3f9;font-family:Arial,Helvetica,sans-serif;color:#172033;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:680px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 12px 35px rgba(18,78,162,0.10);">
    <tr>
      <td style="background:#ffffff;padding:18px 28px;border-bottom:1px solid #e5edf7;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td style="font-size:25px;font-weight:900;color:${accentColor};letter-spacing:0.8px;">NANDINI <span style="color:#263348;">TRAVEL</span></td>
            <td align="right" style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:1px;">Premium Chauffeur Service</td>
          </tr>
        </table>
      </td>
    </tr>
    ${content}
    <tr>
      <td style="background:#102f67;padding:22px 24px;text-align:center;color:#ffffff;">
        <div style="font-size:17px;font-weight:800;">Need help? Our dispatch team is ready.</div>
        <div style="margin-top:8px;font-size:13px;color:#dbeafe;">+91 90963 373434 &nbsp; | &nbsp; ${escapeHtml(process.env.ADMIN_EMAIL || 'nandinimh2463@gmail.com')}</div>
      </td>
    </tr>
    <tr>
      <td style="background:#0b244c;padding:13px 24px;text-align:center;color:#93c5fd;font-size:11px;">
        Safe Travels &nbsp;•&nbsp; Nandini Travel Team
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildAdminBookingEmail(params: {
  bookingId: string;
  customerName: string;
  customerPhone: string;
  pickupLocation: string;
  destination: string;
  pickupDate: string;
  pickupTime: string;
  vehiclePreference: string;
  status: string;
  detailsUrl: string;
}): string {
  const rows = [
    ['Customer Name', params.customerName],
    ['Phone Number', params.customerPhone],
    ['Pickup Location', params.pickupLocation],
    ['Drop Location', params.destination],
    ['Travel Date', `${params.pickupDate} ${params.pickupTime}`],
    ['Vehicle', params.vehiclePreference],
    ['Status', params.status],
  ];
  const content = `
    <tr>
      <td style="background:#dceaff;padding:30px 24px;text-align:center;border-bottom:5px solid #124ea2;">
        <div style="display:inline-block;padding:7px 13px;border-radius:20px;background:#ffffff;color:#124ea2;font-size:11px;font-weight:800;letter-spacing:1.5px;">NEW BOOKING ENQUIRY</div>
        <h1 style="margin:12px 0 4px;font-size:25px;color:#12213a;">Booking ID: ${escapeHtml(params.bookingId)}</h1>
        <p style="margin:6px 0 0;font-size:13px;color:#526b91;">Review and confirm the customer journey below</p>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 24px 28px;">
        <p style="margin:0 0 16px;font-size:14px;color:#475569;">A new booking enquiry has been received. Please review the details below.</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #cbd9ed;border-radius:12px;border-collapse:separate;overflow:hidden;">
          ${rows.map(([label, value]) => `
          <tr>
            <td width="38%" style="padding:11px 13px;border-bottom:1px solid #edf2f8;color:#5b6c84;font-size:13px;font-weight:700;">${escapeHtml(label)}</td>
            <td style="padding:11px 13px;border-bottom:1px solid #edf2f8;color:#172033;font-size:14px;font-weight:600;">${escapeHtml(value)}</td>
          </tr>`).join('')}
        </table>
        <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:22px auto 4px;">
          <tr><td style="background:#124ea2;border-radius:24px;">
            <a href="${escapeHtml(params.detailsUrl)}" style="display:inline-block;padding:12px 24px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;">View Booking Details</a>
          </td></tr>
        </table>
      </td>
    </tr>`;
  return emailShell(content);
}

export function buildCustomerBookingEmail(params: {
  customerName: string;
  bookingId: string;
  pickupDate: string;
  pickupTime: string;
  pickupLocation: string;
  destination: string;
  customerPhone: string;
  status: string;
}): string {
  const content = `
    <tr>
      <td style="background:#dceaff;padding:32px 24px;text-align:center;border-bottom:5px solid #124ea2;">
        <div style="width:62px;height:62px;margin:0 auto 12px;border-radius:50%;background:#16815d;color:#ffffff;font-size:36px;line-height:62px;border:5px solid #ffffff;">&#10003;</div>
        <div style="font-size:12px;color:#124ea2;font-weight:800;letter-spacing:1.5px;">BOOKING CONFIRMATION</div>
        <h1 style="margin:8px 0 6px;font-size:24px;color:#123f83;">Thank You, ${escapeHtml(params.customerName)}!</h1>
        <div style="font-size:16px;font-weight:800;color:#1e293b;">Your Booking Enquiry Has Been Received</div>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 24px 28px;text-align:center;">
        <p style="margin:0 0 18px;font-size:14px;color:#475569;line-height:1.7;">
          Your booking enquiry <strong>${escapeHtml(params.bookingId)}</strong> has been received and is currently under review.
        </p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #cbd9ed;border-radius:12px;overflow:hidden;text-align:left;background:#f8fbff;">
          <tr>
            <td width="50%" style="padding:16px;border-right:1px solid #dbe5f2;">
              <div style="font-size:12px;color:#64748b;">Pickup Date</div>
              <div style="margin-top:5px;font-size:14px;font-weight:700;">${escapeHtml(params.pickupDate)} ${escapeHtml(params.pickupTime)}</div>
              <div style="margin-top:12px;font-size:12px;color:#64748b;">Pickup Location</div>
              <div style="margin-top:5px;font-size:14px;font-weight:700;">${escapeHtml(params.pickupLocation)}</div>
            </td>
            <td width="50%" style="padding:14px;">
              <div style="font-size:12px;color:#64748b;">Travel To</div>
              <div style="margin-top:5px;font-size:14px;font-weight:700;">${escapeHtml(params.destination)}</div>
              <div style="margin-top:12px;font-size:12px;color:#64748b;">Contact Number</div>
              <div style="margin-top:5px;font-size:14px;font-weight:700;color:#124ea2;">${escapeHtml(params.customerPhone)}</div>
            </td>
          </tr>
        </table>
        <p style="margin:16px 0 6px;font-size:13px;color:#475569;">Our dispatch team is checking chauffeur availability and will confirm shortly.</p>
        <div style="display:inline-block;margin-top:8px;background:#124ea2;color:#fff;padding:8px 16px;border-radius:20px;font-size:12px;font-weight:700;">Status: ${escapeHtml(params.status)}</div>
      </td>
    </tr>`;
  return emailShell(content, 'green');
}

export function buildContactEnquiryEmail(params: {
  fullName: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
}): string {
  const content = `
    <tr>
      <td style="background:#dceaff;padding:30px 24px;text-align:center;border-bottom:5px solid #124ea2;">
        <div style="display:inline-block;padding:7px 13px;border-radius:20px;background:#ffffff;color:#124ea2;font-size:11px;font-weight:800;letter-spacing:1.5px;">NEW WEBSITE ENQUIRY</div>
        <h1 style="margin:12px 0 0;font-size:23px;color:#12213a;">${escapeHtml(params.subject)}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #cbd9ed;border-radius:10px;">
          <tr><td style="padding:10px 12px;border-bottom:1px solid #edf2f8;font-size:14px;"><strong>Name:</strong> ${escapeHtml(params.fullName)}</td></tr>
          <tr><td style="padding:10px 12px;border-bottom:1px solid #edf2f8;font-size:14px;"><strong>Email:</strong> ${escapeHtml(params.email)}</td></tr>
          <tr><td style="padding:10px 12px;border-bottom:1px solid #edf2f8;font-size:14px;"><strong>Phone:</strong> ${escapeHtml(params.phone)}</td></tr>
          <tr><td style="padding:14px 12px;font-size:14px;line-height:1.6;"><strong>Message:</strong><br>${escapeHtml(params.message).replace(/\n/g, '<br>')}</td></tr>
        </table>
      </td>
    </tr>`;
  return emailShell(content);
}

export function buildCompletionInvoicePdf(params: {
  bookingId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  pickupLocation: string;
  destination: string;
  pickupDate: string;
  pickupTime: string;
  vehicleName: string;
  chauffeurName: string;
  fare: number;
  issuedOn: string;
  contactPhone: string;
  contactEmail: string;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.rect(0, 0, 595, 118).fill('#124ea2');
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(24).text('NANDINI TRAVEL', 42, 34);
    doc.fontSize(10).text('PREMIUM CHAUFFEUR SERVICE', 44, 66);
    doc.font('Helvetica-Bold').fontSize(11).text('TRIP COMPLETION INVOICE', 380, 48, { align: 'right', width: 173 });
    doc.font('Helvetica').fontSize(9).text(params.issuedOn, 380, 67, { align: 'right', width: 173 });

    doc.fillColor('#172033').font('Helvetica-Bold').fontSize(13).text(`Booking Reference: ${params.bookingId}`, 42, 145);
    doc.font('Helvetica').fontSize(10).fillColor('#64748b').text(`Issued: ${params.issuedOn}`, 42, 164);

    doc.roundedRect(42, 188, 511, 118, 8).stroke('#cbd9ed');
    doc.fillColor('#124ea2').font('Helvetica-Bold').fontSize(10).text('CUSTOMER DETAILS', 58, 204);
    doc.fontSize(10)
      .text(`Name: ${params.customerName}`, 58, 226)
      .text(`Email: ${params.customerEmail}`, 58, 244)
      .text(`Phone: ${params.customerPhone}`, 58, 262);

    doc.roundedRect(42, 320, 511, 150, 8).stroke('#cbd9ed');
    doc.fillColor('#124ea2').font('Helvetica-Bold').fontSize(10).text('TRIP DETAILS', 58, 336);
    const tripRows = [
      ['Route', `${params.pickupLocation} -> ${params.destination}`],
      ['Pickup', `${params.pickupDate} at ${params.pickupTime}`],
      ['Vehicle', params.vehicleName],
      ['Chauffeur', params.chauffeurName || 'Not recorded'],
    ];
    let y = 358;
    tripRows.forEach(([label, value]) => {
      doc.fillColor('#64748b').font('Helvetica').fontSize(9).text(label, 58, y, { width: 88 });
      doc.fillColor('#172033').font('Helvetica-Bold').fontSize(10).text(value, 150, y, { width: 384 });
      y += 24;
    });

    doc.roundedRect(42, 488, 511, 82, 8).fill('#eff6ff');
    doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(10).text('FARE SUMMARY', 58, 504);
    doc.fillColor('#124ea2').font('Helvetica-Bold').fontSize(22).text(`INR ${params.fare.toLocaleString('en-IN')}`, 58, 530, { align: 'right', width: 478 });

    doc.fillColor('#64748b').font('Helvetica').fontSize(8)
      .text('This is a trip fare summary, not a GST tax invoice. Taxes and payment records are not configured.', 42, 594, { align: 'center', width: 511 });
    doc.text(`Support: ${params.contactPhone} | ${params.contactEmail}`, 42, 610, { align: 'center', width: 511 });
    doc.fillColor('#124ea2').font('Helvetica-Bold').fontSize(9).text('SAFE TRAVELS!  |  NANDINI TRAVEL TEAM', 42, 750, { align: 'center', width: 511 });
    doc.end();
  });
}

export function getIntegrationStatus(): IntegrationStatus {
  return {
    strapiConfigured: isStrapiTokenConfigured(),
    strapiUrl: getStrapiBaseUrl(),
    googleOAuthConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    whatsappConfigured: Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN),
    smtpConfigured: Boolean(process.env.RESEND_API_KEY) || Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD),
    smsConfigured: Boolean(
      process.env.SMS_API_KEY ||
      (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER)
    ),
    googleMapsConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY),
  };
}

function logNotification(params: {
  bookingId: string | null;
  recipientType: 'customer' | 'admin';
  recipientContact: string;
  channel: 'email' | 'sms' | 'whatsapp' | 'in_app';
  eventType: string;
  message: string;
  deliveryStatus: 'sent' | 'logged' | 'not_configured' | 'failed';
  providerNote?: string;
}) {
  const result = db.prepare(`
    INSERT INTO notifications (
      booking_id, recipient_type, recipient_contact, channel, event_type, message, delivery_status, provider_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT DO NOTHING
  `).run(
    params.bookingId,
    params.recipientType,
    params.recipientContact,
    params.channel,
    params.eventType,
    params.message,
    params.deliveryStatus,
    params.providerNote || null
  );
  if (result.changes === 0 && params.bookingId) {
    db.prepare(`
      UPDATE notifications
      SET recipient_contact = ?,
          message = ?,
          delivery_status = ?,
          provider_note = ?
      WHERE booking_id = ?
        AND recipient_type = ?
        AND recipient_contact = ?
        AND channel = ?
        AND event_type = ?
    `).run(
      params.recipientContact,
      params.message,
      params.deliveryStatus,
      params.providerNote || null,
      params.bookingId,
      params.recipientType,
      params.recipientContact,
      params.channel,
      params.eventType
    );
  }
}

function claimNotification(params: {
  bookingId: string;
  recipientType: 'customer' | 'admin';
  recipientContact: string;
  channel: 'email' | 'sms' | 'whatsapp' | 'in_app';
  eventType: string;
  message: string;
}): boolean {
  const result = db.prepare(`
    INSERT INTO notifications (
      booking_id, recipient_type, recipient_contact, channel, event_type, message, delivery_status, provider_note
    ) VALUES (?, ?, ?, ?, ?, ?, 'logged', 'Dispatch in progress')
  `).run(
    params.bookingId,
    params.recipientType,
    params.recipientContact,
    params.channel,
    params.eventType,
    params.message
  );
  return result.changes === 1;
}

export async function dispatchEmail(
  to: string,
  subject: string,
  textBody: string,
  htmlBody?: string,
  attachments?: Array<{ filename: string; content: Buffer; contentType: string }>
): Promise<{ status: 'sent' | 'not_configured' | 'failed'; note: string }> {
  // Priority 1: Brevo HTTP API (bypasses all SMTP port restrictions on Render/cloud)
  const brevoKey = process.env.BREVO_API_KEY;
  if (brevoKey) {
    const from = process.env.SMTP_FROM || 'Nandini Travel <noreply@nandinitravel.com>';
    const fromMatch = from.match(/^(.*?)\s*<(.+?)>$/);
    const fromName = fromMatch ? fromMatch[1].trim() : 'Nandini Travel';
    const fromEmail = fromMatch ? fromMatch[2].trim() : from;
    try {
      const body: Record<string, unknown> = {
        sender: { name: fromName, email: fromEmail },
        to: [{ email: to }],
        subject,
        textContent: textBody,
      };
      if (htmlBody) body.htmlContent = htmlBody;
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': brevoKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.text();
        return { status: 'failed', note: `Brevo API error ${res.status}: ${err.slice(0, 200)}` };
      }
      return { status: 'sent', note: 'Delivered via Brevo API' };
    } catch (err: any) {
      return { status: 'failed', note: err?.message || 'Brevo API request failed' };
    }
  }

  // Priority 2: Resend HTTP API
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    const from = process.env.SMTP_FROM || 'Nandini Travel <onboarding@resend.dev>';
    try {
      const body: Record<string, unknown> = { from, to, subject, text: textBody };
      if (htmlBody) body.html = htmlBody;
      if (attachments?.length) {
        body.attachments = attachments.map((a) => ({
          filename: a.filename,
          content: a.content.toString('base64'),
        }));
      }
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.text();
        return { status: 'failed', note: `Resend API error ${res.status}: ${err.slice(0, 200)}` };
      }
      return { status: 'sent', note: 'Delivered via Resend API' };
    } catch (err: any) {
      return { status: 'failed', note: err?.message || 'Resend API request failed' };
    }
  }

  // Fallback: SMTP via nodemailer
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;
  if (!host || !user || !pass) {
    return {
      status: 'not_configured',
      note: 'Email not configured. Set RESEND_API_KEY (recommended) or SMTP_HOST/SMTP_USER/SMTP_PASSWORD.',
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: { user, pass },
    });
    await transporter.sendMail({
      from: process.env.SMTP_FROM || user,
      to,
      subject,
      text: textBody,
      ...(htmlBody ? { html: htmlBody } : {}),
      ...(attachments?.length ? { attachments } : {}),
    });
    return { status: 'sent', note: `Delivered via SMTP (${host})` };
  } catch (err: any) {
    return { status: 'failed', note: err?.message || 'SMTP delivery failed' };
  }
}

async function dispatchWhatsApp(
  toPhone: string,
  message: string
): Promise<{ status: 'sent' | 'not_configured' | 'failed'; note: string }> {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  if (!phoneNumberId || !accessToken) {
    return {
      status: 'not_configured',
      note: 'WhatsApp Business Cloud API not configured (set WHATSAPP_PHONE_NUMBER_ID & WHATSAPP_ACCESS_TOKEN).',
    };
  }

  const sanitizedPhone = toPhone.replace(/[^\d]/g, '');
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
          type: 'text',
          text: { body: message },
        }),
      }
    );
    if (!response.ok) {
      const errBody = await response.text();
      return { status: 'failed', note: `WhatsApp API error ${response.status}: ${errBody.slice(0, 140)}` };
    }
    return { status: 'sent', note: 'Dispatched via WhatsApp Business Cloud API' };
  } catch (err: any) {
    return { status: 'failed', note: err?.message || 'WhatsApp request error' };
  }
}

async function dispatchSms(
  toPhone: string,
  message: string
): Promise<{ status: 'sent' | 'not_configured' | 'failed'; note: string }> {
  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioAuth = process.env.TWILIO_AUTH_TOKEN;
  const twilioFrom = process.env.TWILIO_FROM_NUMBER;

  if (twilioSid && twilioAuth && twilioFrom) {
    try {
      const cleaned = toPhone.trim().startsWith('+') ? toPhone.replace(/[^\d+]/g, '') : `+${toPhone.replace(/[^\d]/g, '')}`;
      const body = new URLSearchParams({
        To: cleaned,
        From: twilioFrom,
        Body: message,
      });
      const authHeader = Buffer.from(`${twilioSid}:${twilioAuth}`).toString('base64');
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: body.toString(),
        }
      );
      if (!res.ok) {
        const errText = await res.text();
        return { status: 'failed', note: `Twilio SMS error ${res.status}: ${errText.slice(0, 120)}` };
      }
      return { status: 'sent', note: 'Dispatched via Twilio SMS' };
    } catch (err: any) {
      return { status: 'failed', note: err?.message || 'Twilio SMS request failed' };
    }
  }

  const msg91Key = process.env.SMS_API_KEY;
  const templateId = process.env.SMS_TEMPLATE_ID;
  if (msg91Key && templateId) {
    try {
      const mobile = toPhone.replace(/[^\d]/g, '');
      const res = await fetch('https://control.msg91.com/api/v5/flow/', {
        method: 'POST',
        headers: {
          authkey: msg91Key,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          template_id: templateId,
          short_url: '0',
          recipients: [{ mobiles: mobile, message }],
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        return { status: 'failed', note: `MSG91 error ${res.status}: ${errText.slice(0, 120)}` };
      }
      return { status: 'sent', note: 'Dispatched via MSG91 SMS' };
    } catch (err: any) {
      return { status: 'failed', note: err?.message || 'MSG91 request failed' };
    }
  }

  return {
    status: 'not_configured',
    note: 'SMS gateway not configured (set TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN/TWILIO_FROM_NUMBER or SMS_API_KEY + SMS_TEMPLATE_ID).',
  };
}

export interface ChannelDeliveryStatus {
  status: 'sent' | 'not_configured' | 'failed';
  note: string;
}

export interface BookingDispatchReport {
  adminPanelRecorded: boolean;
  adminWhatsApp: ChannelDeliveryStatus;
  adminSms: ChannelDeliveryStatus;
  customerEmail: ChannelDeliveryStatus;
  customerAutoReply: {
    email: ChannelDeliveryStatus;
    whatsapp: ChannelDeliveryStatus;
    sms: ChannelDeliveryStatus;
    messageText: string;
  };
}

export async function notifyBookingCreated(booking: {
  bookingId: string;
  createdAt?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  pickupLocation: string;
  destination: string;
  pickupDate: string;
  pickupTime: string;
  vehiclePreference: string;
  distanceKm?: number | null;
  estimatedPrice?: number | null;
}): Promise<BookingDispatchReport> {
  const settings = db.prepare('SELECT * FROM website_settings WHERE id = 1').get() as Record<string, any> | undefined;
  const brand = settings?.brand_name || 'Nandini Travel';
  const contactPhone = settings?.contact_phone || '+91 90963 37434';
  const adminEmail = process.env.ADMIN_EMAIL?.trim() || settings?.admin_notification_email || '';
  const parsedCreatedAt = booking.createdAt
    ? new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(booking.createdAt)
      ? `${booking.createdAt.replace(' ', 'T')}Z`
      : booking.createdAt)
    : null;
  const receivedAt = parsedCreatedAt && !Number.isNaN(parsedCreatedAt.getTime())
    ? new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata',
        timeZoneName: 'short',
      }).format(parsedCreatedAt)
    : '';

  const distPart = booking.distanceKm ? ` (~${booking.distanceKm} km)` : '';
  const farePart = booking.estimatedPrice
    ? ` | Indicative Fare: INR ${booking.estimatedPrice.toLocaleString('en-IN')}`
    : '';

  const customerAutoReplyMsg = [
    `🙏 Namaste ${booking.customerName}!`,
    ``,
    `Thank you for choosing *${brand}* – Premium Chauffeur Service.`,
    ``,
    `✅ *Booking Enquiry Received*`,
    `📋 Reference: *${booking.bookingId}*`,
    receivedAt ? `🕐 Placed: ${receivedAt}` : '',
    ``,
    `📍 *Route:* ${booking.pickupLocation} → ${booking.destination}${distPart}`,
    `📅 *Pickup:* ${booking.pickupDate} at ${booking.pickupTime}`,
    `🚗 *Vehicle:* ${booking.vehiclePreference}${farePart}`,
    ``,
    `Our dispatch team is reviewing availability and will confirm your booking shortly.`,
    ``,
    `📞 *Need help?* Call or WhatsApp us:`,
    `${contactPhone}`,
    ``,
    `🌐 Track your booking at: https://nandani-travels.onrender.com/`,
    ``,
    `– ${brand} Dispatch Team`,
  ].filter(s => s !== null).join('\n');

  const adminMsg = [
    `🔔 *NEW BOOKING ENQUIRY – ${brand}*`,
    ``,
    `📋 Ref: *${booking.bookingId}*${receivedAt ? ` | 🕐 ${receivedAt}` : ''}`,
    ``,
    `👤 *Customer:* ${booking.customerName}`,
    `📱 *Phone:* ${booking.customerPhone}`,
    ``,
    `📍 *Route:* ${booking.pickupLocation} → ${booking.destination}${distPart}`,
    `📅 *Pickup:* ${booking.pickupDate} at ${booking.pickupTime}`,
    `🚗 *Vehicle:* ${booking.vehiclePreference}${farePart}`,
    ``,
    `👉 Open Admin Panel to Accept/Reject:`,
    `https://nandani-travels.onrender.com/admin`,
    ``,
    `📞 Admin: ${contactPhone}`,
  ].join('\n');

  const adminPhone = settings?.admin_notification_phone || contactPhone;
  const adminWhatsAppTarget =
    settings?.admin_notification_whatsapp || settings?.whatsapp_number || adminPhone;

  // 1. Always log in-app Admin Panel & Customer Auto-Reply entries
  logNotification({
    bookingId: booking.bookingId,
    recipientType: 'admin',
    recipientContact: adminEmail || 'Admin Dispatch',
    channel: 'in_app',
    eventType: 'BOOKING_CREATED',
    message: adminMsg,
    deliveryStatus: 'logged',
    providerNote: 'Recorded in Backend & Admin Panel',
  });

  logNotification({
    bookingId: booking.bookingId,
    recipientType: 'customer',
    recipientContact: booking.customerEmail,
    channel: 'in_app',
    eventType: 'CUSTOMER_AUTO_REPLY',
    message: customerAutoReplyMsg,
    deliveryStatus: 'logged',
    providerNote: 'Instant auto-reply generated for customer receipt & dashboard',
  });

  // 2. Dispatch Admin WhatsApp alert
  let adminWhatsApp: ChannelDeliveryStatus = {
    status: 'not_configured',
    note: 'WhatsApp alerts disabled in settings.',
  };
  if (settings?.whatsapp_notifications_enabled && adminWhatsAppTarget) {
    adminWhatsApp = await dispatchWhatsApp(adminWhatsAppTarget, adminMsg);
    logNotification({
      bookingId: booking.bookingId,
      recipientType: 'admin',
      recipientContact: adminWhatsAppTarget,
      channel: 'whatsapp',
      eventType: 'ADMIN_BOOKING_ALERT',
      message: adminMsg,
      deliveryStatus: adminWhatsApp.status,
      providerNote: adminWhatsApp.note,
    });
  }

  // 3. Dispatch Admin SMS alert
  let adminSms: ChannelDeliveryStatus = {
    status: 'not_configured',
    note: 'SMS alerts disabled in settings.',
  };
  if (settings?.sms_notifications_enabled && adminPhone) {
    adminSms = await dispatchSms(adminPhone, adminMsg);
    logNotification({
      bookingId: booking.bookingId,
      recipientType: 'admin',
      recipientContact: adminPhone,
      channel: 'sms',
      eventType: 'ADMIN_BOOKING_ALERT',
      message: adminMsg,
      deliveryStatus: adminSms.status,
      providerNote: adminSms.note,
    });
  }

  // 4. Customer Auto-Reply Email + Admin Email
  let customerEmail: ChannelDeliveryStatus = {
    status: 'not_configured',
    note: 'Email auto-reply disabled in settings.',
  };
  if (settings?.email_notifications_enabled) {
    customerEmail = await dispatchEmail(
      booking.customerEmail,
      `Booking Enquiry Received (${booking.bookingId}) — ${brand}`,
      customerAutoReplyMsg,
      buildCustomerBookingEmail({
        customerName: booking.customerName,
        bookingId: booking.bookingId,
        pickupDate: booking.pickupDate || '',
        pickupTime: booking.pickupTime || '',
        pickupLocation: booking.pickupLocation || '',
        destination: booking.destination || '',
        customerPhone: booking.customerPhone,
        status: 'Pending',
      })
    );
    logNotification({
      bookingId: booking.bookingId,
      recipientType: 'customer',
      recipientContact: booking.customerEmail,
      channel: 'email',
      eventType: 'CUSTOMER_AUTO_REPLY',
      message: customerAutoReplyMsg,
      deliveryStatus: customerEmail.status,
      providerNote: customerEmail.note,
    });

    if (adminEmail) {
      const admEmail = await dispatchEmail(
        adminEmail,
        `New Booking Enquiry ${booking.bookingId} — ${brand}`,
        adminMsg,
        buildAdminBookingEmail({
          bookingId: booking.bookingId,
          customerName: booking.customerName,
          customerPhone: booking.customerPhone,
          pickupLocation: booking.pickupLocation,
          destination: booking.destination,
          pickupDate: booking.pickupDate,
          pickupTime: booking.pickupTime,
          vehiclePreference: booking.vehiclePreference,
          status: 'Pending',
          detailsUrl: `${process.env.APP_URL || 'http://localhost:3000'}/`,
        })
      );
      logNotification({
        bookingId: booking.bookingId,
        recipientType: 'admin',
        recipientContact: adminEmail,
        channel: 'email',
        eventType: 'ADMIN_BOOKING_ALERT',
        message: adminMsg,
        deliveryStatus: admEmail.status,
        providerNote: admEmail.note,
      });
    }
  }

  // 5. Customer Auto-Reply SMS
  let customerSms: ChannelDeliveryStatus = {
    status: 'not_configured',
    note: 'SMS auto-reply disabled in settings.',
  };
  if (settings?.sms_notifications_enabled) {
    customerSms = await dispatchSms(booking.customerPhone, customerAutoReplyMsg);
    logNotification({
      bookingId: booking.bookingId,
      recipientType: 'customer',
      recipientContact: booking.customerPhone,
      channel: 'sms',
      eventType: 'CUSTOMER_AUTO_REPLY',
      message: customerAutoReplyMsg,
      deliveryStatus: customerSms.status,
      providerNote: customerSms.note,
    });
  }

  // 6. Customer Auto-Reply WhatsApp
  let customerWhatsApp: ChannelDeliveryStatus = {
    status: 'not_configured',
    note: 'WhatsApp auto-reply disabled in settings.',
  };
  if (settings?.whatsapp_notifications_enabled) {
    customerWhatsApp = await dispatchWhatsApp(booking.customerPhone, customerAutoReplyMsg);
    logNotification({
      bookingId: booking.bookingId,
      recipientType: 'customer',
      recipientContact: booking.customerPhone,
      channel: 'whatsapp',
      eventType: 'CUSTOMER_AUTO_REPLY',
      message: customerAutoReplyMsg,
      deliveryStatus: customerWhatsApp.status,
      providerNote: customerWhatsApp.note,
    });
  }

  return {
    adminPanelRecorded: true,
    adminWhatsApp,
    adminSms,
    customerEmail,
    customerAutoReply: {
      email: customerEmail,
      whatsapp: customerWhatsApp,
      sms: customerSms,
      messageText: customerAutoReplyMsg,
    },
  };
}

export async function notifyBookingStatusUpdated(booking: {
  bookingId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  bookingStatus: string;
  pickupLocation?: string;
  destination?: string;
  journeyType?: string;
  pickupDate?: string;
  pickupTime?: string;
  returnDate?: string | null;
  passengers?: number;
  vehiclePreference?: string;
  distanceKm?: number | null;
  durationText?: string | null;
  additionalRequirements?: string | null;
  rejectionReason?: string | null;
  estimatedPrice?: number | null;
  assignedDriverName?: string | null;
  assignedDriverPhone?: string | null;
  assignedVehicleName?: string | null;
}) {
  const settings = db.prepare('SELECT * FROM website_settings WHERE id = 1').get() as Record<string, any> | undefined;

  if (booking.bookingStatus === 'Completed') {
    const brand = settings?.brand_name || 'Nandini Travel';
    const issuedOn = new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeZone: 'Asia/Kolkata',
    }).format(new Date());
    const fare = booking.estimatedPrice === null || booking.estimatedPrice === undefined
      ? 'Not set'
      : `INR ${booking.estimatedPrice.toLocaleString('en-IN')}`;
    const text = [
      `${brand} | TRIP COMPLETION INVOICE`,
      `Invoice / Booking Ref: ${booking.bookingId}`,
      `Issued: ${issuedOn}`,
      '',
      `Customer: ${booking.customerName}`,
      `Email: ${booking.customerEmail}`,
      `Phone: ${booking.customerPhone}`,
      '',
      `Journey: ${booking.journeyType || 'Not recorded'}`,
      `Route: ${booking.pickupLocation || 'Not recorded'} to ${booking.destination || 'Not recorded'}`,
      `Pickup: ${booking.pickupDate || 'Not recorded'} at ${booking.pickupTime || 'Not recorded'}${booking.returnDate ? ` | Return: ${booking.returnDate}` : ''}`,
      `Passengers: ${booking.passengers ?? 'Not recorded'}`,
      `Vehicle requested: ${booking.vehiclePreference || 'Not recorded'}`,
      `Vehicle assigned: ${booking.assignedVehicleName || 'Not recorded'}`,
      `Chauffeur: ${booking.assignedDriverName || 'Not recorded'}${booking.assignedDriverPhone ? ` (${booking.assignedDriverPhone})` : ''}`,
      booking.distanceKm ? `Distance: ${booking.distanceKm} km` : '',
      booking.durationText ? `Duration: ${booking.durationText}` : '',
      booking.additionalRequirements ? `Trip notes: ${booking.additionalRequirements}` : '',
      '',
      `Fare summary: ${fare}`,
      'Payment status: Not recorded',
      'This is a trip fare summary, not a GST tax invoice. Taxes and payment records are not configured.',
      settings?.contact_phone ? `Support: ${settings.contact_phone}` : '',
      settings?.contact_email ? `Email: ${settings.contact_email}` : '',
    ].filter(Boolean).join('\n');

    const escapeHtml = (value: unknown) =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    const rows: Array<[string, string]> = [
      ['Customer', booking.customerName],
      ['Email', booking.customerEmail],
      ['Phone', booking.customerPhone],
      ['Journey', booking.journeyType || 'Not recorded'],
      ['Route', `${booking.pickupLocation || 'Not recorded'} → ${booking.destination || 'Not recorded'}`],
      ['Pickup', `${booking.pickupDate || 'Not recorded'} at ${booking.pickupTime || 'Not recorded'}`],
      ...(booking.returnDate ? [['Return', booking.returnDate] as [string, string]] : []),
      ['Passengers', booking.passengers === undefined ? 'Not recorded' : String(booking.passengers)],
      ['Vehicle requested', booking.vehiclePreference || 'Not recorded'],
      ['Vehicle assigned', booking.assignedVehicleName || 'Not recorded'],
      ['Chauffeur', `${booking.assignedDriverName || 'Not recorded'}${booking.assignedDriverPhone ? ` · ${booking.assignedDriverPhone}` : ''}`],
      ...(booking.distanceKm ? [['Distance', `${booking.distanceKm} km`] as [string, string]] : []),
      ...(booking.durationText ? [['Duration', booking.durationText] as [string, string]] : []),
      ...(booking.additionalRequirements ? [['Trip notes', booking.additionalRequirements] as [string, string]] : []),
      ['Payment status', 'Not recorded'],
    ];
    const html = emailShell(`
      <tr><td style="background:#dceaff;padding:30px 24px;text-align:center;border-bottom:5px solid #124ea2;">
        <div style="display:inline-block;padding:7px 13px;border-radius:20px;background:#ffffff;color:#124ea2;font-size:11px;font-weight:800;letter-spacing:1.5px;">TRIP COMPLETION INVOICE</div>
        <h1 style="margin:12px 0 4px;font-size:24px;color:#12213a;">${escapeHtml(brand)}</h1>
        <p style="margin:6px 0 0;font-size:13px;color:#526b91;">Booking ${escapeHtml(booking.bookingId)} · Issued ${escapeHtml(issuedOn)}</p>
      </td></tr>
      <tr><td style="padding:24px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #cbd9ed;border-radius:12px;border-collapse:separate;overflow:hidden;">
          ${rows.map(([label, value]) => `<tr><td width="38%" style="padding:10px 12px;border-bottom:1px solid #edf2f8;color:#64748b;font-size:12px;font-weight:700;">${escapeHtml(label)}</td><td style="padding:10px 12px;border-bottom:1px solid #edf2f8;color:#172033;font-size:13px;font-weight:600;">${escapeHtml(value)}</td></tr>`).join('')}
        </table>
        <div style="margin-top:18px;padding:18px 20px;background:#124ea2;border-radius:12px;color:#ffffff;">
          <table role="presentation" width="100%"><tr><td style="font-size:13px;font-weight:700;">FARE SUMMARY</td><td align="right" style="font-size:22px;font-weight:900;">${escapeHtml(fare)}</td></tr></table>
        </div>
        <p style="margin:18px 0 0;text-align:center;font-size:12px;line-height:1.6;color:#64748b;">
          A downloadable PDF invoice is attached to this email.<br>
          This is a trip fare summary, not a GST tax invoice.
        </p>
      </td></tr>`);

    const alreadySent = (channel: 'email' | 'whatsapp') =>
      Boolean(db.prepare(`
        SELECT 1 FROM notifications
        WHERE booking_id = ? AND event_type = 'COMPLETION_INVOICE'
          AND channel = ? AND delivery_status = 'sent'
        LIMIT 1
      `).get(booking.bookingId, channel));

    const pdfBuffer = booking.estimatedPrice
      ? await buildCompletionInvoicePdf({
          bookingId: booking.bookingId,
          customerName: booking.customerName,
          customerEmail: booking.customerEmail,
          customerPhone: booking.customerPhone,
          pickupLocation: booking.pickupLocation || 'Not recorded',
          destination: booking.destination || 'Not recorded',
          pickupDate: booking.pickupDate || 'Not recorded',
          pickupTime: booking.pickupTime || 'Not recorded',
          vehicleName: booking.assignedVehicleName || booking.vehiclePreference || 'Not recorded',
          chauffeurName: `${booking.assignedDriverName || ''}${booking.assignedDriverPhone ? ` (${booking.assignedDriverPhone})` : ''}`.trim(),
          fare: booking.estimatedPrice,
          issuedOn,
          contactPhone: settings?.contact_phone || '+91 90963 373434',
          contactEmail: settings?.contact_email || process.env.ADMIN_EMAIL || '',
        })
      : null;

    const customerEmailClaimed = claimNotification({
      bookingId: booking.bookingId,
      recipientType: 'customer',
      recipientContact: booking.customerEmail,
      channel: 'email',
      eventType: 'COMPLETION_INVOICE',
      message: text,
    });
    const emailWasSent = !customerEmailClaimed && alreadySent('email');
    const emailRes = emailWasSent
      ? { status: 'sent' as const, note: 'Completion invoice was already sent by email.' }
      : settings?.email_notifications_enabled
        ? await dispatchEmail(
            booking.customerEmail,
            `Trip Completion Invoice ${booking.bookingId} | ${brand}`,
            text,
            html,
            pdfBuffer ? [{
              filename: `Nandini-Travel-Invoice-${booking.bookingId}.pdf`,
              content: pdfBuffer,
              contentType: 'application/pdf',
            }] : undefined
          )
        : { status: 'not_configured' as const, note: 'Email notifications are disabled in admin settings.' };
    if (!emailWasSent) {
      logNotification({
        bookingId: booking.bookingId,
        recipientType: 'customer',
        recipientContact: booking.customerEmail,
        channel: 'email',
        eventType: 'COMPLETION_INVOICE',
        message: text,
        deliveryStatus: emailRes.status,
        providerNote: emailRes.note,
      });
    }

    const adminEmail = process.env.ADMIN_EMAIL?.trim();
    const adminEmailClaimed = adminEmail
      ? claimNotification({
          bookingId: booking.bookingId,
          recipientType: 'admin',
          recipientContact: adminEmail,
          channel: 'email',
          eventType: 'COMPLETION_INVOICE',
          message: text,
        })
      : false;
    if (settings?.email_notifications_enabled && adminEmail && adminEmailClaimed) {
      const adminInvoiceRes = await dispatchEmail(
        adminEmail,
        `Completed Trip Invoice ${booking.bookingId} | ${brand}`,
        `${text}\n\nAdmin copy of the completion invoice.`,
        html,
        pdfBuffer ? [{
          filename: `Nandini-Travel-Invoice-${booking.bookingId}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        }] : undefined
      );
      logNotification({
        bookingId: booking.bookingId,
        recipientType: 'admin',
        recipientContact: adminEmail,
        channel: 'email',
        eventType: 'COMPLETION_INVOICE',
        message: text,
        deliveryStatus: adminInvoiceRes.status,
        providerNote: adminInvoiceRes.note,
      });
    }

    const whatsappClaimed = claimNotification({
      bookingId: booking.bookingId,
      recipientType: 'customer',
      recipientContact: booking.customerPhone,
      channel: 'whatsapp',
      eventType: 'COMPLETION_INVOICE',
      message: text,
    });
    const whatsappWasSent = !whatsappClaimed && alreadySent('whatsapp');
    const whatsappRes = whatsappWasSent
      ? { status: 'sent' as const, note: 'Completion invoice was already sent by WhatsApp.' }
      : settings?.whatsapp_notifications_enabled
        ? await dispatchWhatsApp(booking.customerPhone, text)
        : { status: 'not_configured' as const, note: 'WhatsApp notifications are disabled in admin settings.' };
    if (!whatsappWasSent) {
      logNotification({
        bookingId: booking.bookingId,
        recipientType: 'customer',
        recipientContact: booking.customerPhone,
        channel: 'whatsapp',
        eventType: 'COMPLETION_INVOICE',
        message: text,
        deliveryStatus: whatsappRes.status,
        providerNote: whatsappRes.note,
      });
    }

    logNotification({
      bookingId: booking.bookingId,
      recipientType: 'customer',
      recipientContact: booking.customerEmail,
      channel: 'in_app',
      eventType: 'COMPLETION_INVOICE',
      message: `Trip completion invoice prepared for ${booking.bookingId}.`,
      deliveryStatus: 'logged',
      providerNote: `Email: ${emailRes.status}; WhatsApp: ${whatsappRes.status}`,
    });

    return { invoiceDelivery: { email: emailRes, whatsapp: whatsappRes } };
  }

  let detail = '';
  if (booking.bookingStatus === 'Accepted' || booking.bookingStatus === 'Confirmed') {
    const extras: string[] = [];
    if (booking.assignedVehicleName) extras.push(`Vehicle: ${booking.assignedVehicleName}`);
    if (booking.assignedDriverName) extras.push(`Chauffeur: ${booking.assignedDriverName}`);
    if (booking.estimatedPrice) extras.push(`Estimated Fare: INR ${booking.estimatedPrice.toLocaleString('en-IN')}`);
    detail = extras.length ? ` (${extras.join(' | ')})` : '';
  } else if (booking.bookingStatus === 'Rejected' && booking.rejectionReason) {
    detail = ` Reason: ${booking.rejectionReason}`;
  }

  const msg = `Nandini Travel: Booking ${booking.bookingId} is now ${booking.bookingStatus}.${detail}`;

  logNotification({
    bookingId: booking.bookingId,
    recipientType: 'customer',
    recipientContact: booking.customerEmail,
    channel: 'in_app',
    eventType: `BOOKING_${booking.bookingStatus.toUpperCase().replace(/\s+/g, '_')}`,
    message: msg,
    deliveryStatus: 'logged',
    providerNote: 'Visible in Customer Dashboard',
  });

  if (settings?.email_notifications_enabled) {
    const emailRes = await dispatchEmail(
      booking.customerEmail,
      `Booking ${booking.bookingStatus} — ${booking.bookingId} | Nandini Travel`,
      msg,
      buildCustomerBookingEmail({
        customerName: booking.customerName,
        bookingId: booking.bookingId,
        pickupDate: booking.pickupDate || '',
        pickupTime: booking.pickupTime || '',
        pickupLocation: booking.pickupLocation || '',
        destination: booking.destination || '',
        customerPhone: booking.customerPhone,
        status: booking.bookingStatus,
      })
    );
    logNotification({
      bookingId: booking.bookingId,
      recipientType: 'customer',
      recipientContact: booking.customerEmail,
      channel: 'email',
      eventType: `STATUS_${booking.bookingStatus.toUpperCase()}`,
      message: msg,
      deliveryStatus: emailRes.status,
      providerNote: emailRes.note,
    });
  }

  if (settings?.sms_notifications_enabled) {
    const smsRes = await dispatchSms(booking.customerPhone, msg);
    logNotification({
      bookingId: booking.bookingId,
      recipientType: 'customer',
      recipientContact: booking.customerPhone,
      channel: 'sms',
      eventType: `STATUS_${booking.bookingStatus.toUpperCase()}`,
      message: msg,
      deliveryStatus: smsRes.status,
      providerNote: smsRes.note,
    });
  }

  if (settings?.whatsapp_notifications_enabled) {
    const waRes = await dispatchWhatsApp(booking.customerPhone, msg);
    logNotification({
      bookingId: booking.bookingId,
      recipientType: 'customer',
      recipientContact: booking.customerPhone,
      channel: 'whatsapp',
      eventType: `STATUS_${booking.bookingStatus.toUpperCase()}`,
      message: msg,
      deliveryStatus: waRes.status,
      providerNote: waRes.note,
    });
  }
}
