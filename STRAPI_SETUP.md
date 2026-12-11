# Strapi Bidirectional Sync — Setup Guide

## Overview

The Nandini Travel platform uses **full two-way sync** between:
- **Local SQLite (Express API)** — primary booking database, frontend admin dashboard
- **Strapi v5 CMS** — optional content management UI for vehicles, drivers, testimonials, categories, settings

Changes made in **either system** (frontend admin OR Strapi admin) sync automatically via:
1. **Push:** Every create/update/delete in Express API pushes to Strapi in real-time
2. **Pull (manual):** Click "Sync" button in frontend admin → pulls latest from Strapi
3. **Webhook:** Strapi change → webhook → Express applies update locally

---

## Quick Start (Already Done Locally)

Your local Strapi is already populated with all data from SQLite (via `push-to-strapi.cjs`).

**Current status:**
- Strapi: http://localhost:1337/admin
- API Token: set in `backend/.env` as `STRAPI_API_TOKEN`
- Bidirectional sync: ✅ working (vehicles: 7, drivers: 5, testimonials: 3, categories: 6, bookings: 11)

---

## Webhook Configuration (Strapi → Express)

For **real-time sync from Strapi to frontend admin**, configure a webhook in the Strapi admin panel:

### 1. Open Strapi Admin
http://localhost:1337/admin

### 2. Go to Settings → Webhooks → Create new webhook

### 3. Configure:
- **Name:** Frontend Admin Sync
- **URL:** `http://localhost:3000/api/strapi/webhook`  
  (For production, use your live Express API URL)
- **Headers:**
  - Key: `x-strapi-webhook-secret`
  - Value: `<generate a random string>` (save this in `backend/.env` as `STRAPI_WEBHOOK_SECRET=...`)
- **Events:** Select ALL (Entry create, update, delete, publish) for these models:
  - `booking`
  - `vehicle-category`
  - `vehicle`
  - `driver`
  - `testimonial`
  - `website-setting`

### 4. Save and Test

After saving, make a change in Strapi (e.g., edit a vehicle name) → it will instantly appear in the frontend admin dashboard.

---

## Vehicle Image Field

The Strapi `vehicle` schema now has **TWO image fields**:
- **`image`** (media/upload) — Strapi's native image uploader (store files in Strapi)
- **`imageUrl`** (string) — Fallback for local `/uploads/vehicles/` or external URLs

**Sync logic:**
- Frontend admin uploads → saves to `/uploads/vehicles/` → pushes `imageUrl` to Strapi
- Strapi upload → webhook pushes `imageUrl` back (or you can manually populate `image` field in Strapi)

---

## Going Live

When deploying to production:

1. **Deploy Strapi** (Render, Railway, Heroku, etc.)
2. **Update backend/.env:**
   ```
   STRAPI_API_URL=https://your-strapi-domain.com
   STRAPI_API_TOKEN=<full-access-token-from-strapi-admin>
   STRAPI_WEBHOOK_SECRET=<random-secret-string>
   ```
3. **Configure Strapi webhook URL** to point to your live Express API:
   ```
   https://your-api-domain.com/api/strapi/webhook
   ```
4. **Run one-time sync:**
   ```bash
   cd backend
   node scripts/push-to-strapi.cjs
   ```
   This uploads all current local data to live Strapi.

5. **Enable bidirectional sync** in frontend admin dashboard → Strapi tab → click "Pull & Push"

---

## Testing

```bash
cd backend
node scripts/test-bidirectional-sync.cjs
```

Output shows pulled and pushed counts for all collections.

---

## Sync Behavior

| Action | Frontend Admin → Strapi | Strapi → Frontend Admin |
|---|---|---|
| **Create vehicle** | Instant push | Webhook |
| **Update driver status** | Instant push | Webhook |
| **Delete testimonial** | Instant push (Strapi delete) | Webhook (local delete) |
| **Edit settings** | Instant push | Webhook |
| **Create booking** | Instant push | Webhook |
| **Delete Strapi entry** | — | Webhook deletes local row (except bookings → marks "Cancelled") |

---

## Troubleshooting

**Webhook not firing:**
- Check Strapi admin → Settings → Webhooks → View delivery logs
- Verify `x-strapi-webhook-secret` header matches `backend/.env`

**Token errors:**
- Regenerate Strapi API token (Settings → API Tokens → edit "Local Data Sync" → copy new token)
- Update `backend/.env` and restart backend

**Sync not pulling:**
- Click "Pull & Push" button in frontend admin → Strapi tab
- Check sync logs at bottom of page

**Delete not working:**
- Deletes FROM Strapi → local are handled via webhook
- Deletes FROM frontend → Strapi are instant (via DELETE API call)
