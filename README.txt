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
