const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const calculateExpression=require('../calculator.js');

const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const sw=fs.readFileSync(path.join(__dirname,'..','sw.js'),'utf8');

// History must expose transaction identity and optimistic edit version data.
test('history refresh includes edit identity and version',()=>{
  assert.match(app,/const historyColumns=\['id','date','type','amount','currency','exchange_rate','rate_date','amount_sgd','category_id','spender_type','spender','created_by','description','edit_version','trip_id'\]/);
});

test('history is newest-first with creation-time tie breaking',()=>{
  assert.match(app,/select\(\[\.\.\.historyColumns,'created_at'\]\.join\(','\)\)/);
  assert.match(app,/order\('date',\{ascending:false\}\)\.order\('created_at',\{ascending:false\}\)\.order\('id',\{ascending:false\}\)/);
  const filtered=app.match(/function filteredHistory\(\)\{([\s\S]*?)\n\}/)?.[1]||'';
  assert.doesNotMatch(filtered,/\.sort\(/);
});

test('new entries default spender to the logged-in user',()=>{
  assert.match(app,/function defaultSpenderId\(\)\{return user&&Object\.hasOwn\(MEMBER_LABELS,user\.id\)\?user\.id:'joint'\}/);
  assert.match(app,/user=u;\s*\$\('spender'\)\.value=defaultSpenderId\(\)/);
  assert.match(app,/\$\('spender'\)\.value=defaultSpenderId\(\);transactionFormDirty=false/);
});

test('calculator handles precedence, parentheses and invalid arithmetic safely',()=>{
  assert.equal(calculateExpression('1.25 + 2 * (3 - 1)'),5.25);
  assert.equal(calculateExpression('-4 + 10 ÷ 2'),1);
  assert.throws(()=>calculateExpression('1 / 0'),/divide by zero/);
  assert.throws(()=>calculateExpression('1 + alert(1)'),/valid arithmetic expression|syntax/);
});

test('calculator dialog and utility keys have dark-mode colors',()=>{
  assert.match(index,/dialog#amountCalculator\{background:#1c302a;color:#e7f6ef/);
  assert.match(index,/dialog#amountCalculator \.calculator-result\{background:#263f36/);
  assert.match(index,/dialog#amountCalculator \.calculator-grid button\[data-calculator-action="clear"\]/);
});

test('Travel header toggle opens or deactivates Travel Mode',()=>{
  assert.match(index,/id="headerTravel"/);
  assert.match(app,/\$\(.*headerTravel.*onclick/);
  assert.match(app,/activateTab\('travel'\)/);
  assert.match(app,/clearActiveTrip\(\)/);
});

test('Travel activation removes hidden and tab-hidden state',()=>{
  assert.match(app,/show\(id,id===name\)/);
  assert.match(app,/show\('travel',true\)/);
});

test('History export can be filtered by trip',()=>{
  assert.match(index,/id="historyTrip"/);
  assert.match(app,/trip==='everyday'/);
  assert.match(app,/r\.trip_id===trip/);
  assert.match(app,/populateHistoryTripFilter/);
});

test('active trip sets expense currency on fresh transaction forms',()=>{
  assert.match(app,/function prepareFreshTransactionForm/);
  assert.match(app,/active\.default_currency/);
  assert.match(app,/\$\(.*currency.*\)\.value=active\.default_currency/);
});

test('history Edit control opens the edit dialog',()=>{
  assert.match(app,/edit\.textContent='Edit'/);
  assert.match(app,/edit\.setAttribute\('aria-label','Edit transaction on '/);
  assert.match(app,/edit\.onclick=\(\)=>openEditTransaction\(r\)/);
  assert.match(app,/ledger_edit_transaction/);
});

test('edit save requires confirmation and handles stale edits',()=>{
  assert.match(app,/window\.confirm\('Save changes to this transaction/);
  assert.match(app,/p_expected_edit_version/);
  assert.match(app,/changed since/);
});

test('edit dialog is cancelable and has mobile-safe dialog markup',()=>{
  assert.match(index,/id="editTransaction"/);
  assert.match(app,/editingTransaction=null;\$\('editTransaction'\)\.close\(\)/);
  assert.match(index,/width:min\(680px,calc\(100% - 24px\)\)/);
});

test('index loads CSV protection before application code',()=>{
  assert.match(index,/csv\.js/);
  assert.ok(index.indexOf('csv.js')<index.indexOf('app.js'));
  assert.ok(index.indexOf('calculator.js')<index.indexOf('app.js'));
  assert.match(index,/id="amountCalculator"/);
  assert.match(app,/amountLabel\.before\(controls\);controls\.append\(amountLabel,trigger\)/);
});

test('service worker caches CSV and calculator tools in current v25 shell',()=>{
  assert.match(sw,/ledger-shell-v25/);
  assert.match(sw,/\.\/csv\.js/);
  assert.match(sw,/\.\/calculator\.js/);
});

test('transaction form uses tablet grid and calculator inline controls',()=>{
  assert.match(index,/@media\(min-width:760px\)/);
  assert.match(index,/#app:not\(\.hidden\)\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(app,/controls\.className='amount-entry-controls'/);
  assert.match(index,/\.amount-entry-controls\{grid-column:1\/-1;display:grid/);
});

test('password recovery widget deep-link behavior remains intact',()=>{
  assert.match(app,/location\.hash\.includes\('type=recovery'\)/);
  assert.match(app,/history\.replaceState\(null,'',location\.pathname\)/);
});

test('persistent header sign-out is present',()=>{
  assert.match(index,/id="headerSignout"/);
  assert.match(app,/headerSignout.*disabled/);
  assert.match(app,/show\('headerSignout',true\)/);
});

test('history defaults to five and exposes expand control',()=>{
  assert.match(index,/id="historyExpand"/);
  assert.match(app,/rows\.slice\(0,5\)/);
  assert.match(app,/historyExpanded\?'Show only 5 most recent':'Show more than 5'/);
});

test('Travel Mode UI and trip controls are present',()=>{
  assert.match(index,/id="travel"/);
  assert.match(index,/id="transactionTrip"/);
  assert.match(index,/id="editTrip"/);
  assert.match(app,/ledger_create_trip/);
  assert.match(app,/ledger_edit_trip/);
  assert.match(app,/ledger_archive_trip/);
});

test('Travel Mode lists selectable trips before creation and separates archived trips',()=>{
  assert.ok(index.indexOf('id="tripList"')<index.indexOf('id="tripName"'));
  assert.match(index,/id="archivedTripGroup"[^>]*>[\s\S]*id="archivedTripList"/);
  assert.match(app,/const list=trip\.archived_at\?\$\('archivedTripList'\):\$\('tripList'\)/);
  assert.match(app,/if\(!trip\.archived_at\)\{\s*const activate=/);
});

test('Travel Mode defaults expenses and clears income trip attribution',()=>{
  assert.match(app,/tripId=\$\(.*type.*===.expense/);
  assert.match(app,/trip_id:tripId/);
  assert.match(app,/p_trip_id:tripId/);
  assert.match(app,/if\(\$\(.*type.*value==='income'\)/);
});

test('dashboard and history include trip attribution',()=>{
  assert.match(app,/dashSpendingView/);
  assert.match(app,/r\.trip_id==null/);
  assert.match(app,/r\.trip_id!=null/);
  assert.match(app,/trip_name/);
  assert.match(app,/openTripDashboard/);
});

test('dashboard current-trip filter toggles in place and shows only active-trip expenses',()=>{
  assert.match(app,/dashTripFilterButton\.id='dashTripFilter'/);
  assert.match(app,/currentTripDashboardFilter=!currentTripDashboardFilter;\s*updateDashboardTripFilter\(\)/);
  assert.match(app,/if\(tripFilter\)return r\.type==='expense'&&r\.trip_id===tripFilter\.id/);
  assert.match(app,/button\.disabled=!active/);
  assert.match(app,/Current trip filter: On/);
  assert.match(app,/if\(previousTripId!==dashboardFilterTripId\)loadDashboard\(\)/);
});

test('view travel dashboard returns to overview with that trip filter enabled',()=>{
  assert.match(app,/view\.textContent='View travel dashboard';view\.onclick=\(\)=>viewTripDashboard\(trip\)/);
  assert.match(app,/function viewTripDashboard\(trip\)[\s\S]*currentTripDashboardFilter=true;\s*dashboardFilterTripId=trip\.id;[\s\S]*activateTab\('dashboard'\);[\s\S]*loadDashboard\(\)/);
  assert.match(app,/if\(trip\.archived_at\)\{view\.textContent='Open trip report'/);
});

test('v23 editing supplies trip_id by name',()=>{
  assert.match(app,/p_trip_id:tripId/);
  assert.match(app,/p_expected_edit_version:Number\(editingTransaction\.edit_version\|\|0\)/);
});

test('v23 trigger function is not granted to app users',()=>{
  const fs=require('node:fs');
  const migration=fs.readFileSync(require('node:path').join(__dirname,'..','sql','v23_travel_mode.sql'),'utf8');
  assert.match(migration,/REVOKE ALL ON FUNCTION public\.ledger_validate_transaction_trip\(\)[\s\S]*FROM PUBLIC, anon, authenticated/);
  assert.match(migration,/CREATE TRIGGER ledger_validate_transaction_trip/);
});

test('v23 trip creation selects household UUID without min(uuid)',()=>{
  const fs=require('node:fs');
  const migration=fs.readFileSync(require('node:path').join(__dirname,'..','sql','v23_travel_mode.sql'),'utf8');
  assert.match(migration,/SELECT count\(\*\),\s*\(array_agg\(hm\.household_id\)\)\[1\]/);
  assert.doesNotMatch(migration,/min\(hm\.household_id\)/);
});
