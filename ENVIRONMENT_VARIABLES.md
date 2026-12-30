# Environment Variables

| Variable | Location | Purpose | Required Now? |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Platform secret | Optional Gemini runtime secret | No (not used in core StayScope UI) |
| `APP_URL` | Platform runtime | Deployed origin URL | Yes (injected by host) |
| Firebase web identifiers | `/firebase-applet-config.json` | Public Firebase project/app/database IDs | Yes (already present; secured via `/firestore.rules`) |

Never commit private service account keys, Stripe/Razorpay secrets, SMTP credentials, or API tokens to this repository.
