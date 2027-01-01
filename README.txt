Household Ledger PWA starter

1. Host index.html, app.js, sw.js and manifest.webmanifest together on an HTTPS static host (e.g. Netlify Drop or GitHub Pages). Do not open index.html as file://.
2. Open the hosted URL on your phone. Enter your Supabase project URL and PUBLISHABLE key only. Do not enter a secret or service-role key.
3. Sign in with the email/password for your existing Supabase Auth user. The app reads your household membership and categories, and can insert SGD transactions.
4. If insert fails, check authenticated grants, RLS policies, category_id column, spender_type column, and required constraints. SQL Editor tests do not prove client RLS works.
5. CSV export currently includes the 100 most recent records, not a complete historical export.
6. This is a starter, not a finished financial app: no historical FX lookup, second member selector, recurring confirmation, offline transaction queue, full export, or push reminders yet. It needs live security testing before real data.
7. Internet connection is required for sign-in and saving; the shell may be cached for offline display only.
