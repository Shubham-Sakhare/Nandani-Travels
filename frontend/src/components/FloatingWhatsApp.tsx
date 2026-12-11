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
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="WhatsApp Enquiry"
      className="fixed bottom-5 right-5 z-40 hidden sm:inline-flex items-center gap-2.5 px-4 py-3 bg-[#10B981] hover:bg-[#059669] text-white rounded-full shadow-[0_14px_30px_-8px_rgba(16,185,129,0.55)] transition-all duration-150 hover:-translate-y-0.5"
    >
      <MessageCircle className="w-4 h-4 text-white" />
      <span className="text-xs font-bold tracking-wide hidden sm:inline whitespace-nowrap">WhatsApp Enquiry</span>
    </a>
  );
}
