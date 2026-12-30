# StayScope Security Specification

## 1. Data Invariants
1. **Identity Isolation**: A user can only read/write their own `/users/{userId}` document. Users cannot self-assign `role: 'admin'`.
2. **PII Protection**: Emails, phones, and student details in `/users`, `/partners`, `/enquiries`, `/referrals`, and `/commissions` are never publicly readable. Every `allow list` validates `resource.data` ownership or `isAdmin()`.
3. **Partner Approval Gate**: Supply/Demand registrations created in `/partners` must start with `status: 'pending'`. Only verified admins can transition partner status to `'approved'` or `'rejected'`, or edit `commissionRatePct`.
4. **Property Approval & Master Gate**: Public reads on `/properties` are strictly limited to `status == 'approved'`. New properties created by non-admins must start with `status: 'pending'`. Subcollection `/properties/{propertyId}/rooms/{roomId}` verifies parent property ownership via `get()`.
5. **Enquiry Scoped Workflow**: Enquiries must start with `status: 'new'` and `studentId == request.auth.uid`. Property owners can only update `status` and `providerNote`. Terminal states (`booked`, `declined`) cannot be mutated except by admins.
6. **Referral & Commission Integrity**: Referrals start at `status: 'submitted'` and belong to `partnerOwnerId == request.auth.uid`. Commissions can only be created, updated, or deleted by admins.
7. **Temporal & Schema Rigor**: `createdAt == request.time` on create; `updatedAt == request.time` on create and update. All string fields enforce `.size()` bounds; all IDs match `^[a-zA-Z0-9_\-]+$`.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. **Self-Admin Elevation**: `POST /users/{uid}` with `{ role: "admin" }`.
2. **Shadow Field Injection**: `POST /enquiries/{id}` adding extra field `isVerified: true`.
3. **Partner Self-Approval**: `POST /partners/{id}` with `{ status: "approved" }`.
4. **Spoofed Owner ID**: `POST /properties/{id}` with `ownerId: "victim-uid"`.
5. **Unverified Admin Email Spoof**: Request where `email == "mushirakhan85@gmail.com"` and `email_verified == false`.
6. **Blanket Enquiry Scraping**: `LIST /enquiries` without scoping to `studentId == uid` or `propertyOwnerId == uid`.
7. **Room Inventory Hijack**: `UPDATE /properties/{otherProp}/rooms/{roomId}` by non-owner.
8. **Property Self-Approval**: `UPDATE /properties/{id}` changing `status` from `'pending'` to `'approved'` as non-admin.
9. **Terminal Enquiry Override**: `UPDATE /enquiries/{id}` changing `status: 'booked'` back to `'new'` as property owner.
10. **Commission Forgery**: `POST /commissions/{id}` as a Demand partner trying to credit themselves.
11. **Oversized ID Poisoning**: `PUT /properties/aaaa...(>128 chars)` or invalid characters in document ID.
12. **Client Timestamp Forgery**: `POST /referrals/{id}` with backdated `createdAt` instead of `request.time`.
