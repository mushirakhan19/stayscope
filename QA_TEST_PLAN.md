# StayScope QA Test Plan

## Automated Checks (Run in CI)
- `npm run lint` — strict TypeScript check across app and modules.
- `npm test` — unit tests in `/tests/domainRules.test.ts` covering V2 cost/stale math, V4 verification role guards, V6 booking state machine & deduplication, V7 attachment MIME/size validation, V8 review eligibility & published-only rating aggregation, and V10 honest analytics math.
- `npm run build` — production Vite bundle build.

## Manual Multi-Account E2E Test Matrix (Requires Live Accounts)
| Area | Scenario | Expected Result |
| --- | --- | --- |
| RBAC | Student attempts to access Admin tab or write `/verifications` | Denied in UI and blocked by `/firestore.rules`. |
| Legacy | Read/write `/referrals`, `/commissions`, or role `demand` | Denied by default-deny `/firestore.rules`. |
| V6 Booking | Student submits request on live property | Status `request_submitted`; never auto-confirmed; duplicate blocked. |
| V6 Booking | Provider tries confirming without inventory check | Blocked until inventory check is toggled. |
| V7 Support | Upload `.exe` or >5 MB file | Rejected client-side with clear error; valid metadata logged honestly as local-only. |
| V8 Reviews | Student tries reviewing unconfirmed booking | Blocked in UI and by Firestore rule (`bookingId == reviewId` + ownership). |
| V8 Reviews | Provider tries editing student review text | Blocked by Firestore rule (response & flag fields only). |
| V9 Notifs | Duplicate notification with same `dedupeKey` | Suppressed; unread count accurate; deep link opens target record. |
| V10 Analytics | Open Analytics with zero records in date range | Displays `"Insufficient data"` or empty state, never fake numbers. |
