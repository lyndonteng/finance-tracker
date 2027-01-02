Household Ledger v3 - historical currency conversion

Upload index.html, app.js, sw.js and manifest.webmanifest to the ROOT of your existing GitHub Pages repository, replacing the old files. Do not upload ZIP directly.
Supabase > Authentication > URL Configuration: Site URL and allowed Redirect URL should match your GitHub Pages address including trailing slash.
The app uses Supabase project URL + PUBLISHABLE key only. Never put a secret or service_role key in the frontend.
Select transaction date, original amount, currency. For non-SGD currencies it requests Frankfurter v2 historical reference rate and displays SGD preview. You can manually edit the rate if your bank used a different rate. The app saves original amount, currency, exchange_rate, amount_sgd, rate_date. No future dates. Weekend/holiday rates may be carried from an earlier day; actual rate date is shown. A manual override stores transaction date as rate_date (it is not a provider observation date).
The currency dropdown contains a common subset of currencies. If API lookup fails, you may enter your bank rate manually. Do not save with unknown rates.
Limitations: Test build only. It has no server-side independent verification of the conversion; reference rates differ from bank/card settlement rates. JavaScript floating-point arithmetic is rounded to two decimal places; high-value financial reconciliation needs decimal-safe calculations. The CSV exports only latest 100 records. Recurring confirmation not implemented. End-to-end RLS testing with a real second user and backups still required before real sensitive data.
Source: Frankfurter https://frankfurter.dev/ (no API key). Rates are reference values.

FX fix v4: single-pair Frankfurter endpoint, explicit manual rate preview, cache revision. Enter both original amount and exchange rate; reference rates may not be available for every date.

Recurring v5: Create and list recurring_transactions schedules. Does not post transactions or confirm occurrences. Confirmation/skip needs a schema-specific audited RPC; do not grant client UPDATE on recurring_occurrences. Assumes recurring_transactions has household_id, created_by, type, amount, category_id, currency, frequency, start_date, end_date. If insert fails, inspect exact table schema and do not modify privileges blindly.

Recurring v6: initialise required next_run_date to first due date when creating a recurring schedule. Confirmation still not enabled.

Pending v7: On sign-in/refresh, calls ledger_generate_due, reads pending occurrences and renders Confirm/Skip buttons. Confirmation requires user approval and is executed by ledger_review_occurrence. Foreign currency uses Frankfurter reference rate with manual fallback. Requires both database functions installed and tested. No push notifications or background scheduler. Monthly recurrence uses backend schedule.

V8: Four mobile tabs (Add, Pending, Recurring, History) and recurring schedule Edit/Pause/Resume/Stop. IMPORTANT: Run recurring_manage.sql in Supabase before using management controls. Editing is blocked while pending occurrences exist; review them first. Stop deactivates the schedule, preserving history. Pausing does not discard pending occurrences. Resume can surface overdue occurrences. Test with non-sensitive data first.

V9 stop fix: run recurring_manage_stop_fixed.sql first. Adds stopped_at and replaces management RPC. Stop now permanently deactivates without changing end_date, and stopped schedules cannot resume or edit.

V10 grouped schedules: Active/Paused/Stopped, View history (latest 100 occurrences), Hide/Unhide stopped schedules, and Delete if empty. Run recurring_manage_grouped.sql in Supabase before deploying. Deletion is permanently allowed ONLY for stopped schedules with no occurrences; all schedules with occurrences must be hidden instead. Hidden schedules remain in DB and can be shown via checkbox. No transaction deletion is performed.

V11 dashboard: Overview tab with reporting month, SGD income, expenses, net cash flow, transaction count, category breakdown and joint/individual expense breakdown. Reads month-specific transactions in paginated batches of 500, up to 10,000 rows; pending recurring payments excluded. Uses stored amount_sgd, not live exchange rates. UI refreshed with responsive cards and dark-mode support. No SQL migration required.

Dashboard: timeframe options selected month, last three months, year to date and custom range; income/expense category breakdown selector.

V13 fix: dashboard section is unhidden on successful sign-in so tab switching works.

V14: fixed bottom tab bar visible while signed in, including mobile safe area.

V15: icon + label bottom navigation, five equal-width tabs on iPhone and spacious desktop labels; date/month input width fixes for iOS.

V16: Fix currency conversion preview contrast in dark mode, including SGD amount, rate date and status.

V17: Added L/F/Joint expense attribution in the dashboard and manual transaction Spender selection. L = 26d55422-18c6-4d9e-8ab2-1ea5d0b9b864; F = 9aa9f45b-01ea-478e-ad1b-c0f1b5cf5da4. The authenticated user remains created_by; selected member is spender. Existing transaction INSERT RLS and household-spender foreign key were reviewed; no policy migration required.
V18: Recurring payment spender is chosen at confirmation (Joint, L or F), not at schedule creation. Requires ledger_v18_spender_confirmation.sql installed before deploying the v18 app.js. This creates ledger_review_occurrence_v18; the original RPC remains for rollback. The new RPC validates both caller and selected spender household membership and preserves confirmation audit fields.
V19: Replaced spender breakdown bars with a responsive doughnut-style pie chart showing L, F, Joint, SGD amounts and percentages for the selected dashboard period. Supports light and dark modes. No SQL change.
V19-fix1: Fixed missing MEMBER_LABELS declaration in app.js, which caused "Dashboard could not load: MEMBER_LABELS is not defined". Service worker cache key ledger-shell-v19-fix1. Replace app.js and sw.js together; retain the v19 index.html and existing manifest.webmanifest. Refresh/reopen after GitHub Pages deployment.
Deployment note: Do not commit project-specific Supabase URL or publishable key to GitHub; the app continues to request/cache them in the browser. Never expose service_role or secret keys. Verify live dashboard and recurring confirmation with test data after deployment.

V20: Expense entry category defaults to the existing exact category name 2F.Eating Out when switching to Expense or initially loading expense categories. Preserves a valid current selection when re-rendering. Dashboard expense-by-category bars replaced with a responsive pie/doughnut chart; the Income breakdown also uses the same chart. Existing L/F/Joint spender chart retained. New Household Ledger icon assets: icon-192.png, icon-512.png, apple-touch-icon.png, and manifest.webmanifest. The site head references the icons. Service worker cache ledger-shell-v20. Deploy index.html, app.js, sw.js, manifest.webmanifest and all three PNG icons to GitHub Pages root. No SQL migration. Generated icon visual: Visual in this file was generated with Microsoft Copilot.

V21 (first usability batch): Transaction history search, L/F/Joint filtering, inclusive date-range filters, and CSV export of all matching transactions. Loads all records in pages of 500 (100,000-record safety cap), shows first 200 matches on screen for performance. CSV includes spender UUID and creator UUID. No SQL migration. The full history is retrieved on History tab opening; the dashboard remains separately paginated. Editing/deleting require a separately reviewed audited RPC and are NOT enabled yet. Better offline operation and due-payment notifications remain planned. Service worker cache ledger-shell-v21. Deploy app.js, index.html, sw.js.

V21.1 mobile spacing fix: reduced header padding, title/subtitle margins, main top padding and section top margin on screens narrower than 620px. Desktop layout unchanged. Cache key ledger-shell-v21-compact1. Deploy index.html and sw.js; no SQL changes.

Security fix v21.2 (CSV formula injection): CSV export now applies csvSafeCell to every field, including descriptions. Formula-like values (including leading whitespace/control characters and full-width markers) receive a leading tab within the quoted CSV cell, and embedded double quotes are doubled. This is a spreadsheet-oriented mitigation; the tab becomes part of the exported value and no CSV mitigation is universal across all spreadsheet applications. Test in the intended spreadsheet before trusting exports. No SQL change. Cache key ledger-shell-v21-compact2-csv. Deploy app.js and sw.js.

Widget baseline + compact mobile header: restored v21.1 compact CSS to partner-updated index.html. Preserved URL hash widget navigation in app.js. Updated cache key to ledger-shell-v21-widget-compact1. Deploy index.html, app.js, sw.js; existing manifest/icons unchanged.

Header root-cause fix: both bottom-navigation padding selectors now target body > main:last-of-type, not nested header main. This prevents the 125px bottom padding from expanding the green header. Partner widget deep links remain unchanged. Cache key ledger-shell-v21-widget-headerfix2. Deploy index.html and sw.js.

Recurring description enhancement: creation form now includes optional Description (up to 500 characters), saved to recurring_transactions.description. Existing Edit schedule form already supports p_description through ledger_manage_recurring and now has the same limit/label. Saved schedule cards display description. The existing backend disallows edits while pending occurrences exist; review them before editing. No SQL migration required because the description column and RPC parameter already exist. Cache ledger-shell-v21-widget-recdesc1. Deploy index.html, app.js, sw.js.

Security fix (sign-out): Sign out now always removes the saved login from this device, even when Supabase cannot be reached or takes over 5 seconds, and reloads the page so no household data stays in it. If the server could not be reached, the sign-in screen says other devices may still be signed in. No SQL change. Cache key ledger-shell-v21-signout1. Deploy app.js and sw.js.

V22 secure transaction editing: Editing is controlled by public.ledger_edit_transaction. Transactions gain edit_version and successful edits write public.transaction_edit_audit atomically. The RPC preserves created_by and household_id, validates categories, spenders and conversions, and rejects stale edit versions. No SQL migration files are tracked in this repository; SQL remains local and ignored. Cache key ledger-shell-v22.

V22 UI update: The Sign out control is fixed in the sticky top header across authenticated pages. History transactions are ordered newest first, with only five displayed initially and an explicit expand/collapse control.

V23 Travel Mode:
Household-owned trips support expense-only trip attribution. Travel Mode is device-scoped to the Supabase project, user and household. Active trips default new expense currency/category/trip, while income transactions clear trip attribution. The Dashboard supports All, Everyday and Travel spending views. Trips have dedicated reports and CSV exports. Transaction editing uses a v23 12-argument ledger_edit_transaction RPC while retaining the v22 11-argument wrapper for backward compatibility.
SQL migration: sql/v23_travel_mode.sql
SQL rollback: sql/v23_rollback.sql
SQL security tests: sql/v23_database_tests.sql
