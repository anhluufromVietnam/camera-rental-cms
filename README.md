# Camera Rental CMS

- **Version:** 0.1.0
- **Updated:** 2026-12-18

## Overview

Camera rental management application built with Next.js, React, and PostgreSQL. It provides camera inventory, branch management, public bookings, gallery management, and payment settings.

## Project links

- Deployment: [Vercel](https://vercel.com/anhluufromvietnams-projects/v0-remix-of-camera-rental-cms)
- Project editor: [v0.app](https://v0.app/chat/projects/0PkBc70U3nn)

## Development

```bash
npm install
npm run dev
```

Available scripts:

- `npm run build` — create a production build.
- `npm run start` — start the production server.
- `npm run lint` — run the configured Next.js lint command.

Configure database and any remaining Firebase integration through the deployment environment. Do not commit credentials or environment files.

## Update history

### 2026-12-18 — 0.1.0

- Moved the branch, camera, booking, gallery, and payment-settings UI data flows to PostgreSQL-backed API routes.
- Added PostgreSQL API routes for branches, gallery items, and settings; normalized collection API responses for both arrays and ID-keyed objects.
- Updated the Firebase export endpoint to track its last sync time and report skipped unchanged records.
