import { X } from 'lucide-react';
import type { LegalDocType } from './Footer.tsx';
import type { WebsiteSettings } from '../types/index.ts';

interface LegalModalProps {
  doc: LegalDocType | null;
  settings: WebsiteSettings;
  onClose: () => void;
}

export function LegalModal({ doc, settings, onClose }: LegalModalProps) {
  if (!doc) return null;

  const content: Record<LegalDocType, { title: string; sections: { h: string; p: string }[] }> = {
    privacy: {
      title: 'Privacy Policy',
      sections: [
        {
          h: '1. Information We Collect',
          p: `${settings.brandName} collects only the details required to arrange and manage your travel booking: full name, mobile number, email address, pickup and drop-off locations, schedule dates, passenger count, and any special itinerary instructions you choose to provide.`,
        },
        {
          h: '2. How Your Data Is Used',
          p: 'Your information is used strictly by our dispatch team to verify fleet availability, assign your chauffeur, share booking status updates via email, SMS, or WhatsApp, and maintain your customer booking history.',
        },
        {
          h: '3. Data Protection & Retention',
          p: `Passwords are protected with salted cryptographic hashing. We never sell or rent customer contact information to third-party marketers. For deletion or correction inquiries, contact ${settings.contactEmail}.`,
        },
        {
          h: '4. Google Maps Platform & Location Services',
          p: 'Address autocomplete and interactive route previews on this website are powered by Google Maps Platform. Your use of map and place search features is also subject to the Google Privacy Policy (https://policies.google.com/privacy).',
        },
      ],
    },
    terms: {
      title: 'Terms & Conditions',
      sections: [
        {
          h: '1. Enquiry vs. Confirmed Booking',
          p: `Submitting a booking request through ${settings.brandName} generates a unique Booking Reference ID with status "New Enquiry". A booking becomes confirmed only after our administrator reviews availability, provides fare details, and updates the status to "Accepted" or "Confirmed".`,
        },
        {
          h: '2. Tolls, Parking & State Permits',
          p: 'Unless explicitly noted as all-inclusive in your confirmed quote, highway tolls, airport parking fees, and inter-state entry taxes are settled at actuals.',
        },
        {
          h: '3. Passenger Conduct & Safety',
          p: 'All vehicles are strictly non-smoking. Seat belts must be worn in accordance with motor vehicle regulations. Chauffeurs adhere strictly to safe highway speed limits.',
        },
        {
          h: '4. Mapping & Route Estimates',
          p: 'Interactive maps, distance figures, and travel duration previews are provided via Google Maps Platform for indicative planning only. By using mapping features on this site, you agree to be bound by the Google Maps/Google Earth Additional Terms of Service (https://maps.google.com/help/terms_maps/).',
        },
      ],
    },
    cancellation: {
      title: 'Cancellation Policy',
      sections: [
        {
          h: '1. Pending & New Enquiries',
          p: 'Enquiries that have not yet been accepted or dispatched may be cancelled free of charge at any time from your Customer Dashboard or by contacting our desk.',
        },
        {
          h: '2. Accepted Bookings (24+ Hours Notice)',
          p: 'Cancellations requested at least 24 hours prior to scheduled pickup incur zero cancellation fee.',
        },
        {
          h: '3. Last-Minute Cancellations',
          p: `Cancellations requested within 6 hours of pickup or after vehicle dispatch may incur a dispatch allowance charge. For urgent schedule changes, call ${settings.contactPhone} directly.`,
        },
      ],
    },
  };

  const active = content[doc];

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="legal-modal-title">
      <div className="bg-white border border-[#E6E2D8] rounded-lg max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-6 py-5 border-b border-[#E6E2D8] flex items-center justify-between">
          <h2 id="legal-modal-title" className="font-serif-display text-2xl font-semibold text-[#111113]">
            {active.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-2 text-neutral-500 hover:text-[#111113] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto text-sm text-neutral-700 leading-relaxed">
          {active.sections.map((sec) => (
            <div key={sec.h}>
              <h3 className="font-semibold text-[#111113] mb-1.5">{sec.h}</h3>
              <p>{sec.p}</p>
            </div>
          ))}
        </div>

        <div className="px-6 py-4 bg-[#FAF9F6] border-t border-[#E6E2D8] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-semibold text-white bg-[#111113] hover:bg-neutral-800 rounded-md cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
