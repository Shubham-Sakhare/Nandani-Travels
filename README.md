# Nandini Travel

Nandini Travel is a full-stack chauffeur booking and dispatch platform built with React, Vite, Express, SQLite, Strapi, and Gmail SMTP.

## Project Structure

```
frontend/        Complete Vite + React app (customer site + admin dashboards)
  src/            App source
  dist/           Production build output (npm run build)
  .env            VITE_GOOGLE_MAPS_API_KEY (browser key)

backend/         Complete backend
  server.ts      Express API server (port 3000)
  api/           Auth, bookings, notifications, Strapi sync
  data/          SQLite database, vehicle uploads, backups
  strapi/         Strapi v5 CMS (port 1337)
  .env            SMTP, WhatsApp, SMS, Google OAuth, Strapi tokens

Root             Orchestrator scripts only (npm run dev:frontend etc.)
```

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

1. Install all dependencies (frontend + backend):

   ```bash
   npm run install:all
   ```

2. Configure environment files (copy from the `.env.example` in each folder):

   - `frontend/.env` — `VITE_GOOGLE_MAPS_API_KEY`
   - `backend/.env` — SMTP, WhatsApp, SMS, Google OAuth, admin credentials, Strapi tokens

   Never commit real secrets.

3. Start the backend API (port 3000):

   ```bash
   npm run dev:backend
   ```

4. In a separate terminal, start the frontend dev server (port 5173):

   ```bash
   npm run dev:frontend
   ```

   The Vite dev server proxies `/api` and `/uploads` to the backend automatically.

5. (Optional) Start the Strapi CMS (port 1337):

   ```bash
   npm run strapi:dev
   ```

## Production Build

```bash
npm run build
```

This builds the frontend into `frontend/dist`. Run the backend with `NODE_ENV=production` and it will serve the built frontend from `frontend/dist` on port 3000.

## Scripts

| Command | Description |
|---|---|
| `npm run install:all` | Install frontend and backend dependencies |
| `npm run dev:frontend` | Vite dev server on port 5173 |
| `npm run dev:backend` | Express API on port 3000 |
| `npm run strapi:dev` | Strapi CMS on port 1337 |
| `npm run build` | Production build of the frontend |
