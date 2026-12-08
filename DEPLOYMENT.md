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

Added in Phase 2: creating the project, running migrations, creating storage buckets and restricting sign-ups. See `DATABASE.md` once it exists.

After deploying, add the Vercel URL to Supabase → Authentication → URL Configuration (Site URL and redirect URLs) so password-reset emails link back to the app.

## 3. After the first deploy

- [ ] Open the Vercel URL in Safari on iPhone, install to the Home Screen, and confirm full-screen launch and the icon.
- [ ] Turn on Airplane Mode and confirm the installed app still opens.
- [ ] Deploy a small change and confirm the "new version" prompt appears.
