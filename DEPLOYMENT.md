# Deployment

NoDrobe is a static single-page app on **Vercel**, with **Supabase** as the hosted backend.

## 1. Vercel (frontend)

1. Push the repository to GitHub (`noeljj77/NoDrobe`).
2. In Vercel: **Add New → Project → Import** the repository.
3. Framework preset: **Vite**. Build command `npm run build`, output directory `dist` (both auto-detected).
4. Add environment variables (from Phase 2): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, for Production and Preview.
5. Deploy. Every push to `main` redeploys; pull requests get preview URLs.

`vercel.json` already provides:
- an SPA rewrite so deep links like `/calendar` serve `index.html`
- `Cache-Control: max-age=0, must-revalidate` on `sw.js`, so updates are picked up promptly
- basic security headers (`nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, a `Permissions-Policy` allowing the camera for this site only)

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
1. Open the deployed app → **Setting up NoDrobe? Create the owner account** → create your account (and confirm the email if confirmation is on).
2. Dashboard → **Authentication → Sign In / Providers** → turn off **Allow new users to sign up**.
3. From then on, sign-up attempts fail with "New accounts are turned off". Sign-in and password reset keep working. To add someone later, use Dashboard → Authentication → Users → **Invite user**.

### Email delivery
Supabase's built-in email sender is rate-limited (a few emails per hour) and meant for testing. That's enough for one owner. For reliability, add custom SMTP (Authentication → Emails → SMTP), for example a free Resend or Brevo account.

After deploying, add the Vercel URL to Supabase → Authentication → URL Configuration (Site URL and redirect URLs) so password-reset emails link back to the app.

## 3. After the first deploy

- [ ] Open the Vercel URL in Safari on iPhone, install to the Home Screen, and confirm full-screen launch and the icon.
- [ ] Turn on Airplane Mode and confirm the installed app still opens.
- [ ] Deploy a small change and confirm the "new version" prompt appears.
