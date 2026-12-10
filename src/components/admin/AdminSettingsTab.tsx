import React, { useState, useEffect, useMemo } from 'react';
import { CheckCircle2, AlertCircle, XCircle, MessageCircle, ExternalLink } from 'lucide-react';
import type { IntegrationStatus, NotificationLog, WebsiteSettings } from '../../types/index.ts';
import { apiRequest, buildWhatsAppLink } from '../../lib/api.ts';

interface AdminSettingsTabProps {
  adminToken: string;
  settings: WebsiteSettings;
  integrations: IntegrationStatus;
  notifications: NotificationLog[];
  onSettingsSaved: (next: WebsiteSettings) => void;
  onToast?: (msg: string) => void;
}

type LogAudienceFilter = 'all' | 'customer' | 'admin';
type LogChannelFilter = 'all' | 'whatsapp' | 'email' | 'sms';

export function AdminSettingsTab({
  adminToken,
  settings,
  integrations,
  notifications,
  onSettingsSaved,
  onToast,
}: AdminSettingsTabProps) {
  const [form, setForm] = useState<WebsiteSettings | null>(settings);
  const currentForm = form ?? settings;
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [audienceFilter, setAudienceFilter] = useState<LogAudienceFilter>('all');
  const [channelFilter, setChannelFilter] = useState<LogChannelFilter>('all');

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  useEffect(() => {
    let active = true;
    apiRequest<{ settings: WebsiteSettings }>('/api/admin/settings', { token: adminToken })
      .then((result) => {
        if (!result?.settings) throw new Error('Admin settings response was incomplete.');
        if (active) setForm(result.settings);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load notification destinations.');
      });

    return () => {
      active = false;
    };
  }, [adminToken]);

  function updateForm<K extends keyof WebsiteSettings>(key: K, value: WebsiteSettings[K]) {
    setForm((current) => ({ ...(current ?? currentForm), [key]: value }));
  }

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (audienceFilter !== 'all' && n.recipientType !== audienceFilter) return false;
      if (channelFilter !== 'all' && n.channel !== channelFilter) return false;
      return true;
    });
  }, [notifications, audienceFilter, channelFilter]);

  const customerAutoReplyCount = useMemo(
    () => notifications.filter((n) => n.recipientType === 'customer').length,
    [notifications]
  );
  const adminAlertCount = useMemo(
    () => notifications.filter((n) => n.recipientType === 'admin').length,
    [notifications]
  );

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await apiRequest<{ settings: WebsiteSettings }>('/api/admin/settings', {
        method: 'PATCH',
        token: adminToken,
        body: currentForm,
      });
      onSettingsSaved(res.settings);
      const msg = 'Website content, WhatsApp desk number, and notification preferences saved.';
      setMessage(msg);
      onToast?.(msg);
    } catch (err: any) {
      setError(err?.message || 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  }

  const providerChecks = [
    {
      name: 'SMTP / Email Provider',
      configured: integrations.smtpConfigured,
      vars: 'SMTP_HOST, SMTP_USER, SMTP_PASSWORD',
    },
    {
      name: 'WhatsApp Business Cloud API',
      configured: integrations.whatsappConfigured,
      vars: 'WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN',
    },
    {
      name: 'SMS Gateway (Twilio / MSG91)',
      configured: integrations.smsConfigured,
      vars: 'TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER (or SMS_API_KEY)',
    },
    {
      name: 'Google OAuth Sign-In',
      configured: integrations.googleOAuthConfigured,
      vars: 'GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET',
    },
    {
      name: `External Strapi v5 CMS Bridge (${integrations.strapiUrl || 'http://localhost:1337'})`,
      configured: integrations.strapiConfigured,
      vars: 'STRAPI_API_URL, STRAPI_API_TOKEN, STRAPI_WEBHOOK_SECRET',
    },
    {
      name: 'Google Maps Platform (Maps JS, Places New, Routes)',
      configured: integrations.googleMapsConfigured || Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY),
      vars: 'VITE_GOOGLE_MAPS_API_KEY',
    },
  ];

  const whatsappTestUrl = buildWhatsAppLink(
    currentForm.adminNotificationWhatsApp || currentForm.whatsappNumber || settings.whatsappNumber,
    `Hello ${currentForm.brandName || settings.brandName}, this is a test of the admin booking alert destination.`
  );

  return (
    <div className="space-y-8">
      {/* Admin booking alert destination preview */}
      <div className="bg-[#09090B] text-white border border-[#242429] rounded-lg p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C6A15B]">
            New Booking Alert Destinations
          </p>
          <div className="flex flex-wrap gap-x-6 gap-y-1 pt-1">
            <p className="text-sm font-semibold text-white">
              WhatsApp: <span className="font-mono tabular-nums">+{currentForm.adminNotificationWhatsApp.replace(/[^\d]/g, '')}</span>
            </p>
            <p className="text-sm font-semibold text-white">
              Email: <span className="font-normal text-neutral-300">{currentForm.adminNotificationEmail}</span>
            </p>
          </div>
          <p className="text-xs text-neutral-400">
            New booking enquiry alerts go to these destinations when their notification channels are enabled below.
          </p>
        </div>
        <a
          href={whatsappTestUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Open WhatsApp Destination</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Main Website & Notification Settings Form */}
      <form onSubmit={handleSave} className="bg-white border border-[#E6E2D8] rounded-lg p-6 sm:p-8 space-y-6">
        <div>
          <h2 className="font-serif-display text-2xl font-semibold text-[#111113]">
            Homepage Content, Contact &amp; Notification Settings
          </h2>
          <p className="text-xs text-neutral-500 mt-1">
            Updates appear immediately on the public Nandini Travel website and sync with Strapi when connected.
          </p>
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {message && (
          <div className="flex items-center gap-2 p-3.5 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Brand Name</label>
            <input
              type="text"
              required
              value={currentForm.brandName}
              onChange={(e) => updateForm('brandName', e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Operating Hours</label>
            <input
              type="text"
              required
              value={currentForm.operatingHours}
              onChange={(e) => updateForm('operatingHours', e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Hero Heading</label>
            <input
              type="text"
              required
              value={currentForm.heroHeading}
              onChange={(e) => updateForm('heroHeading', e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Hero Subheading</label>
            <input
              type="text"
              required
              value={currentForm.heroSubheading}
              onChange={(e) => updateForm('heroSubheading', e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-neutral-700 mb-1">About Us Heading</label>
            <input
              type="text"
              required
              value={currentForm.aboutHeading}
              onChange={(e) => updateForm('aboutHeading', e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-neutral-700 mb-1">About Us Description</label>
            <textarea
              rows={3}
              required
              value={currentForm.aboutDescription}
              onChange={(e) => updateForm('aboutDescription', e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-[#EFECE5] grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Public Phone Number</label>
            <input
              type="text"
              required
              value={currentForm.contactPhone}
              onChange={(e) => updateForm('contactPhone', e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md tabular-nums focus:outline-none focus:border-[#8A6A2C]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Public / Website WhatsApp Number
            </label>
            <input
              type="text"
              required
              value={currentForm.whatsappNumber}
              onChange={(e) => updateForm('whatsappNumber', e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md tabular-nums focus:outline-none focus:border-[#8A6A2C]"
            />
            <p className="text-[11px] text-neutral-500 mt-1">
              Used by public website WhatsApp enquiry buttons. Admin booking alerts use the separate destination below.
            </p>
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Public Email Address</label>
            <input
              type="email"
              required
              value={currentForm.contactEmail}
              onChange={(e) => updateForm('contactEmail', e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Business Address</label>
            <input
              type="text"
              required
              value={currentForm.businessAddress}
              onChange={(e) => updateForm('businessAddress', e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-[#EFECE5] space-y-4">
          <p className="text-xs font-semibold text-neutral-700">
            Automated Notification Channels (Customer Auto-Reply &amp; Admin Alerts)
          </p>
          <p className="text-xs text-neutral-500">
            New booking enquiries alert the admin destinations below and send an auto-reply to the customer through enabled channels. When a trip is marked Completed, the customer receives a fare summary. Email and WhatsApp provider credentials must also be configured.
          </p>
          <div className="flex flex-wrap gap-6 text-sm">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={currentForm.emailNotificationsEnabled}
                onChange={(e) => updateForm('emailNotificationsEnabled', e.target.checked)}
              />
              <span>Email Notifications</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={currentForm.whatsappNotificationsEnabled}
                onChange={(e) => updateForm('whatsappNotificationsEnabled', e.target.checked)}
              />
              <span>WhatsApp Business Cloud API</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={currentForm.smsNotificationsEnabled}
                onChange={(e) => updateForm('smsNotificationsEnabled', e.target.checked)}
              />
              <span>SMS Notifications</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Admin Booking Alert WhatsApp (country code + number)
              </label>
              <input
                type="tel"
                required
                maxLength={25}
                inputMode="tel"
                value={currentForm.adminNotificationWhatsApp}
                onChange={(e) => updateForm('adminNotificationWhatsApp', e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md tabular-nums focus:outline-none focus:border-[#8A6A2C]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Admin Booking Alert Email</label>
              <input
                type="email"
                required
                value={currentForm.adminNotificationEmail}
                onChange={(e) => updateForm('adminNotificationEmail', e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md focus:outline-none focus:border-[#8A6A2C]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Admin SMS Alert Phone</label>
              <input
                type="text"
                required
                value={currentForm.adminNotificationPhone}
                onChange={(e) => updateForm('adminNotificationPhone', e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#DDD7CB] rounded-md tabular-nums focus:outline-none focus:border-[#8A6A2C]"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 text-sm font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
        >
          {saving ? 'Saving Settings...' : 'Save Website & Notification Settings'}
        </button>
      </form>

      {/* External Provider Configuration Status */}
      <div className="bg-white border border-[#E6E2D8] rounded-lg p-6 space-y-4">
        <div>
          <h3 className="font-serif-display text-2xl font-semibold text-[#111113]">
            External Provider Configuration
          </h3>
          <p className="text-xs text-neutral-500 mt-1">
            Secrets are read exclusively on the backend from environment variables. Unconfigured external providers are accurately logged as not configured rather than simulated.
          </p>
        </div>

        <div className="divide-y divide-[#EFECE5] text-sm">
          {providerChecks.map((item) => (
            <div key={item.name} className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <p className="font-semibold text-[#111113]">{item.name}</p>
                <p className="text-xs font-mono text-neutral-500">{item.vars}</p>
              </div>
              <div className="text-xs font-semibold inline-flex items-center gap-1.5">
                {item.configured ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Connected</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-neutral-500">
                    <XCircle className="w-4 h-4" />
                    <span>Not Configured</span>
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Real Notification & Auto-Reply Dispatch Audit Log */}
      <div className="bg-white border border-[#E6E2D8] rounded-lg overflow-hidden">
        <div className="px-6 pt-5 pb-4 border-b border-[#EFECE5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-serif-display text-2xl font-semibold text-[#111113]">
              Notification &amp; Auto-Reply Log
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Tracks every automated customer reply (Email, WhatsApp, SMS) and admin booking alert.
            </p>
          </div>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as LogChannelFilter)}
            aria-label="Filter by notification channel"
            className="px-3 py-1.5 text-xs font-medium bg-[#FAF9F6] border border-[#DDD7CB] rounded-md self-start sm:self-auto"
          >
            <option value="all">All Channels</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="email">Email</option>
            <option value="sms">SMS</option>
          </select>
        </div>

        {/* Segmented Audience Filter */}
        <div className="px-6 pt-2 border-b border-[#EFECE5] flex items-center gap-2 overflow-x-auto bg-[#FAF9F6]/60">
          {(
            [
              { id: 'all', label: 'All Events', count: notifications.length },
              { id: 'customer', label: 'Customer Auto-Reply', count: customerAutoReplyCount },
              { id: 'admin', label: 'Admin Alerts', count: adminAlertCount },
            ] as const
          ).map((tab) => {
            const active = audienceFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAudienceFilter(tab.id)}
                className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'border-[#C6A15B] text-[#111113]' : 'border-transparent text-neutral-500 hover:text-[#111113]'
                }`}
              >
                {tab.label} <span className="font-mono text-[11px] text-neutral-400 ml-1">{tab.count}</span>
              </button>
            );
          })}
        </div>

        {filteredNotifications.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500">
            {notifications.length === 0
              ? 'No notification events recorded yet. Submit a booking enquiry to view dispatch audit logs.'
              : 'No dispatch events match the selected audience and channel filters.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] border-b border-[#E6E2D8] text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                <tr>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Recipient</th>
                  <th className="px-4 py-3">Channel</th>
                  <th className="px-4 py-3">Delivery</th>
                  <th className="px-4 py-3">Provider Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE5]">
                {filteredNotifications.map((n) => (
                  <tr key={n.id} className="hover:bg-[#FAF9F6]/60">
                    <td className="px-4 py-3 font-mono font-semibold text-[#111113] whitespace-nowrap tabular-nums">
                      {n.bookingId || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-[#111113]">{n.recipientContact}</span>
                      <span className="text-neutral-400">
                        {' '}
                        · {n.recipientType === 'customer' ? 'Customer Auto-Reply' : 'Admin Alert'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono uppercase text-neutral-700">{n.channel}</td>
                    <td className="px-4 py-3 font-semibold whitespace-nowrap">
                      <span
                        className={
                          n.deliveryStatus === 'sent'
                            ? 'text-emerald-700'
                            : n.deliveryStatus === 'logged'
                            ? 'text-[#8A6A2C]'
                            : n.deliveryStatus === 'failed'
                            ? 'text-red-700'
                            : 'text-neutral-500'
                        }
                      >
                        {n.deliveryStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-neutral-600 max-w-md">{n.providerNote || n.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
