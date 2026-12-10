import { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeftRight,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Server,
  Webhook,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { StrapiSyncLog } from '../../types/index.ts';

interface StrapiHealth {
  strapiUrl: string;
  tokenConfigured: boolean;
  reachable: boolean;
  message: string;
}

interface SyncResult {
  ok: boolean;
  strapiUrl: string;
  pulledBookings: number;
  pushedBookings: number;
  pushedVehicles: number;
  message: string;
}

interface AdminStrapiSyncTabProps {
  adminToken: string;
  onSyncComplete: () => Promise<void>;
}

export function AdminStrapiSyncTab({ adminToken, onSyncComplete }: AdminStrapiSyncTabProps) {
  const [health, setHealth] = useState<StrapiHealth | null>(null);
  const [logs, setLogs] = useState<StrapiSyncLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const webhookUrl = `${window.location.origin}/api/strapi/webhook`;

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ health: StrapiHealth; logs: StrapiSyncLog[] }>(
        '/api/admin/strapi/status',
        { token: adminToken }
      );
      setHealth(res.health);
      setLogs(res.logs);
    } finally {
      setLoading(false);
    }
  }, [adminToken]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  async function handleRunSync() {
    setSyncing(true);
    setSyncBanner(null);
    try {
      const res = await apiRequest<{ result: SyncResult; logs: StrapiSyncLog[] }>(
        '/api/admin/strapi/sync',
        {
          method: 'POST',
          token: adminToken,
        }
      );
      setLogs(res.logs);
      setSyncBanner({ ok: res.result.ok, text: res.result.message });
      await onSyncComplete();
      await loadStatus();
    } catch (err: any) {
      setSyncBanner({ ok: false, text: err?.message || 'Two-way sync request failed.' });
    } finally {
      setSyncing(false);
    }
  }

  async function copyWebhook() {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in some iframe contexts
    }
  }

  return (
    <div className="space-y-8">
      {/* Connection & Control Header */}
      <div className="bg-white border border-[#E6E2D8] rounded-lg p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 pb-6 border-b border-[#EFECE5]">
          <div className="space-y-1">
            <p className="text-xs font-semibold tracking-[0.16em] text-[#8A6A2C]">
              Bidirectional CMS Bridge
            </p>
            <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-[#111113]">
              Frontend Admin &harr; Strapi v5 Sync
            </h2>
            <p className="text-sm text-neutral-600 max-w-2xl">
              Every booking, vehicle, category, chauffeur, testimonial, and website setting updated here pushes automatically to Strapi. Changes made inside Strapi sync back via Webhook or manual Pull &amp; Push.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadStatus()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#111113] border border-[#DDD7CB] hover:border-[#111113] rounded-md cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Check Status</span>
            </button>
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleRunSync()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] disabled:opacity-60 rounded-md cursor-pointer"
            >
              <ArrowLeftRight className={`w-4 h-4 ${syncing ? 'animate-pulse' : ''}`} />
              <span>{syncing ? 'Syncing with Strapi...' : 'Sync Now (Push & Pull)'}</span>
            </button>
          </div>
        </div>

        {syncBanner && (
          <div
            className={`p-4 rounded-md border text-xs flex items-start gap-2.5 ${
              syncBanner.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            {syncBanner.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            )}
            <span>{syncBanner.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Active Strapi Endpoint */}
          <div className="p-5 bg-[#FAF9F6] border border-[#E6E2D8] rounded-md space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#111113]">
                <Server className="w-4 h-4 text-[#8A6A2C]" />
                <span>Active Strapi Endpoint (STRAPI_API_URL)</span>
              </div>
              {health?.reachable ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Reachable</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-600">
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Local / Waiting</span>
                </span>
              )}
            </div>
            <p className="font-mono text-sm text-[#111113] bg-white border border-[#DDD7CB] rounded px-3 py-2 break-all">
              {health?.strapiUrl || 'http://localhost:1337'}
            </p>
            <p className="text-xs text-neutral-600 leading-relaxed">
              {health?.message ||
                'Defaulting to local Strapi at http://localhost:1337. Replace STRAPI_API_URL & STRAPI_API_TOKEN in environment secrets when your live Strapi server is ready.'}
            </p>
          </div>

          {/* Incoming Strapi -> Frontend Webhook */}
          <div className="p-5 bg-[#FAF9F6] border border-[#E6E2D8] rounded-md space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#111113]">
                <Webhook className="w-4 h-4 text-[#8A6A2C]" />
                <span>Strapi &rarr; Admin Webhook Endpoint</span>
              </div>
              <button
                type="button"
                onClick={() => void copyWebhook()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#8A6A2C] hover:underline cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy URL'}</span>
              </button>
            </div>
            <p className="font-mono text-xs text-[#111113] bg-white border border-[#DDD7CB] rounded px-3 py-2 break-all">
              {webhookUrl}
            </p>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Add this URL in Strapi Admin &rarr; Settings &rarr; Webhooks (events: <code className="font-mono">entry.create</code>, <code className="font-mono">entry.update</code>, <code className="font-mono">entry.delete</code>) with header <code className="font-mono">x-strapi-webhook-secret</code>.
            </p>
          </div>
        </div>
      </div>

      {/* Sync Audit Table */}
      <div className="bg-white border border-[#E6E2D8] rounded-lg p-6 space-y-4">
        <h3 className="font-serif-display text-2xl font-semibold text-[#111113]">
          Two-Way Strapi Sync Log
        </h3>

        {logs.length === 0 ? (
          <p className="text-sm text-neutral-500">
            No Strapi sync events logged yet. Create a booking, edit fleet data, or click &ldquo;Sync Now&rdquo; to inspect push and pull activity.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] border-b border-[#E6E2D8] text-neutral-600">
                <tr>
                  <th className="px-3.5 py-2.5">Direction</th>
                  <th className="px-3.5 py-2.5">Collection</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5">Detail</th>
                  <th className="px-3.5 py-2.5 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE5]">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-3.5 py-3 font-mono text-[#111113] whitespace-nowrap">
                      {log.direction === 'push_to_strapi'
                        ? 'Admin -> Strapi'
                        : log.direction === 'pull_from_strapi'
                        ? 'Strapi -> Admin (Pull)'
                        : 'Strapi -> Admin (Webhook)'}
                    </td>
                    <td className="px-3.5 py-3 font-mono text-neutral-700">{log.entityType}</td>
                    <td className="px-3.5 py-3 font-semibold">
                      <span
                        className={
                          log.status === 'synced'
                            ? 'text-emerald-700'
                            : log.status === 'skipped'
                            ? 'text-[#8A6A2C]'
                            : 'text-red-700'
                        }
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 text-neutral-600 max-w-md">{log.detail}</td>
                    <td className="px-3.5 py-3 text-right font-mono text-neutral-500 whitespace-nowrap tabular-nums">
                      {log.createdAt}
                    </td>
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
