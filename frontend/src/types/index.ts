export type BookingStatus =
  | 'New Enquiry'
  | 'Pending'
  | 'Accepted'
  | 'Rejected'
  | 'Confirmed'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled';

export type JourneyType = 'One Way' | 'Round Trip' | 'Local' | 'Outstation';

export const BOOKING_STATUSES: BookingStatus[] = [
  'New Enquiry',
  'Pending',
  'Accepted',
  'Rejected',
  'Confirmed',
  'In Progress',
  'Completed',
  'Cancelled',
];

export const JOURNEY_TYPES: JourneyType[] = [
  'One Way',
  'Round Trip',
  'Local',
  'Outstation',
];

export interface VehicleCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
}

export interface Vehicle {
  id: number;
  name: string;
  categoryId: number;
  categoryName: string;
  model: string;
  seatingCapacity: number;
  luggageCapacity: number;
  transmission: string;
  fuelType: string;
  ratePerKm: number;
  baseFare: number;
  ratePerKmAc: number | null;
  ratePerKmNonAc: number | null;
  driverBetta: number | null;
  imageUrl: string;
  features: string;
  isAvailable: boolean;
  featured: boolean;
}

export interface Driver {
  id: number;
  fullName: string;
  phone: string;
  licenseNumber: string;
  experienceYears: number;
  languages: string;
  status: 'Available' | 'On Trip' | 'Off Duty';
}

export interface CustomerUser {
  id: number;
  fullName: string;
  username: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
  authProvider: 'local' | 'google';
  address?: string;
  city?: string;
  isActive: boolean;
  createdAt: string;
  bookingCount?: number;
}

export interface Booking {
  id: number;
  bookingId: string;
  customerId: number | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  pickupLocation: string;
  destination: string;
  journeyType: JourneyType;
  pickupDate: string;
  pickupTime: string;
  returnDate: string | null;
  passengers: number;
  vehiclePreference: string;
  assignedVehicleId: number | null;
  assignedVehicleName: string | null;
  assignedDriverId: number | null;
  assignedDriverName: string | null;
  assignedDriverPhone: string | null;
  estimatedPrice: number | null;
  distanceKm?: number | null;
  durationText?: string | null;
  additionalRequirements: string | null;
  bookingStatus: BookingStatus;
  adminNotes: string | null;
  rejectionReason: string | null;
  remindersStopped?: boolean;
  remindersStoppedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ReminderStageMinutes = 60 | 30 | 15 | 5;
export type ReminderStatus = 'scheduled' | 'sent' | 'snoozed' | 'stopped' | 'skipped';
export type ReminderChoice = 'remind_later' | 'dont_remind';

export interface BookingReminderStage {
  id: number;
  bookingRowId: number;
  bookingId: string;
  stageMinutes: ReminderStageMinutes;
  scheduledFor: string;
  status: ReminderStatus;
  sentAt: string | null;
  respondedAt: string | null;
  responseChoice: ReminderChoice | null;
  whatsappDelivery: string | null;
  providerNote: string | null;
}

export interface BookingReminderGroup {
  bookingRowId: number;
  bookingId: string;
  customerName: string;
  customerPhone: string;
  pickupLocation: string;
  destination: string;
  pickupDate: string;
  pickupTime: string;
  vehicleLabel: string;
  assignedDriverName: string | null;
  bookingStatus: BookingStatus;
  remindersStopped: boolean;
  remindersStoppedAt: string | null;
  pickupIso: string | null;
  minutesUntilPickup: number | null;
  stages: BookingReminderStage[];
  activeAwaitingStage: BookingReminderStage | null;
  whatsappReminderUrl: string;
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
  customerAutoReply?: {
    email: ChannelDeliveryStatus;
    whatsapp: ChannelDeliveryStatus;
    sms: ChannelDeliveryStatus;
    messageText: string;
  };
}

export interface StrapiSyncLog {
  id: number;
  direction: 'push_to_strapi' | 'pull_from_strapi' | 'webhook_from_strapi';
  entityType: string;
  status: 'synced' | 'skipped' | 'failed';
  detail: string;
  createdAt: string;
}

export interface Testimonial {
  id: number;
  customerName: string;
  roleOrCompany: string;
  tripRoute: string;
  rating: number;
  quote: string;
  isPublished: boolean;
  createdAt: string;
}

export interface ContactEnquiry {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: 'New' | 'Reviewed' | 'Resolved';
  createdAt: string;
}

export interface NotificationLog {
  id: number;
  bookingId: string | null;
  recipientType: 'customer' | 'admin';
  recipientContact: string;
  channel: 'email' | 'sms' | 'whatsapp' | 'in_app';
  eventType: string;
  message: string;
  deliveryStatus: 'sent' | 'logged' | 'not_configured' | 'failed';
  providerNote: string | null;
  createdAt: string;
}

export interface WebsiteSettings {
  brandName: string;
  heroHeading: string;
  heroSubheading: string;
  aboutHeading: string;
  aboutDescription: string;
  contactPhone: string;
  whatsappNumber: string;
  contactEmail: string;
  businessAddress: string;
  operatingHours: string;
  emailNotificationsEnabled: boolean;
  smsNotificationsEnabled: boolean;
  whatsappNotificationsEnabled: boolean;
  adminNotificationWhatsApp: string;
  adminNotificationEmail: string;
  adminNotificationPhone: string;
}

export interface IntegrationStatus {
  strapiConfigured: boolean;
  strapiUrl: string;
  googleOAuthConfigured: boolean;
  whatsappConfigured: boolean;
  smtpConfigured: boolean;
  smsConfigured: boolean;
  googleMapsConfigured: boolean;
}

export interface AdminStats {
  totalEnquiries: number;
  todaysEnquiries: number;
  pendingEnquiries: number;
  acceptedBookings: number;
  rejectedBookings: number;
  completedTrips: number;
  totalCustomers: number;
  completedRevenue: number;
  availableFleet: number;
}
