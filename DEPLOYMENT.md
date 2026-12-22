# Deployment

NoDrobe is a static single-page app on **Vercel**, with **Supabase** as the hosted backend.

## 1. Vercel (frontend)

Live at **https://no-drobe.vercel.app**. Use that address everywhere (Supabase URLs, Google origin, iPhone); the per-deployment `*-no-l.vercel.app` links are behind Vercel's login.

1. Push the repository to GitHub (`noeljj77/NoDrobe`).
2. In Vercel: **Add New → Project → Import** the repository.
3. Framework preset: **Vite**. Build command `npm run build`, output directory `dist` (both auto-detected).
4. Add environment variables (from Phase 2): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, for Production and Preview.
5. Deploy. Every push to `main` redeploys; pull requests get preview URLs.

`vercel.json` already provides:
- an SPA rewrite so deep links like `/calendar` serve `index.html`
- `Cache-Control: max-age=0, must-revalidate` on `sw.js`, so updates are picked up promptly
- a one-year `immutable` cache on `/assets/*` (file names change with every build)
- basic security headers (`nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, a `Permissions-Policy` allowing the camera for this site only)

### Checks
GitHub runs every test on each push to `main`. Vercel doesn't wait for them; to make it wait, turn on Deployment Checks in the Vercel project's settings.

### Security policy
`vercel.json` sends a Content-Security-Policy. It allows Supabase at `*.supabase.co`; a custom Supabase domain, or anything else loaded from another host, has to be added there.

## 2. Supabase (backend)

### Create the project
1. Sign in at supabase.com → **New project**. Name `NoDrobe`, region closest to you (e.g. South Asia, Mumbai), Free plan. Generate a database password and keep it in your password manager.
2. **Project Settings → API Keys**: copy the **Project URL** and the **anon / publishable** key into `.env.local` and into Vercel's environment variables. Never use the `service_role` / secret key in the app.

### Apply the schema
```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>   # asks for the database password
npx supabase db push                                  # applies supabase/migrations/*
```
This creates all tables, RLS policies, the built-in categories and the private `wardrobe` storage bucket. Nothing needs creating by hand. Check in Dashboard → Table Editor that every table shows **RLS enabled**.

### Authentication settings (Dashboard → Authentication)
- **Sign In / Providers → Email**: enabled. Keep **Confirm email** on (recommended), or turn it off for a single-owner app.
- **URL Configuration**: Site URL = your Vercel URL (e.g. `https://nodrobe.vercel.app`). Add `https://nodrobe.vercel.app/**` and `http://localhost:5173/**` to Redirect URLs, so confirmation and password-reset links come back to the app.
- **Password**: minimum length 8 (the app enforces 8 too).

### Restrict account creation (do this after creating your owner account)
1. Open the deployed app at **/create-account** (e.g. `https://no-drobe.vercel.app/create-account`; it isn't linked from the sign-in screen) → create your account (and confirm the email if confirmation is on).
2. Dashboard → **Authentication → Sign In / Providers** → turn off **Allow new users to sign up**.
3. From then on, sign-up attempts fail with "New accounts are turned off". Sign-in and password reset keep working. To add someone later, use Dashboard → Authentication → Users → **Invite user**.

### Sign in with Google (optional)
Google signs in your **existing** owner account (Supabase links it by the same email). With sign-ups turned off, any other Google account is refused with a clear message.

1. **Google Cloud Console** (console.cloud.google.com) → create or pick a project → **APIs & Services → OAuth consent screen**: External, app name NoDrobe, your email as support and developer contact. Add yourself as a test user (or publish it; only basic profile and email scopes are used).
2. **APIs & Services → Credentials → Create credentials → OAuth client ID** → type **Web application**.
   - Authorised JavaScript origins: your Vercel URL (e.g. `https://nodrobe.vercel.app`).
   - Authorised redirect URIs: `https://<project-ref>.supabase.co/auth/v1/callback` (shown in Supabase on the Google provider page).
   - Copy the **Client ID** and **Client secret**.
3. **Supabase Dashboard → Authentication → Sign In / Providers → Google**: enable, paste the Client ID and secret, save.
4. Make sure **URL Configuration** has the Vercel URL as Site URL and `https://<your-app>/**` in Redirect URLs (the app returns to its start page after Google).
5. **Vercel → Project → Settings → Environment Variables**: add `VITE_GOOGLE_SIGN_IN` = `true`, then redeploy. "Continue with Google" appears on the sign-in screen.
6. Test: sign out, Continue with Google, choose the Google account with the owner's email. You should land on Home, signed in. In Supabase → Users, your user now lists two providers (email and google).

The button stays hidden until step 5, so a half-finished setup never shows a button that doesn't work. The client secret lives only in Supabase, never in the app.

### Email delivery
Supabase's built-in email sender is rate-limited (a few emails per hour) and meant for testing. That's enough for one owner. For reliability, add custom SMTP (Authentication → Emails → SMTP), for example a free Resend or Brevo account.

After deploying, add the Vercel URL to Supabase → Authentication → URL Configuration (Site URL and redirect URLs) so password-reset emails link back to the app.

## 3. After the first deploy

- [ ] Open the Vercel URL in Safari on iPhone, install to the Home Screen, and confirm full-screen launch and the icon.
- [ ] Turn on Airplane Mode and confirm the installed app still opens.
- [ ] Deploy a small change and confirm the "new version" prompt appears.
