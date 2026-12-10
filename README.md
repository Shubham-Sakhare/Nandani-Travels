# Nandini Travel

Nandini Travel is a full-stack chauffeur booking and dispatch platform built with React, Vite, Express, SQLite, and Gmail SMTP.

## Features

- Public vehicle fleet and booking enquiries
- Customer registration, login, dashboard, and booking tracking
- Admin booking management and fleet assignment
- Customer and admin email notifications
- Branded HTML email templates
- PDF completion invoices with controlled download access
- WhatsApp, SMS, reminders, Google Maps, and Strapi integrations

## Requirements

- Node.js 20 or newer
- npm

## Local Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy the environment template:

   ```bash
   copy .env.example .env
   ```

   On Linux/macOS:

   ```bash
   cp .env.example .env
   ```

3. Configure the required values in `.env`. Never commit real secrets.

4. Start the development server:

   ```bash
   npm run dev
   ```

5. Open `http://localhost:3000`.

## Scripts

- `npm run dev` - start the Express and Vite development server
- `npm run build` - create the production client build
- `npm run lint` - run TypeScript validation
- `npm run preview` - preview the Vite production build

## Environment

Use `.env.example` as the complete configuration reference. Important values include:

- `ADMIN_EMAIL` - recipient for admin enquiries and completion invoices
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` - Gmail or SMTP credentials
- `SMTP_FROM` - branded sender address
- `APP_URL` - public application URL
- `VITE_GOOGLE_MAPS_API_KEY` - Google Maps and Places API key
- WhatsApp, SMS, and Strapi provider variables, when enabled

## Git Safety

The following local and sensitive files are intentionally excluded:

- `.env` and runtime environment files
- `data/` and SQLite database files
- Uploaded vehicle images
- Database backups
- `node_modules`, `dist`, logs, and zip archives
