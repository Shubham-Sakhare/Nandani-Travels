import { MessageCircle } from 'lucide-react';
import { buildWhatsAppLink } from '../lib/api.ts';

interface FloatingWhatsAppProps {
  whatsappNumber: string;
  brandName: string;
}

export function FloatingWhatsApp({ whatsappNumber, brandName }: FloatingWhatsAppProps) {
  const url = buildWhatsAppLink(
    whatsappNumber,
    `Hello ${brandName}, I would like to enquire about booking a chauffeur-driven car.`
  );

  return (
    <>
      {/* ── MOBILE: Icon-only circle, bottom-right, always visible ── */}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="WhatsApp Enquiry"
        className="sm:hidden fixed bottom-5 right-4 z-50 w-14 h-14 rounded-full flex items-center justify-center btn-amber-pill transition-all hover:scale-110 active:scale-95"
        style={{ boxShadow: '0 6px 24px rgba(245,158,11,0.5)' }}
      >
        <MessageCircle className="w-6 h-6" style={{ color: '#111827' }} />
      </a>

      {/* ── DESKTOP: Pill with text, bottom-right, always visible ── */}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="WhatsApp Enquiry"
        className="hidden sm:inline-flex fixed bottom-6 right-6 z-50 items-center gap-2 px-5 py-3 rounded-full font-black text-sm text-[#111827] btn-amber-pill transition-all hover:-translate-y-1 hover:scale-105 active:scale-95"
        style={{ boxShadow: '0 8px 24px rgba(245,158,11,0.45)' }}
      >
        <MessageCircle style={{ width: 18, height: 18, color: '#111827' }} />
        <span>WhatsApp Enquiry</span>
      </a>
    </>
  );
}
