import type { Core } from '@strapi/strapi';

const categories = [
  ['Sedan', 'sedan', 'Refined four-door sedans tailored for business travel and airport transfers.', 1],
  ['SUV', 'suv', 'Commanding all-terrain SUVs built for executive highway comfort and presence.', 2],
  ['Innova', 'innova', 'Reliable multi-purpose vehicles engineered for smooth intercity family tours.', 3],
  ['Innova Crysta', 'innova-crysta', 'Captain-seat premium MPVs offering generous legroom and luggage space.', 4],
  ['Tempo Traveller', 'tempo-traveller', 'Spacious luxury group coaches ideal for corporate delegations and family retreats.', 5],
  ['Luxury Cars', 'luxury-cars', 'Flagship luxury limousines for VIP transfers, weddings, and diplomacy.', 6],
] as const;

export default {
  /**
   * An asynchronous register function that runs before
   * your application is initialized.
   *
   * This gives you an opportunity to extend code.
   */
  register(/* { strapi }: { strapi: Core.Strapi } */) {},

  /**
   * An asynchronous bootstrap function that runs before
   * your application gets started.
   *
   * This gives you an opportunity to set up your data model,
   * run jobs, or perform some special logic.
   */
  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    const settings = strapi.documents('api::website-setting.website-setting');
    if (!(await settings.findFirst())) {
      await settings.create({ data: {
        brandName: 'NANDINI TRAVEL', heroHeading: 'Your Journey, Our Responsibility',
        heroSubheading: 'Book your perfect ride with Nandini Travel.', contactPhone: '+91 90963 37434',
        whatsappNumber: '919096337434', contactEmail: 'concierge@nandinitravel.com',
        businessAddress: 'Suite 402, Meridian Business Plaza, Bandra Kurla Complex, Mumbai 400051',
      } });
    }

    const categoryDocuments = strapi.documents('api::vehicle-category.vehicle-category');
    for (const [name, slug, description, sortOrder] of categories) {
      if (!(await categoryDocuments.findFirst({ filters: { slug } }))) {
        await categoryDocuments.create({ data: { name, slug, description, sortOrder } });
      }
    }

    const vehicles = strapi.documents('api::vehicle.vehicle');
    const fleet = [
      ['Executive Sedan', 'Honda City / Skoda Slavia', 4, 3, 16, 2200, '/src/assets/images/fleet_sedan_1796588332554.jpg', 'Dual-Zone Climate, Bottled Water, Leather Upholstery, Wi-Fi Hotspot'],
      ['Signature SUV', 'Toyota Fortuner Legender', 6, 4, 26, 4200, '/src/assets/images/fleet_suv_1796588334478.jpg', 'All-Terrain Suspension, Privacy Glass, Plush Leather Cabin, USB-C Charging'],
      ['Innova Touring', 'Toyota Innova Touring Edition', 7, 4, 19, 2800, '/src/assets/images/fleet_innova_crysta_1796588334419.jpg', 'Rear AC Vents, Reclining Bench Seats, Highway Stability, First-Aid Kit'],
      ['Innova Crysta Captain', 'Toyota Innova Crysta ZX', 6, 5, 22, 3400, '/src/assets/images/fleet_innova_crysta_1796588334419.jpg', 'Captain Lounge Seats, Ambient Cabin Lighting, Flight Tracking, Chauffeur Attire'],
      ['Luxury Tempo Traveller', 'Force Urbania / Executive Coach', 12, 10, 32, 5800, '/src/assets/images/fleet_tempo_traveller_1796588335434.jpg', '12 Maharaja Recliners, Panoramic Windows, Individual Reading Lamps, PA System'],
      ['Flagship Luxury Limousine', 'Mercedes-Benz S-Class / E-Class LWB', 3, 3, 65, 11500, '/src/assets/images/fleet_luxury_car_1796588336005.jpg', 'Executive Rear Lounge, Acoustic Glass, Complimentary Refreshments, VIP Meet & Greet'],
    ] as const;
    for (const [name, model, seatingCapacity, luggageCapacity, ratePerKm, baseFare, imageUrl, features] of fleet) {
      if (!(await vehicles.findFirst({ filters: { name } }))) await vehicles.create({ data: { name, model, seatingCapacity, luggageCapacity, ratePerKm, baseFare, imageUrl, features, isAvailable: true } });
    }

    const drivers = strapi.documents('api::driver.driver');
    for (const [fullName, phone, licenseNumber, experienceYears, languages] of [
      ['Rajesh Deshmukh', '+91 98201 44210', 'MH01-2014-0084921', 12, 'English, Hindi, Marathi'],
      ['Vikram Singh Rathore', '+91 98201 44218', 'MH02-2016-0039104', 10, 'English, Hindi'],
      ['Arvind Nair', '+91 98201 44225', 'MH01-2015-0072819', 11, 'English, Hindi, Malayalam'],
      ['Suresh Patil', '+91 98201 44239', 'MH04-2018-0051640', 8, 'English, Hindi, Marathi'],
    ] as const) if (!(await drivers.findFirst({ filters: { licenseNumber } }))) await drivers.create({ data: { fullName, phone, licenseNumber, experienceYears, languages, status: 'Available' } });

    const testimonials = strapi.documents('api::testimonial.testimonial');
    const review = { customerName: 'Ananya Kulkarni', roleOrCompany: 'VP of Operations, Meridian FinTech', tripRoute: 'Mumbai Airport to Pune Executive Round Trip', rating: 5, quote: 'Our visiting board directors needed coordinated transfers across two days. Nandini Travel tracked every flight and confirmed every vehicle ahead of schedule.', isPublished: true };
    if (!(await testimonials.findFirst({ filters: { customerName: review.customerName } }))) await testimonials.create({ data: review });
  },
};
