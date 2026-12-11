import { CheckCircle2, Clock, XCircle, Car, Flag, AlertCircle, Sparkles } from 'lucide-react';
import type { BookingStatus } from '../types/index.ts';

export function StatusText({ status }: { status: BookingStatus }) {
  const styles: Record<BookingStatus, { color: string; icon: typeof Clock }> = {
    'New Enquiry': { color: 'text-[#8A6A2C]', icon: Sparkles },
    Pending: { color: 'text-amber-700', icon: Clock },
    Accepted: { color: 'text-emerald-700', icon: CheckCircle2 },
    Confirmed: { color: 'text-emerald-800', icon: CheckCircle2 },
    'In Progress': { color: 'text-sky-700', icon: Car },
    Completed: { color: 'text-neutral-700', icon: Flag },
    Rejected: { color: 'text-red-700', icon: XCircle },
    Cancelled: { color: 'text-neutral-500', icon: AlertCircle },
  };

  const config = styles[status] || { color: 'text-neutral-700', icon: Clock };
  const Icon = config.icon;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide whitespace-nowrap ${config.color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}
