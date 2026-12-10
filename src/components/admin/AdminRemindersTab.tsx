import { useState } from 'react';
import {
  Bell,
  BellOff,
  Clock,
  MessageCircle,
  RotateCcw,
  Send,
  CheckCircle2,
  ExternalLink,
  Copy,
  Check,
} from 'lucide-react';
import type {
  BookingReminderGroup,
  ReminderChoice,
  ReminderStageMinutes,
  WebsiteSettings,
} from '../../types/index.ts';
import { apiRequest } from '../../lib/api.ts';
import { StatusText } from '../StatusText.tsx';

interface AdminRemindersTabProps {
  adminToken: string;
  settings: WebsiteSettings;
  reminders: BookingReminderGroup[];
  whatsappConfigured: boolean;
  onRemindersUpdated: (next: BookingReminderGroup[], message?: string) => void;
}

const STAGE_LIST: ReminderStageMinutes[] = [60, 30, 15, 5];

function stageShort(min: ReminderStageMinutes): string {
  return min === 60 ? '1 hr' : `${min} min`;
}

function formatCountdown(minutesUntilPickup: number | null): string {
  if (minutesUntilPickup === null) return 'Schedule unparsed';
  if (minutesUntilPickup < 0) return `Started ${Math.abs(minutesUntilPickup)}m ago`;
  if (minutesUntilPickup < 60) return `In ${minutesUntilPickup} min`;
  const hrs = Math.floor(minutesUntilPickup / 60);
  const mins = minutesUntilPickup % 60;
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    const remHrs = hrs % 24;
    return `In ${days}d ${remHrs}h`;
  }
  return mins > 0 ? `In ${hrs}h ${mins}m` : `In ${hrs}h`;
}

function stageStatusLabel(status: string): { label: string; className: string } {
  switch (status) {
    case 'sent':
      return { label: 'Sent · Awaiting Choice', className: 'text-[#8A6A2C] font-semibold' };
    case 'snoozed':
      return { label: 'Remind Later', className: 'text-sky-700 font-semibold' };
    case 'stopped':
      return { label: 'Stopped', className: 'text-emerald-700 font-semibold' };
    case 'skipped':
      return { label: 'Passed', className: 'text-neutral-400' };
    default:
      return { label: 'Scheduled', className: 'text-neutral-700' };
  }
}

export function AdminRemindersTab({
  adminToken,
  settings,
  reminders,
  whatsappConfigured,
  onRemindersUpdated,
}: AdminRemindersTabProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [testStages, setTestStages] = useState<Record<number, ReminderStageMinutes>>({});
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const webhookUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/webhooks/whatsapp` : '/api/webhooks/whatsapp';

  async function handleRespond(
    bookingRowId: number,
    choice: ReminderChoice,
    stageMinutes?: ReminderStageMinutes
  ) {
    const key = `${bookingRowId}-${choice}`;
    setBusyKey(key);
    try {
      const res = await apiRequest<{ reminders: BookingReminderGroup[]; summary: string }>(
        `/api/admin/reminders/${bookingRowId}/respond`,
        {
          method: 'POST',
          token: adminToken,
          body: { choice, stageMinutes },
        }
      );
      onRemindersUpdated(res.reminders, res.summary);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleTriggerNow(bookingRowId: number, stageMinutes: ReminderStageMinutes) {
    const key = `${bookingRowId}-trigger`;
    setBusyKey(key);
    try {
      const res = await apiRequest<{
        reminders: BookingReminderGroup[];
        note: string;
        status: string;
      }>(`/api/admin/reminders/${bookingRowId}/trigger`, {
        method: 'POST',
        token: adminToken,
        body: { stageMinutes },
      });
      onRemindersUpdated(
        res.reminders,
        `Triggered ${stageShort(stageMinutes)} reminder (${res.status === 'sent' ? 'Sent on WhatsApp' : 'Logged & Ready on WhatsApp'}).`
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleResume(bookingRowId: number) {
    const key = `${bookingRowId}-resume`;
    setBusyKey(key);
    try {
      const res = await apiRequest<{ reminders: BookingReminderGroup[]; summary: string }>(
        `/api/admin/reminders/${bookingRowId}/resume`,
        {
          method: 'POST',
          token: adminToken,
        }
      );
      onRemindersUpdated(res.reminders, res.summary);
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Rule & Schedule Overview Banner */}
      <div className="bg-[#09090B] text-white border border-[#242429] rounded-lg p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C6A15B]">
              Automated WhatsApp Pickup Reminders
            </p>
            <h2 className="font-serif-display text-2xl sm:text-3xl font-semibold text-white">
              4-Stage Escalation: 1 hr · 30 min · 15 min · 5 min
            </h2>
            <p className="text-xs text-neutral-300 max-w-2xl leading-relaxed">
              Before every active booking pickup, WhatsApp reminders go to{' '}
              <span className="font-mono text-[#E5C989] tabular-nums">
                +{settings.whatsappNumber.replace(/[^\d]/g, '')}
              </span>{' '}
              with two buttons: <strong>Remind Me Later</strong> (keeps the next checkpoint scheduled) and{' '}
              <strong>Don&apos;t Remind Me</strong> (stops all remaining alerts immediately).
            </p>
          </div>

          <div className="text-xs shrink-0 space-y-1 bg-[#121215] border border-[#242429] rounded-md px-4 py-3">
            <p className="text-neutral-400">WhatsApp Cloud API</p>
            <p className={whatsappConfigured ? 'text-emerald-400 font-semibold' : 'text-[#C6A15B] font-semibold'}>
              {whatsappConfigured ? 'Connected (Auto Interactive Buttons)' : 'Manual 1-Click + Admin Console Active'}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-[#242429] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-neutral-400 min-w-0">
            <span className="shrink-0">WhatsApp Reply Webhook:</span>
            <code className="font-mono text-neutral-200 truncate">{webhookUrl}</code>
          </div>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(webhookUrl);
                setCopiedWebhook(true);
                window.setTimeout(() => setCopiedWebhook(false), 2000);
              } catch {
                // ignore clipboard failure
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-200 border border-[#32323A] hover:border-[#C6A15B] rounded cursor-pointer self-start sm:self-auto whitespace-nowrap"
          >
            {copiedWebhook ? <Check className="w-3.5 h-3.5 text-[#C6A15B]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedWebhook ? 'Copied URL' : 'Copy Webhook URL'}</span>
          </button>
        </div>
      </div>

      {/* Active Booking Reminder Schedules */}
      {reminders.length === 0 ? (
        <div className="bg-white border border-[#E6E2D8] rounded-lg p-12 text-center space-y-2">
          <Bell className="w-7 h-7 text-[#C6A15B] mx-auto" />
          <p className="font-serif-display text-2xl font-semibold text-[#111113]">
            No Active Pickup Reminders
          </p>
          <p className="text-sm text-neutral-500 max-w-md mx-auto">
            As soon as a customer submits a car booking, 1 hr, 30 min, 15 min, and 5 min WhatsApp reminders are scheduled automatically here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reminders.map((group) => {
            const selectedTestStage =
              testStages[group.bookingRowId] ||
              group.activeAwaitingStage?.stageMinutes ||
              group.stages.find((s) => s.status === 'scheduled')?.stageMinutes ||
              60;

            return (
              <div
                key={group.bookingRowId}
                className={`bg-white border rounded-lg overflow-hidden ${
                  group.activeAwaitingStage ? 'border-[#C6A15B]' : 'border-[#E6E2D8]'
                }`}
              >
                {/* Header Row */}
                <div className="px-5 py-4 border-b border-[#EFECE5] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                      <span className="font-mono font-semibold text-[#111113] tabular-nums">
                        {group.bookingId}
                      </span>
                      <span className="text-neutral-300" aria-hidden="true">·</span>
                      <StatusText status={group.bookingStatus} />
                      <span className="text-neutral-300" aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono text-neutral-600 tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-[#8A6A2C]" />
                        <span>{formatCountdown(group.minutesUntilPickup)}</span>
                      </span>
                    </div>
                    <p className="text-sm sm:text-base font-semibold text-[#111113]">
                      {group.customerName} ({group.customerPhone}) — {group.pickupLocation} &rarr; {group.destination}
                    </p>
                    <p className="text-xs text-neutral-500 tabular-nums">
                      Pickup: <strong className="text-[#111113]">{group.pickupDate} at {group.pickupTime}</strong> ·{' '}
                      {group.vehicleLabel}
                      {group.assignedDriverName ? ` · Chauffeur: ${group.assignedDriverName}` : ''}
                    </p>
                  </div>

                  {/* Direct 2-Option Admin Response Controls */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {group.remindersStopped ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 mr-1">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Don&apos;t Remind Me Active (All Stopped)</span>
                        </span>
                        <button
                          type="button"
                          disabled={busyKey === `${group.bookingRowId}-resume`}
                          onClick={() => void handleResume(group.bookingRowId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 border border-[#DDD7CB] hover:border-[#111113] rounded-md cursor-pointer whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Resume Alerts</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={busyKey === `${group.bookingRowId}-remind_later`}
                          onClick={() =>
                            void handleRespond(
                              group.bookingRowId,
                              'remind_later',
                              group.activeAwaitingStage?.stageMinutes || selectedTestStage
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#111113] bg-[#FAF9F6] border border-[#DDD7CB] hover:border-[#111113] rounded-md transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          <Clock className="w-3.5 h-3.5 text-[#8A6A2C]" />
                          <span>Remind Me Later</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `${group.bookingRowId}-dont_remind`}
                          onClick={() =>
                            void handleRespond(
                              group.bookingRowId,
                              'dont_remind',
                              group.activeAwaitingStage?.stageMinutes || selectedTestStage
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#09090B] bg-[#C6A15B] hover:bg-[#D5B26E] rounded-md transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          <BellOff className="w-3.5 h-3.5" />
                          <span>Don&apos;t Remind Me</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* 4-Stage Checkpoint Timeline (1 hr · 30 min · 15 min · 5 min) */}
                <div className="px-5 py-4 grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#FAF9F6]/60">
                  {STAGE_LIST.map((stageMin) => {
                    const row = group.stages.find((s) => s.stageMinutes === stageMin);
                    const meta = stageStatusLabel(row?.status || 'scheduled');
                    const isActiveAlert = row?.status === 'sent' && !group.remindersStopped;
                    return (
                      <div
                        key={stageMin}
                        className={`p-3 rounded-md border bg-white ${
                          isActiveAlert ? 'border-[#C6A15B]' : 'border-[#EFECE5]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-[#111113] tabular-nums">
                            {stageShort(stageMin)} before
                          </span>
                          {isActiveAlert && <Bell className="w-3.5 h-3.5 text-[#8A6A2C]" />}
                        </div>
                        <p className={`text-[11px] mt-1 ${meta.className}`}>{meta.label}</p>
                        {row?.respondedAt && row.responseChoice && (
                          <p className="text-[10px] text-neutral-400 mt-0.5">
                            {row.responseChoice === 'dont_remind' ? 'Stopped by Admin' : 'Snoozed to next'}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* WhatsApp Send & Stage Test Footer */}
                <div className="px-5 py-3 bg-white border-t border-[#EFECE5] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-neutral-500">Test / Fire stage:</span>
                    <select
                      value={selectedTestStage}
                      onChange={(e) =>
                        setTestStages((prev) => ({
                          ...prev,
                          [group.bookingRowId]: Number(e.target.value) as ReminderStageMinutes,
                        }))
                      }
                      aria-label="Select reminder checkpoint stage"
                      className="px-2.5 py-1 text-xs bg-[#FAF9F6] border border-[#DDD7CB] rounded font-mono"
                    >
                      <option value={60}>1 hr (60m)</option>
                      <option value={30}>30 min</option>
                      <option value={15}>15 min</option>
                      <option value={5}>5 min</option>
                    </select>
                    <button
                      type="button"
                      disabled={busyKey === `${group.bookingRowId}-trigger`}
                      onClick={() => void handleTriggerNow(group.bookingRowId, selectedTestStage)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-[#111113] hover:bg-neutral-800 rounded cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3 h-3 text-[#C6A15B]" />
                      <span>Send Reminder Now</span>
                    </button>
                  </div>

                  <a
                    href={group.whatsappReminderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:underline whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Open WhatsApp Reminder (+{settings.whatsappNumber.replace(/[^\d]/g, '')})</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
