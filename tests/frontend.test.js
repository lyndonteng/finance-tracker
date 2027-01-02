const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const sw=fs.readFileSync(path.join(__dirname,'..','sw.js'),'utf8');

// History must expose transaction identity and optimistic edit version data.
test('history refresh includes edit identity and version',()=>{
  assert.match(app,/const historyColumns=\['id','date','type','amount','currency','exchange_rate','rate_date','amount_sgd','category_id','spender_type','spender','created_by','description','edit_version'\]/);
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
});

test('service worker caches CSV protection and current v22 shell',()=>{
  assert.match(sw,/ledger-shell-v22/);
  assert.match(sw,/\.\/csv\.js/);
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
  assert.match(app,/historyExpanded\?'Show 5 most recent':'Show all matching transactions'/);
});
