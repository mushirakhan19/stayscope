# Database Schema & Rules Migrations

StayScope uses **Cloud Firestore** (schemaless document store) paired with declarative schema documentation (`/firebase-blueprint.json`) and enforced rules (`/firestore.rules`).

## Collections (Current Schema)
- `/users/{userId}` — account profile & saved property IDs
- `/partners/{partnerId}` — supply partner applications (`partnerType == 'supply'`)
- `/properties/{propertyId}` (+ `/rooms/{roomId}`) — listings & inventory
- `/enquiries/{enquiryId}` — student enquiries with status history
- `/verifications/{propertyId}` — V4 verification records & history
- `/bookings/{bookingId}` — V6 booking requests, offers & history
- `/supportTickets/{ticketId}` — V7 post-booking support tickets & messages
- `/reviews/{reviewId}` — V8 verified stay reviews (`reviewId == bookingId`)
- `/notifications/{notificationId}` — V9 in-app notifications
- `/analyticsEvents/{eventId}` — V10 pseudonymous append-only events

## Removed Legacy Collections
- `/referrals` and `/commissions` were removed from `/firestore.rules` and are now blocked by global default-deny.
- Legacy role `'demand'` was removed from role validation helpers.

## Rules Deployment
Always deploy rule updates after editing `/firestore.rules`, keeping `/firebase-blueprint.json` in sync.
