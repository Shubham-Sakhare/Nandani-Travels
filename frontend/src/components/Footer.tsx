import { Phone, Mail, MessageCircle } from 'lucide-react';
import type { WebsiteSettings } from '../types/index.ts';
import { buildWhatsAppLink } from '../lib/api.ts';

export type LegalDocType = 'privacy' | 'terms' | 'cancellation';

interface FooterProps {
  settings: WebsiteSettings;
  onOpenLegal: (doc: LegalDocType) => void;
  onOpenTracker: () => void;
  onOpenCustomerAuth: () => void;
  onOpenAdminPortal: () => void;
}

export function Footer({
  settings,
  onOpenLegal,
  onOpenTracker,
  onOpenCustomerAuth,
  onOpenAdminPortal,
}: FooterProps) {
  return (
    <footer className="bg-white border-t border-slate-100 text-slate-600">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-10">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-6">
          {/* Left Brand */}
          <div className="text-center lg:text-left">
            <p className="text-lg font-extrabold tracking-tight text-[#111827]">
              {settings.brandName}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              &copy; {new Date().getFullYear()} {settings.brandName}. All rights reserved.
            </p>
          </div>

          {/* Center Clean Single-Line Navigation */}
          <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-semibold text-slate-500">
            <a href="#vehicles" className="hover:text-[#111827] transition-colors">
              Our Fleet
            </a>
            <a href="#services" className="hover:text-[#111827] transition-colors">
              Services
            </a>
            <button
              type="button"
              onClick={onOpenTracker}
              className="hover:text-[#111827] transition-colors cursor-pointer"
            >
              Track Booking
            </button>
            <button
              type="button"
              onClick={onOpenCustomerAuth}
              className="hover:text-[#111827] transition-colors cursor-pointer"
            >
              Customer Portal
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="hover:text-[#111827] transition-colors cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="hover:text-[#111827] transition-colors cursor-pointer"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={onOpenAdminPortal}
              className="text-[#D97706] hover:text-[#B45309] transition-colors cursor-pointer"
            >
              Admin Login
            </button>
          </nav>

          {/* Right Crisp Circular Icon Links */}
          <div className="flex items-center gap-2.5">
            <a
              href={`tel:${settings.contactPhone.replace(/\s+/g, '')}`}
              title={`Call ${settings.contactPhone}`}
              aria-label="Call Nandini Travel"
              className="w-9 h-9 rounded-full bg-white border border-slate-200/80 shadow-xs hover:border-[#F59E0B] hover:text-[#D97706] inline-flex items-center justify-center transition-colors"
            >
              <Phone className="w-4 h-4" />
            </a>
            <a
              href={buildWhatsAppLink(settings.whatsappNumber, `Hello ${settings.brandName}, I would like to book a vehicle.`)}
              target="_blank"
              rel="noopener noreferrer"
              title="WhatsApp Concierge"
              aria-label="WhatsApp Concierge"
              className="w-9 h-9 rounded-full bg-white border border-slate-200/80 shadow-xs hover:border-emerald-500 hover:text-emerald-600 inline-flex items-center justify-center transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
            </a>
            <a
              href={`mailto:${settings.contactEmail}`}
              title={`Email ${settings.contactEmail}`}
              aria-label="Email Nandini Travel"
              className="w-9 h-9 rounded-full bg-white border border-slate-200/80 shadow-xs hover:border-[#F59E0B] hover:text-[#D97706] inline-flex items-center justify-center transition-colors"
            >
              <Mail className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Bottom bar: website link + VTechEasy credit */}
        <div className="mt-6 pt-5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          <a
            href="https://nandani-travels.onrender.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-slate-400 hover:text-[#D97706] transition-colors"
          >
            🌐 nandinitravels.com
          </a>
          <a
            href="https://vtecheasy.great-site.net/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-slate-400 hover:text-[#111827] transition-colors"
          >
            Developed by <span className="font-bold text-[#D97706]">VTechEasy</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
