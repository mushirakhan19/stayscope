# StayScope Deployment Guide

## Hosting & Database
- **Web App**: Static Vite SPA built to `/dist` via `npm run build` (AI Studio hosting or any static CDN with SPA fallback to `index.html`).
- **Database & Auth**: Firebase Project `campusnest-516012`, Firestore Database ID `ai-studio-e38a5b9d-5180-4bd1-a45a-a01882f3c6df`.

## Pre-Deployment Checklist
1. `npm run lint` passes with zero errors.
2. `npm test` passes all domain rule tests.
3. `npm run build` produces `/dist` cleanly.
4. Firestore security rules (`/firestore.rules`) are deployed and verified.
5. Authorised admin email (`mushirakhan85@gmail.com`) is confirmed in Firebase Auth & `/firestore.rules`.
6. Production domain is added to Firebase Auth Authorised Domains.

## Known External Blockers Before Public Launch
- Firebase Cloud Storage not provisioned (photo/document uploads use URL references or browser-local preview metadata).
- No payment gateway configured (bookings record manual confirmation references only).
- No email/SMS/push/WhatsApp provider configured (notifications are in-app only).
- Notification & analytics fan-out currently runs client-side (recommend moving to Cloud Functions for production scale and stricter spoofing prevention).
