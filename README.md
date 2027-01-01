# Skill Swap

A free, mobile-friendly peer-to-peer platform where people exchange skills directly without paying for expensive courses. For example, one person teaches **Photoshop**, another teaches **Python**, and both learn for free.

## Features

- **Home page**: Clear overview of how Skill Swap works in 3 steps with a **Join Free** call to action.
- **Email & password authentication**: Sign up, log in, log out, **show/hide password** toggle, and **Forgot password?** reset email flow.
- **Private profiles**: Edit your display name, short bio, skills you can teach, and skills you want to learn. Your email address is strictly private and never shown to other users.
- **Browse & mutual matching**: Search members by skill and automatically highlight **mutual matches** where each person can teach what the other wants to learn.
- **Swap requests (`My Swaps`)**: Send, accept, reject, cancel, or mark accepted swaps as completed, with real-time status updates.
- **Real-time chat**: Unlocks strictly for the two participants once a swap request is accepted (remains viewable after completion).
- **Ratings & reviews**: After a swap is completed, both users can leave a 1–5 star rating and optional short review (one per user per swap). Average ratings appear on Browse cards and received reviews appear on your Profile.
- **Credit system**: Every user starts with **2 credits** in a private wallet. Teaching 1 session earns **+1 credit** and learning 1 session costs **-1 credit**, moving atomically only after the learner confirms the session happened.

## Tech Stack

- **Frontend**: React 19, JavaScript (ES Modules & JSX), Vite, Tailwind CSS v4, Lucide Icons
- **Backend & Database**: Firebase Authentication (Email/Password) & Cloud Firestore
- **Security**: Hardened Firestore Security Rules (`firestore.rules`) validated with `@firebase/eslint-plugin-security-rules`

## Privacy & Security

- Real Firebase credentials (`firebase-applet-config.json` and `.env*`) are excluded from Git via `.gitignore`.
- Email addresses and credit wallets are stored under `/users/{userId}/private/*` and isolated from public profiles.
- Chat messages are accessible only to the two participants of an accepted or completed swap.
- Credit transfers require an atomic batched write where the learner confirms a pending session, preventing self-crediting, double-spending, or negative balances.
- Reviews require a completed swap and use a deterministic ID (`{swapId}_{reviewerId}`) to prevent duplicate ratings.

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env.local` and fill in your Firebase Web App credentials:
   ```bash
   cp .env.example .env.local
   ```

   Required variables:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_FIREBASE_DATABASE_ID`

3. **Configure Firebase**
   - In Firebase Console → **Authentication → Sign-in method**, enable **Email/Password**.
   - Deploy `firestore.rules` to your Firestore database (review and customize rules for your environment before public launch).
   - Restrict your Firebase Web API key to your production domain(s) under Google Cloud Console → **APIs & Services → Credentials**.

4. **Run the app**
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start the development server on port `3000`
- `npm run build` — Build for production
- `npm run preview` — Preview the production build locally
- `npm run lint` — Validate `vite.config.js` syntax and Firestore security rules

## Project Structure

- `src/components/` — Pages and UI components (`HomePage`, `AuthPage`, `ProfilePage`, `BrowsePage`, `MySwapsPage`, `SwapChatPanel`, `SwapSessionsPanel`, `RateSwapModal`, `Navbar`)
- `src/context/AuthContext.jsx` — Authentication, profile, and live credit wallet state
- `src/lib/firebase.js` — Firebase initialization (env-first with optional local config fallback) and structured error handling
- `src/utils/matching.js` — Skill normalization and mutual match detection helpers
- `firestore.rules` — Security rules protecting profiles, private data, swaps, chat, sessions, wallets, and reviews
- `firebase-blueprint.json` — Data model schema reference

## License

Apache-2.0
