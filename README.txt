Household Ledger v2 - password reset

Upload index.html, app.js, sw.js and manifest.webmanifest to the ROOT of the existing GitHub Pages repository, replacing the old files. Do not upload ZIP directly.
Supabase > Authentication > URL Configuration: Site URL and allowed redirect URL must equal your published GitHub Pages address including the trailing slash.
Open your site, connect with Supabase project URL and PUBLISHABLE key (never secret/service_role). Choose Forgot password?, enter the existing user email, request one link. Open the latest recovery email in the same browser. Choose a new password, then sign in.
If the old PWA remains cached, refresh/reopen or clear site data. Supabase default email sending has strict limits.
Security: this is a test starter, not a production financial application. Test authenticated RLS and grants before using real records. Only SGD entries; CSV exports latest 100 records. No recurring confirmation or foreign currency conversion yet.
