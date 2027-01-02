const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const sw=fs.readFileSync(path.join(__dirname,'..','sw.js'),'utf8');

test('history refresh selects edit identity and version',()=>{
  assert.match(app,/select\('id,date,type,amount,currency,amount_sgd,exchange_rate,rate_date,category_id,spender,spender_type,description,created_by,edit_version'/);
});

test('history Edit control opens the edit dialog',()=>{
  assert.match(app,/edit\.textContent='Edit'/);
  assert.match(app,/edit\.onclick=\(\)=>openEditTransaction\(r\)/);
  assert.match(app,/ledger_edit_transaction/);
});

test('edit save requires confirmation and handles stale edits',()=>{
  assert.match(app,/window\.confirm\('Save changes to this transaction/);
  assert.match(app,/p_expected_edit_version/);
  assert.match(app,/changed since/);
});

test('edit dialog is cancelable and has mobile-safe dialog markup',()=>{
  assert.match(app,/document\.createElement\('dialog'\)/);
  assert.match(app,/cancel\.onclick=\(\)=>\{editingTransaction=null;dialog\.close\(\)\}/);
  assert.match(app,/width:min\(680px,calc\(100% - 24px\)\)/);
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
