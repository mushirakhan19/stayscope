# Rollback Plan

## Frontend Rollback
1. Identify the last known-good commit in Git history or AI Studio version history.
2. Revert or redeploy the previous `/dist` build artifact.
3. Verify `index.html` and SPA routes load cleanly.

## Firestore Rules Rollback
1. Keep the prior working `/firestore.rules` committed in Git.
2. If a newly deployed ruleset causes unexpected `permission-denied` errors, restore the previous `/firestore.rules` and redeploy immediately.
3. Verify critical reads/writes (public `/properties`, student `/enquiries`, student `/bookings`, admin `/verifications`).

## Data Recovery Note
Automated scheduled Firestore exports / PITR backups are **NOT configured** from this repository and must be enabled in the Google Cloud / Firebase Console prior to public production launch.
