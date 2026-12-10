# FindIt AI — Smart Lost & Found Recovery Platform

FindIt AI helps communities, campuses, and transit hubs reunite lost belongings with verified owners using Google Gemini multimodal analysis, weighted smart matching, and isolated ownership verification.

## Features
- **Public Landing Page & Responsive Workspace**: Blue-and-white interface with responsive sidebar, KPI cards, live search, filters, and item detail inspection.
- **User Registration & Login**: Firebase Google Sign-In (`signInWithPopup`) plus Email/Password registration and verification.
- **Report Lost & Found Forms**: Photo compression and Firebase Storage upload, Gemini AI image & text extraction (`gemini-4-hydrogen`), and automatic match scanning.
- **Weighted Smart Matching Engine**: Transparent 100-point scoring across Category/Visual Traits (30), Description/Tags & Semantic Similarity (35), Location Proximity (20), and Date Proximity (15).
- **Real-Time Potential Match Alerts**: Scoped Firestore notifications when high-confidence pairs or ownership claims arrive.
- **Zero-Leak Ownership Verification**: Private verification clues are stored in `/items/{itemId}/private/verification` (readable only by the reporter and admins) and evaluated with Gemini AI assistance.
- **Admin Moderation Console**: Report lifecycle controls (`open`, `matched`, `claimed`, `resolved`, `archived`), item deletion, and claim approval/rejection workflows.
- **Demonstration Mode**: Clearly labelled local preview mode so visitors can test matching, reporting, and verification workflows before signing in.

## Environment Variables
Copy `.env.example` to `.env` for local development (never commit `.env` or real secrets):
```bash
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
```

## Firebase Setup Checklist
1. Ensure `firebase-applet-config.json` is present in the project root with your project's `projectId`, `apiKey`, `authDomain`, `firestoreDatabaseId`, and `storageBucket`.
2. Deploy Firestore security rules (`firestore.rules`) via Firebase CLI or AI Studio:
   ```bash
   firebase deploy --only firestore:rules
   ```
3. Optional Firebase features to enable in the Firebase Console:
   - **Email/Password Auth**: Firebase Console → Authentication → Sign-in method → Enable Email/Password.
   - **Firebase Storage**: Firebase Console → Storage → Get Started, and deploy `storage.rules` so uploaded item photographs persist in Cloud Storage.

## Local Development & Testing
```bash
npm install
npm run dev          # Starts Express + Vite dev server on port 3000
npm run lint         # TypeScript typecheck
npm run lint:rules   # ESLint check on firestore.rules
npm test             # Runs Vitest unit, API integration, and security invariant tests
npm run build        # Builds production client bundle into dist/
```

## Deploying to Google Cloud Run
This repository includes a production `Dockerfile` configured for Cloud Run (`PORT=8080`).

```bash
# Build and deploy from source using gcloud CLI
gcloud run deploy findit-ai \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest"
```
Make sure your Cloud Run service URL is added to **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In popups work in production.
