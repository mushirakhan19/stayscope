# StayScope

Accommodation discovery with clarity and transparency for Indian students moving abroad.

## Stack
- **Frontend**: React 19, Vite 8, TypeScript, Tailwind CSS v4, Lucide icons, Recharts
- **Auth & Database**: Firebase Authentication (Google Sign-In) + Cloud Firestore (`firebase-applet-config.json`)
- **Security Rules**: `/firestore.rules` (legacy `demand`, `referrals`, and `commissions` removed; default-deny enforced)
- **Tests**: Node built-in test runner via `tsx --test` (`/tests/domainRules.test.ts`)

## Implemented Versions
- **V1–V2**: Discovery, filters, cost & availability clarity, quick multi-room inventory updates, stale listing alerts
- **V3**: Enquiry tracking & response management with honest status history
- **V4**: Property trust & verification workflow (Student transparency, Supply submissions, Admin decisions)
- **V5**: Saved properties & neutral 3-property side-by-side comparison
- **V6**: Booking requests, offers, manual confirmation references, explicit inventory check before confirm (no online payment gateway)
- **V7**: Post-booking student support tickets with simulated in-app conversation timeline & attachment metadata validation
- **V8**: Verified stay reviews (eligible only when `confirmed` + `stayCompleted === true`, max 1 per booking, published-only averages)
- **V9**: In-app notifications & reminders with category preferences and deep linking (no email/SMS/push/WhatsApp delivery)
- **V10**: Pseudonymous product & operations analytics dashboard with Recharts event funnel and `"Insufficient data"` zero-denominator handling

## Local Commands
```bash
npm install
npm run lint     # TypeScript check (tsc --noEmit)
npm test         # Domain rule unit tests
npm run build    # Production Vite build
npm run dev      # Local dev server (port 3000)
```
