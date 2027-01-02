const $=id=>document.getElementById(id);let db,user,household,categories=[],records=[],recovery=false,rateDate=null,rateMode='automatic',fetchSequence=0;
let editingTransaction=null,editRateDate=null,editRateMode='automatic',editFetchSequence=0;

function ensureCsvHelper(){
 if(window.HouseholdCSV)return Promise.resolve(window.HouseholdCSV);
 return new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='csv.js';
  script.onload=()=>resolve(window.HouseholdCSV);
  script.onerror=()=>reject(Error('Could not load CSV protection.'));
  document.head.append(script);
 });
}

function buildEditDialog(){
 if($('editTransaction'))return;
 const style=document.createElement('style');
 style.textContent='dialog.edit-dialog{width:min(680px,calc(100% - 24px));max-height:calc(100dvh - 24px);overflow:auto;border:0;border-radius:16px;padding:18px;box-sizing:border-box}dialog.edit-dialog::backdrop{background:#0b1f19b8}.edit-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px}.edit-actions button{margin:0}#editStatus,#editFxStatus{white-space:pre-wrap}';
 document.head.append(style);
 const dialog=document.createElement('dialog');dialog.id='editTransaction';dialog.className='edit-dialog';dialog.setAttribute('aria-labelledby','editTitle');
 const title=document.createElement('h2');title.id='editTitle';title.textContent='Edit transaction';dialog.append(title);
 const status=document.createElement('p');status.id='editStatus';status.className='muted';status.setAttribute('role','status');dialog.append(status);
 function field(labelText,id,type='text',options){
  const label=document.createElement('label');label.htmlFor=id;label.textContent=labelText;
  const control=document.createElement(type==='select'?'select':'input');control.id=id;
  if(type==='number'){control.type='number';control.min='0.01';control.step='0.01';control.inputMode='decimal'}
  if(type==='date'){control.type='date'}
  if(type==='select'&&(options||[]).forEach){for(const [value,text] of options){const option=document.createElement('option');option.value=value;option.textContent=text;control.append(option)}}
  label.append(control);dialog.append(label);return control;
 }
 field('Transaction date','editDate','date');
 const editType=field('Type','editType','select',[['expense','Expense'],['income','Income']]);
 field('Original amount','editAmount','number');
 const editCurrency=field('Currency','editCurrency','select',[['SGD','SGD'],['USD','USD'],['MYR','MYR'],['EUR','EUR'],['GBP','GBP'],['JPY','JPY'],['AUD','AUD'],['HKD','HKD'],['CNY','CNY'],['THB','THB'],['IDR','IDR'],['INR','INR'],['KRW','KRW'],['CHF','CHF'],['CAD','CAD'],['NZD','NZD']]);
 const editRate=field('Exchange rate: 1 unit = SGD','editRate','number');editRate.step='0.00000001';editRate.min='0.00000001';
 const fx=document.createElement('small');fx.id='editFxStatus';fx.setAttribute('role','status');dialog.append(fx);
 const preview=document.createElement('div');preview.className='preview';const converted=document.createElement('strong');converted.id='editConverted';converted.textContent='SGD 0.00';const rateDate=document.createElement('small');rateDate.id='editRateDate';preview.append(converted,rateDate);dialog.append(preview);
 const editCategory=field('Category','editCategory','select',[]);
 field('Spender','editSpender','select',[['26d55422-18c6-4d9e-8ab2-1ea5d0b9b864','L'],['9aa9f45b-01ea-478e-ad1b-c0f1b5cf5da4','F'],['joint','Joint']]);
 const editDescription=field('Description','editDescription','text');editDescription.maxLength=200;
 const actions=document.createElement('div');actions.className='edit-actions';
 const save=document.createElement('button');save.id='editSave';save.type='button';save.textContent='Save changes';
 const cancel=document.createElement('button');cancel.id='editCancel';cancel.type='button';cancel.className='secondary';cancel.textContent='Cancel';
 actions.append(save,cancel);dialog.append(actions);document.body.append(dialog);
 editType.onchange=()=>renderEditCategories();
 editCurrency.onchange=loadEditRate;
 $('editDate').onchange=loadEditRate;
 $('editAmount').oninput=updateEditPreview;
 editRate.oninput=()=>{
  ++editFetchSequence;
  const rate=Number(editRate.value);
  if(!editRate.value||!Number.isFinite(rate)||rate<=0){editRateDate=null;$('editFxStatus').textContent='Enter a positive exchange rate.'}
  else if($('editDate').value&&$('editDate').value<=today()){editRateDate=$('editDate').value;editRateMode='manual';$('editFxStatus').textContent='Manual rate entered.'}
  updateEditPreview();
 };
 cancel.onclick=()=>{editingTransaction=null;dialog.close()};
 save.onclick=saveEditedTransaction;
}
buildEditDialog();
const msg=s=>$('notice').textContent=s;const show=(id,on)=>$(id).classList.toggle('hidden',!on);const screen=id=>['login','request','newpass','app','history'].forEach(k=>show(k,k===id));
const today=()=>{const d=new Date(),offset=d.getTimezoneOffset();return new Date(d.getTime()-offset*60000).toISOString().slice(0,10)};
$('date').value=today();$('date').max=today();$('url').value=localStorage.getItem('sbUrl')||'';$('key').value=localStorage.getItem('sbPublishable')||'';
$('connect').onclick=async()=>{try{const url=$('url').value.trim(),key=$('key').value.trim();if(!/^https:\/\//.test(url)||!key||key.startsWith('sb_secret_'))throw Error('Enter your HTTPS project URL and publishable key only.');db=window.supabase.createClient(url,key);localStorage.setItem('sbUrl',url);localStorage.setItem('sbPublishable',key);show('setup',false);screen('login');db.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){recovery=true;screen('newpass');msg('Recovery link accepted. Set your new password.')}});const {data:{user:u}}=await db.auth.getUser();if(u&&!recovery){if(location.hash.includes('type=recovery')){recovery=true;screen('newpass')}else await ready(u)}else if(!recovery)msg('Connected. Sign in or request a password reset.')}catch(e){msg(e.message)}};
$('signin').onclick=async()=>{try{const {data,error}=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error)throw error;await ready(data.user)}catch(e){msg('Sign-in failed: '+e.message)}};
$('forgot').onclick=()=>{$('resetEmail').value=$('email').value;screen('request');msg('')};$('back').onclick=()=>{screen('login');msg('')};
$('sendReset').onclick=async()=>{try{const email=$('resetEmail').value.trim();if(!email)throw Error('Enter your email address.');const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});if(error)throw error;msg('If eligible, a reset email was requested. Check inbox and spam; avoid repeated requests.')}catch(e){msg('Reset request failed: '+e.message)}};
$('setPassword').onclick=async()=>{try{const p=$('newPassword').value;if(p.length<12)throw Error('Use at least 12 characters.');if(p!==$('confirmPassword').value)throw Error('Passwords do not match.');const {data:{session}}=await db.auth.getSession();if(!session)throw Error('Recovery session missing or expired.');const {error}=await db.auth.updateUser({password:p});if(error)throw error;recovery=false;$('newPassword').value='';$('confirmPassword').value='';await db.auth.signOut();history.replaceState(null,'',location.pathname);screen('login');msg('Password updated. Sign in with your new password.')}catch(e){msg('Could not update password: '+e.message)}};
async function ready(u){user=u;const {data:m,error:me}=await db.from('household_members').select('household_id').eq('user_id',u.id);if(me)throw me;if(m?.length!==1)throw Error('Expected exactly one household membership.');household=m[0].household_id;const {data:c,error:ce}=await db.from('categories').select('id,name,type').eq('household_id',household).order('name');if(ce)throw ce;categories=c||[];show('login',false);show('request',false);show('newpass',false);show('app',true);show('history',true);show('recurring',true);show('pending',true);show('tabs',true);show('dashboard',true);activateTab('dashboard');$('identity').textContent=u.email;renderCategories();await refresh();await loadRate();renderRecurringCategories();await loadRecurring();await loadPending();await loadDashboard();show('tabs',true);msg('Signed in. Choose a date, currency and amount.')}
function renderCategories(){const c=categories.filter(x=>x.type===$('type').value);$('category').replaceChildren(...c.map(x=>{const o=document.createElement('option');o.value=x.id;o.textContent=x.name;return o}))}$('type').onchange=renderCategories;
const MEMBER_LABELS=Object.freeze({'26d55422-18c6-4d9e-8ab2-1ea5d0b9b864':'L','9aa9f45b-01ea-478e-ad1b-c0f1b5cf5da4':'F'});
const money=n=>Number(n).toLocaleString('en-SG',{minimumFractionDigits:2,maximumFractionDigits:2});
function updatePreview(){
 const amountText=$('amount').value.trim(),rateText=$('rate').value.trim();
 const amount=Number(amountText),rate=Number(rateText),date=$('date').value;
 const valid=amountText!==''&&rateText!==''&&Number.isFinite(amount)&&amount>0&&Number.isFinite(rate)&&rate>0&&!!rateDate&&!!date&&date<=today();
 const total=amount*rate;
 $('converted').textContent=valid&&Number.isFinite(total)?'SGD '+money(Math.round(total*100)/100):'SGD —';
 $('rateDate').textContent=rateDate?'Rate date: '+rateDate+(rateMode==='manual'?' (manual rate)':' (reference rate)'):'';
 $('save').disabled=!valid||!Number.isFinite(total)||total<=0||!$('category').value;
}
async function loadRate(){
 const seq=++fetchSequence;rateDate=null;$('rate').value='';$('save').disabled=true;
 const date=$('date').value,currency=$('currency').value;
 if(!date||date>today()){$('fxStatus').textContent='Choose a transaction date on or before today.';updatePreview();return}
 if(currency==='SGD'){$('rate').value='1';rateDate=date;rateMode='automatic';$('fxStatus').textContent='SGD transaction: no conversion required.';updatePreview();return}
 rateMode='automatic';$('fxStatus').textContent='Retrieving '+currency+' to SGD rate…';updatePreview();
 try{
  const url=new URL('https://api.frankfurter.dev/v2/rate/'+encodeURIComponent(currency)+'/SGD');
  url.searchParams.set('date',date);
  const response=await fetch(url,{cache:'no-store'});
  if(!response.ok)throw Error('Exchange-rate service returned HTTP '+response.status);
  const row=await response.json();
  if(row.base!==currency||row.quote!=='SGD'||!(Number(row.rate)>0)||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||row.date>date)throw Error('No suitable historical SGD rate returned');
  if(seq!==fetchSequence)return;
  $('rate').value=String(row.rate);rateDate=row.date;
  $('fxStatus').textContent='Rate loaded for '+row.date+'. You can override it with your bank rate.';
  updatePreview();
 }catch(e){if(seq!==fetchSequence)return;$('fxStatus').textContent='Automatic rate unavailable ('+e.message+'). Enter a manual rate below.';updatePreview()}
}
$('currency').onchange=loadRate;$('date').onchange=loadRate;$('amount').oninput=updatePreview;
$('rate').oninput=()=>{fetchSequence++;const r=Number($('rate').value);if(!$('rate').value||!Number.isFinite(r)||r<=0){rateDate=null;$('fxStatus').textContent='Enter a positive exchange rate.'}else if($('date').value&&$('date').value<=today()){rateDate=$('date').value;rateMode='manual';$('fxStatus').textContent='Manual rate entered. Check the original amount and SGD preview.'}updatePreview()};
$('save').onclick=async()=>{try{const amount=Number($('amount').value),rate=Number($('rate').value),date=$('date').value,currency=$('currency').value;if(!(amount>0&&rate>0)||!rateDate||!date||date>today()||!$('category').value)throw Error('Enter a valid amount, rate, date and category.');const amountSGD=Math.round((amount*rate+Number.EPSILON)*100)/100;if(!Number.isFinite(amountSGD)||amountSGD<=0)throw Error('Converted amount must be positive.');$('save').disabled=true;const selectedSpender=$('spender').value;const joint=selectedSpender==='joint';if(!joint&&!Object.hasOwn(MEMBER_LABELS,selectedSpender))throw Error('Select L, F or Joint.');const {error}=await db.from('transactions').insert({household_id:household,date,type:$('type').value,amount,category_id:$('category').value,description:$('description').value||null,created_by:user.id,spender:joint?null:selectedSpender,spender_type:joint?'joint':'individual',currency,exchange_rate:rate,amount_sgd:amountSGD,rate_date:rateDate});if(error)throw error;$('amount').value='';$('description').value='';updatePreview();await refresh();await loadDashboard();msg('Saved '+currency+' '+money(amount)+' as SGD '+money(amountSGD)+'. '+(rateMode==='manual'?'Manual':'Reference')+' rate stored with transaction.')}catch(e){msg('Save failed: '+e.message)}finally{updatePreview()}};
async function refresh(){const {data,error}=await db.from('transactions').select('id,date,type,amount,currency,amount_sgd,exchange_rate,rate_date,category_id,spender,spender_type,description,created_by,edit_version').eq('household_id',household).order('date',{ascending:false}).limit(100);if(error)throw error;records=data||[];$('items').replaceChildren(...records.map(r=>{const a=document.createElement('article');const line=document.createElement('p');line.textContent=`${r.date} · ${r.type} · ${categories.find(c=>c.id===r.category_id)?.name||'Other'} · ${r.spender_type} · ${r.currency} ${money(r.amount)} (SGD ${money(r.amount_sgd)})`;const edit=document.createElement('button');edit.type='button';edit.textContent='Edit';edit.className='secondary';edit.onclick=()=>openEditTransaction(r);a.append(line,edit);return a}))}
$('export').onclick=async()=>{try{const cols=['date','type','amount','currency','exchange_rate','rate_date','amount_sgd','category_id','spender_type','description'];const csvApi=await ensureCsvHelper();const csv=csvApi.toCsv(cols,records);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='household-transactions.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}catch(e){msg('CSV export failed: '+e.message)}};

function renderEditCategories(){
 if(!$('editCategory'))return;
 const list=categories.filter(c=>c.type===$('editType').value);
 $('editCategory').replaceChildren(...list.map(c=>{
  const option=document.createElement('option');option.value=c.id;option.textContent=c.name;return option;
 }));
}

function updateEditPreview(){
 const amountText=$('editAmount').value.trim(),rateText=$('editRate').value.trim();
 const amount=Number(amountText),rate=Number(rateText),date=$('editDate').value;
 const valid=amountText!==''&&rateText!==''&&Number.isFinite(amount)&&amount>0&&Number.isFinite(rate)&&rate>0&&!!editRateDate&&!!date&&date<=today();
 const total=amount*rate;
 $('editConverted').textContent=valid&&Number.isFinite(total)?'SGD '+money(Math.round((total+Number.EPSILON)*100)/100):'SGD —';
 $('editRateDate').textContent=editRateDate?'Rate date: '+editRateDate+(editRateMode==='manual'?' (manual rate)':' (reference rate)'):'';
 $('editSave').disabled=!valid||!$('editCategory').value;
}

async function loadEditRate(){
 const seq=++editFetchSequence;editRateDate=null;$('editRate').value='';$('editSave').disabled=true;
 const date=$('editDate').value,currency=$('editCurrency').value;
 if(!date||date>today()){$('editFxStatus').textContent='Choose a transaction date on or before today.';updateEditPreview();return}
 if(currency==='SGD'){
  $('editRate').value='1';editRateDate=date;editRateMode='automatic';
  $('editFxStatus').textContent='SGD transaction: no conversion required.';
  updateEditPreview();return;
 }
 editRateMode='automatic';$('editFxStatus').textContent='Retrieving '+currency+' to SGD rate…';updateEditPreview();
 try{
  const url=new URL('https://api.frankfurter.dev/v2/rate/'+encodeURIComponent(currency)+'/SGD');
  url.searchParams.set('date',date);
  const response=await fetch(url,{cache:'no-store'});
  if(!response.ok)throw Error('Exchange-rate service returned HTTP '+response.status);
  const row=await response.json();
  if(row.base!==currency||row.quote!=='SGD'||!(Number(row.rate)>0)||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||row.date>date)throw Error('No suitable historical SGD rate returned');
  if(seq!==editFetchSequence)return;
  $('editRate').value=String(row.rate);editRateDate=row.date;
  $('editFxStatus').textContent='Rate loaded for '+row.date+'. You can override it with your bank rate.';
  updateEditPreview();
 }catch(e){
  if(seq!==editFetchSequence)return;
  $('editFxStatus').textContent='Automatic rate unavailable ('+e.message+'). Enter a manual rate below.';
  updateEditPreview();
 }
}

function openEditTransaction(record){
 editingTransaction=record;
 $('editDate').max=today();
 $('editDate').value=record.date||today();
 $('editType').value=record.type;
 renderEditCategories();
 $('editCategory').value=record.category_id;
 $('editAmount').value=record.amount;
 $('editCurrency').value=record.currency||'SGD';
 $('editDescription').value=record.description||'';
 $('editSpender').value=record.spender_type==='joint'?'joint':(record.spender||'joint');
 $('editStatus').textContent='Review the values carefully before saving.';
 $('editTransaction').showModal();
 editFetchSequence++;
 if((record.currency||'SGD')==='SGD'){
  $('editRate').value='1';
  editRateDate=record.date||today();
  editRateMode='automatic';
  $('editFxStatus').textContent='SGD transaction: no conversion required.';
 }else{
  $('editRate').value=String(record.exchange_rate||'');
  editRateDate=record.rate_date||null;
  editRateMode='manual';
  $('editFxStatus').textContent=editRateDate?'Existing conversion retained. Change date or currency to retrieve a different rate.':'Enter a valid historical or manual exchange rate.';
 }
 updateEditPreview();
}

async function saveEditedTransaction(){
 if(!editingTransaction)return;
 const amount=Number($('editAmount').value),rate=Number($('editRate').value);
 const date=$('editDate').value,currency=$('editCurrency').value;
 if(!(amount>0)||!Number.isFinite(rate)||rate<=0||!date||date>today()||!$('editCategory').value){
  $('editStatus').textContent='Enter a valid date, amount, currency, rate and category.';
  return;
 }
 if(currency==='SGD'&&(rate!==1||editRateDate!==date)){
  $('editStatus').textContent='For SGD, the exchange rate must be 1 and the rate date must equal the transaction date.';
  return;
 }
 if(currency!=='SGD'&&(!editRateDate||editRateDate>date)){
  $('editStatus').textContent='Enter or retrieve a valid historical exchange rate.';
  return;
 }
 const amountSGD=Math.round((amount*rate+Number.EPSILON)*100)/100;
 if(!Number.isFinite(amountSGD)||amountSGD<=0){
  $('editStatus').textContent='The converted SGD amount must be positive.';
  return;
 }
 if(!window.confirm('Save changes to this transaction? This edit will be recorded in the audit history.'))return;
 $('editSave').disabled=true;
 try{
  const spender=$('editSpender').value;
  const spenderId=spender==='joint'?null:spender;
  if(spenderId&&!Object.hasOwn(MEMBER_LABELS,spenderId))throw Error('Select L, F or Joint.');
  const args={
   p_transaction_id:editingTransaction.id,
   p_date:date,
   p_type:$('editType').value,
   p_amount:amount,
   p_currency:currency,
   p_exchange_rate:currency==='SGD'?1:rate,
   p_rate_date:currency==='SGD'?date:editRateDate,
   p_category_id:$('editCategory').value,
   p_description:$('editDescription').value||null,
   p_spender_id:spenderId,
   p_expected_edit_version:Number(editingTransaction.edit_version||0)
  };
  const {error}=await db.rpc('ledger_edit_transaction',args);
  if(error)throw error;
  $('editTransaction').close();
  editingTransaction=null;
  await refresh();
  await loadDashboard();
  msg('Transaction updated. Audit history recorded.');
 }catch(e){
  $('editStatus').textContent='Save failed: '+e.message;
  if(/changed since|stale|reload/i.test(e.message)){
   await refresh();
   $('editStatus').textContent='The transaction changed after the form opened. It was reloaded; reopen it to retry.';
  }
 }finally{
  updateEditPreview();
 }
}
$('signout').onclick=async()=>{await db.auth.signOut();show('app',false);show('history',false);show('recurring',false);show('pending',false);show('tabs',false);show('dashboard',false);screen('login');msg('Signed out.')};if($('url').value&&$('key').value)$('connect').click();if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});

// Recurring schedule creation and read-only review. Confirmation requires audited server-side function.
function renderRecurringCategories(){const options=categories.filter(c=>c.type===$('rType').value).map(c=>{const o=document.createElement('option');o.value=c.id;o.textContent=c.name;return o});$('rCategory').replaceChildren(...options)}
$('rType').onchange=renderRecurringCategories;
$('rStart').value=today();
$('rSave').onclick=async()=>{try{if(!db||!household)throw Error('Sign in first.');const amount=Number($('rAmount').value),start=$('rStart').value,end=$('rEnd').value;if(!(amount>0)||!start||!$('rCategory').value||end&&end<start)throw Error('Check amount, category and dates.');const row={household_id:household,created_by:user.id,type:$('rType').value,amount,category_id:$('rCategory').value,currency:$('rCurrency').value,frequency:$('rFrequency').value,start_date:start,next_run_date:start,end_date:end||null};const {error}=await db.from('recurring_transactions').insert(row);if(error)throw error;$('rStatus').textContent='Recurring schedule created. No transaction was posted.';await loadRecurring()}catch(e){$('rStatus').textContent='Could not create schedule: '+e.message}};
let editingRule=null;
function activateTab(name){for(const id of ['dashboard','app','pending','recurring','history'])$(id).classList.toggle('tab-hidden',id!==name);for(const b of document.querySelectorAll('#tabs button')){b.classList.toggle('active',b.dataset.tab===name);b.setAttribute('aria-pressed',String(b.dataset.tab===name))}window.scrollTo(0,0)}
for(const b of document.querySelectorAll('#tabs button'))b.onclick=()=>{activateTab(b.dataset.tab);if(b.dataset.tab==='pending')loadPending();if(b.dataset.tab==='recurring')loadRecurring();if(b.dataset.tab==='dashboard')loadDashboard()};
function editCategoryOptions(){const list=categories.filter(c=>c.type===$('eType').value);$('eCategory').replaceChildren(...list.map(c=>{const o=document.createElement('option');o.value=c.id;o.textContent=c.name;return o}))}
$('eType').onchange=editCategoryOptions;
$('eCancel').onclick=()=>show('rEditBox',false);
$('eSave').onclick=async()=>{if(!editingRule)return;const args={p_id:editingRule.id,p_action:'edit',p_amount:Number($('eAmount').value),p_type:$('eType').value,p_category_id:$('eCategory').value,p_currency:$('eCurrency').value,p_frequency:$('eFrequency').value,p_start_date:$('eStart').value,p_next_run_date:$('eNext').value,p_end_date:$('eEnd').value||null,p_description:$('eDescription').value||null};if(!window.confirm('Save changes to future recurring payments?'))return;const {error}=await db.rpc('ledger_manage_recurring',args);if(error){$('rStatus').textContent=error.message;return}show('rEditBox',false);$('rStatus').textContent='Schedule updated.';await loadRecurring()};
$('showHidden').onchange=loadRecurring;
$('rHistoryClose').onclick=()=>show('rHistory',false);
async function recurringAction(id,action){
 const wording=action==='delete'?'Permanently delete this schedule? Only schedules with NO occurrences can be deleted.':'Are you sure you want to '+action+' this schedule?';
 if(!window.confirm(wording))return;
 const {error}=await db.rpc('ledger_manage_recurring',{p_id:id,p_action:action});
 $('rStatus').textContent=error?error.message:'Schedule '+action+' completed.';
 if(!error)await loadRecurring();
}
async function viewRecurringHistory(rule){
 const {data,error}=await db.from('recurring_occurrences').select('scheduled_date,status,transaction_id,reviewed_at').eq('recurring_transaction_id',rule.id).order('scheduled_date',{ascending:false}).limit(100);
 show('rHistory',true);const box=$('rHistoryList');box.replaceChildren();
 if(error){box.textContent='Could not load history: '+error.message;return}
 const header=document.createElement('p');header.textContent=(rule.description||categories.find(c=>c.id===rule.category_id)?.name||'Schedule')+' · '+rule.currency+' '+money(rule.amount);box.append(header);
 for(const o of data||[]){const item=document.createElement('article');item.textContent=o.scheduled_date+' · '+o.status+(o.transaction_id?' · Transaction: '+o.transaction_id:'');box.append(item)}
 if(!(data||[]).length){const p=document.createElement('p');p.textContent='No occurrences recorded.';box.append(p)}
 $('rHistory').scrollIntoView({behavior:'smooth'});
}
async function loadRecurring(){
 const {data,error}=await db.from('recurring_transactions').select('id,type,amount,currency,frequency,start_date,next_run_date,end_date,category_id,description,is_active,stopped_at,hidden_at').eq('household_id',household).order('start_date',{ascending:true}).limit(100);
 if(error){$('rStatus').textContent='Could not load schedules: '+error.message;return}
 const host=$('rList');host.replaceChildren();
 const groups=[['Active',r=>r.is_active&&!r.stopped_at],['Paused',r=>!r.is_active&&!r.stopped_at],['Stopped',r=>!!r.stopped_at]];
 for(const [heading,predicate] of groups){const rules=(data||[]).filter(r=>predicate(r)&&(!$('showHidden').checked?!r.hidden_at:true));
 const title=document.createElement('h3');title.textContent=heading+' ('+rules.length+')';host.append(title);
 for(const r of rules){const el=document.createElement('article');const label=document.createElement('p');label.textContent=`${categories.find(c=>c.id===r.category_id)?.name||'Category'} · ${r.type} · ${r.currency} ${money(r.amount)} · ${r.frequency} · next ${r.next_run_date}${r.hidden_at?' · Hidden':''}`;el.append(label);
 const button=(name,fn,secondary=true)=>{const b=document.createElement('button');b.textContent=name;if(secondary)b.className='secondary';b.onclick=fn;el.append(b)};
 button('View history',()=>viewRecurringHistory(r));
 if(!r.stopped_at){button('Edit',()=>{editingRule=r;$('eAmount').value=r.amount;$('eType').value=r.type;editCategoryOptions();$('eCategory').value=r.category_id;$('eCurrency').value=r.currency;$('eFrequency').value=r.frequency;$('eStart').value=r.start_date;$('eNext').value=r.next_run_date;$('eEnd').value=r.end_date||'';$('eDescription').value=r.description||'';show('rEditBox',true);$('rEditBox').scrollIntoView({behavior:'smooth'})});button(r.is_active?'Pause':'Resume',()=>recurringAction(r.id,r.is_active?'pause':'resume'));button('Stop',()=>recurringAction(r.id,'stop'))}
 else{button(r.hidden_at?'Unhide':'Hide',()=>recurringAction(r.id,r.hidden_at?'unhide':'hide'));button('Delete if empty',()=>recurringAction(r.id,'delete'))}
 host.append(el)}
 if(!rules.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='None';host.append(empty)}
 }
}
// Due-payment review. Server-side RPC performs membership and status checks atomically.
$('reloadPending').onclick=loadPending;
async function loadPending(){
 if(!db||!household)return;
 $('pendingStatus').textContent='Checking for due payments…';
 try{
  const {error:genError}=await db.rpc('ledger_generate_due');if(genError)throw genError;
  const {data:rules,error:ruleError}=await db.from('recurring_transactions').select('id,household_id,type,amount,currency,frequency,category_id,description').eq('household_id',household);
  if(ruleError)throw ruleError;
  const byId=new Map((rules||[]).map(r=>[r.id,r]));
  const {data:items,error:itemError}=await db.from('recurring_occurrences').select('id,recurring_transaction_id,scheduled_date,status').eq('status','pending').lte('scheduled_date',today()).order('scheduled_date',{ascending:true}).limit(100);
  if(itemError)throw itemError;
  const due=(items||[]).filter(o=>byId.has(o.recurring_transaction_id));
  const host=$('pendingList');host.replaceChildren();
  for(const occurrence of due){
   const rule=byId.get(occurrence.recurring_transaction_id);
   const card=document.createElement('article');
   const title=document.createElement('strong');title.textContent=categories.find(c=>c.id===rule.category_id)?.name||rule.description||'Recurring payment';card.append(title);
   const info=document.createElement('p');info.textContent=`${rule.type} · ${rule.currency} ${money(rule.amount)} · Due ${occurrence.scheduled_date}`;card.append(info);
   const spender=document.createElement('select');for(const [value,label] of [['joint','Joint'],['26d55422-18c6-4d9e-8ab2-1ea5d0b9b864','L'],['9aa9f45b-01ea-478e-ad1b-c0f1b5cf5da4','F']]){const opt=document.createElement('option');opt.value=value;opt.textContent=label;spender.append(opt)}card.append(spender);
   const preview=document.createElement('small');preview.textContent=rule.currency==='SGD'?'SGD '+money(rule.amount):'Fetching reference rate…';card.append(preview);
   let fx={rate:1,date:occurrence.scheduled_date};
   const rateInput=document.createElement('input');rateInput.type='number';rateInput.step='any';rateInput.min='0.00000001';rateInput.placeholder='SGD per '+rule.currency;
   if(rule.currency!=='SGD'){
    const label=document.createElement('label');label.textContent='Exchange rate (SGD per '+rule.currency+')';card.append(label,rateInput);
    fx=null;
    rateInput.oninput=()=>{const r=Number(rateInput.value);fx=Number.isFinite(r)&&r>0?{rate:r,date:occurrence.scheduled_date}:null;preview.textContent=fx?'SGD '+money(rule.amount*r)+' (manual rate)':'Enter a valid rate';};
    try{
     const url=new URL('https://api.frankfurter.dev/v2/rate/'+encodeURIComponent(rule.currency)+'/SGD');url.searchParams.set('date',occurrence.scheduled_date);
     const res=await fetch(url,{cache:'no-store'});if(!res.ok)throw Error('HTTP '+res.status);
     const row=await res.json();if(row.base!==rule.currency||row.quote!=='SGD'||!(Number(row.rate)>0)||row.date>occurrence.scheduled_date)throw Error('Invalid reference rate');
     fx={rate:Number(row.rate),date:row.date};rateInput.value=String(row.rate);preview.textContent='≈ SGD '+money(rule.amount*fx.rate)+' · rate date '+fx.date;
    }catch(e){preview.textContent='Rate unavailable. Enter your bank rate manually.'}
   }
   const confirm=document.createElement('button');confirm.textContent='Confirm';
   const skip=document.createElement('button');skip.textContent='Skip';skip.className='secondary';
   const run=async(action)=>{
    if(action==='confirm'&&!fx){alert('Enter a valid SGD exchange rate first.');return}
    const verb=action==='confirm'?'record this payment as a transaction':'skip this payment';
    if(!window.confirm('Are you sure you want to '+verb+'?'))return;
    confirm.disabled=true;skip.disabled=true;
    try{
     const params={p_occurrence_id:occurrence.id,p_action:action,p_spender_id:spender.value==='joint'?null:spender.value};
     if(action==='confirm'&&rule.currency!=='SGD'){params.p_exchange_rate=fx.rate;params.p_rate_date=fx.date}
     const {error}=await db.rpc('ledger_review_occurrence_v18',params);if(error)throw error;
     $('pendingStatus').textContent=action==='confirm'?'Payment confirmed and recorded.':'Payment skipped.';
     await refresh();await loadDashboard();await loadPending();
    }catch(e){$('pendingStatus').textContent='Could not review payment: '+e.message;confirm.disabled=false;skip.disabled=false}
   };
   confirm.onclick=()=>run('confirm');skip.onclick=()=>run('skip');card.append(confirm,skip);host.append(card);
  }
  if(!due.length){host.textContent='No payments currently due.';$('pendingStatus').textContent='All caught up.'}
  else $('pendingStatus').textContent=due.length+' payment(s) awaiting review.';
 }catch(e){$('pendingStatus').textContent='Could not load pending payments: '+e.message}
}

// Dashboard: page through all matching transactions for the selected month, not just the recent 100.
$('dashMonth').value=today().slice(0,7);
$('dashMonth').addEventListener('change',loadDashboard);
$('dashFrom').value=today().slice(0,7)+'-01';$('dashTo').value=today();
$('dashPeriod').onchange=()=>{show('dashCustom',$('dashPeriod').value==='custom');show('dashMonthBox',$('dashPeriod').value==='month');loadDashboard()};
$('dashFrom').onchange=loadDashboard;$('dashTo').onchange=loadDashboard;
$('dashView').onchange=()=>{if(window.dashboardCache)renderDashBreakdown(window.dashboardCache)};
$('dashReload').onclick=loadDashboard;
const sgd=n=>'S$'+money(n);
function dashRows(target,entries){const box=$(target);box.replaceChildren();if(!entries.length){const empty=document.createElement('p');empty.className='empty-note';empty.textContent='No matching transactions for this period.';box.append(empty);return}const maximum=Math.max(...entries.map(x=>x[1]),0);for(const [name,value] of entries){const row=document.createElement('div');row.className='breakdown-row';const label=document.createElement('div');label.className='breakdown-label';const left=document.createElement('span');left.textContent=name;const right=document.createElement('span');right.textContent=sgd(value);label.append(left,right);const track=document.createElement('div');track.className='bar-track';const bar=document.createElement('div');bar.className='bar-fill';bar.style.width=(maximum?Math.min(100,value/maximum*100):0)+'%';track.append(bar);row.append(label,track);box.append(row)}}
  function renderSpenderPie(spenders){
   const host=$('dashSpenders');host.replaceChildren();
   const items=[['L',Number(spenders.get('L')||0),'#16816d'],['F',Number(spenders.get('F')||0),'#e6a34a'],['Joint',Number(spenders.get('Joint')||0),'#6a83ce']];
   const unknown=Number(spenders.get('Unknown individual')||0);
   if(unknown>0)items.push(['Unknown individual',unknown,'#8b8f99']);
   const total=items.reduce((sum,item)=>sum+item[1],0);
   if(total<=0){const note=document.createElement('p');note.className='empty-note';note.textContent='No expenses for this period.';host.append(note);return}
   const layout=document.createElement('div');layout.className='spender-pie-layout';
   const pie=document.createElement('div');pie.className='spender-pie';pie.setAttribute('role','img');
   pie.setAttribute('aria-label',items.map(([label,amount])=>label+': '+sgd(amount)+' ('+(amount/total*100).toFixed(1)+'%)').join('; '));
   let cursor=0;const segments=[];
   for(const [label,amount,color] of items){if(amount<=0)continue;const end=cursor+amount/total*100;segments.push(color+' '+cursor.toFixed(5)+'% '+end.toFixed(5)+'%');cursor=end}
   pie.style.background='conic-gradient('+segments.join(',')+')';
   const centre=document.createElement('div');centre.className='spender-pie-centre';
   const caption=document.createElement('small');caption.textContent='Total expenses';
   const figure=document.createElement('strong');figure.textContent=sgd(total);centre.append(caption,figure);pie.append(centre);
   const legend=document.createElement('div');legend.className='spender-pie-legend';
   for(const [label,amount,color] of items){const row=document.createElement('div');row.className='spender-legend-row';const swatch=document.createElement('span');swatch.className='spender-swatch';swatch.style.backgroundColor=color;const name=document.createElement('span');name.textContent=label;const value=document.createElement('strong');value.textContent=sgd(amount)+' · '+(amount/total*100).toFixed(1)+'%';row.append(swatch,name,value);legend.append(row)}
   layout.append(pie,legend);host.append(layout);
  }
let dashRequest=0;
async function loadDashboard(){
 if(!db||!household)return;
 const request=++dashRequest,month=$('dashMonth').value;
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)){$('dashStatus').textContent='Choose a valid reporting month.';return}
 const [year,m]=month.split('-').map(Number);let start=month+'-01',next=new Date(Date.UTC(year,m,1)).toISOString().slice(0,10);
 const period=$('dashPeriod').value;
 if(period==='three'){start=new Date(Date.UTC(year,m-3,1)).toISOString().slice(0,10)}
 if(period==='year'){start=year+'-01-01'}
 if(period==='custom'){start=$('dashFrom').value;const end=$('dashTo').value;if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||start>end){$('dashStatus').textContent='Choose a valid date range.';return}const d=new Date(end+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+1);next=d.toISOString().slice(0,10)}
 $('dashStatus').textContent='Loading monthly totals…';
 try{
  const all=[];let offset=0;
  while(true){
   const {data,error}=await db.from('transactions').select('id,date,type,amount_sgd,category_id,spender_type,spender').eq('household_id',household).gte('date',start).lt('date',next).order('id',{ascending:true}).range(offset,offset+499);
   if(error)throw error;if(request!==dashRequest)return;
   const rows=data||[];all.push(...rows);if(rows.length<500)break;offset+=500;
   if(offset>=10000)throw Error('Too many transactions for the browser dashboard. Use a server-side aggregate for larger datasets.');
  }
  let income=0,expense=0;const cats=new Map(),incomeCats=new Map(),spenders=new Map([['L',0],['F',0],['Joint',0]]);
  for(const r of all){const amount=Number(r.amount_sgd);if(!Number.isFinite(amount)||amount<0)throw Error('A transaction has an invalid SGD amount.');if(r.type==='income'){income+=amount;const name=categories.find(c=>c.id===r.category_id)?.name||'Uncategorised';incomeCats.set(name,(incomeCats.get(name)||0)+amount)}else if(r.type==='expense'){expense+=amount;const name=categories.find(c=>c.id===r.category_id)?.name||'Uncategorised';cats.set(name,(cats.get(name)||0)+amount);const who=r.spender_type==='joint'?'Joint':(MEMBER_LABELS[r.spender]||'Unknown individual');spenders.set(who,(spenders.get(who)||0)+amount)}}
  if(request!==dashRequest)return;
  $('dashIncome').textContent=sgd(income);$('dashExpense').textContent=sgd(expense);$('dashNet').textContent=sgd(income-expense);$('dashCount').textContent=String(all.length);
  window.dashboardCache={cats,incomeCats};renderDashBreakdown(window.dashboardCache);renderSpenderPie(spenders);
  $('dashStatus').textContent='Showing '+start+' to '+new Date(new Date(next+'T00:00:00Z').getTime()-86400000).toISOString().slice(0,10)+' · '+all.length+' saved transactions.';
 }catch(e){if(request===dashRequest)$('dashStatus').textContent='Dashboard could not load: '+e.message}
}

function renderDashBreakdown({cats,incomeCats}){const isIncome=$('dashView').value==='income';$('dashBreakTitle').textContent=isIncome?'Income by category':'Expenses by category';dashRows('dashCategories',[...(isIncome?incomeCats:cats)].sort((a,b)=>b[1]-a[1]));}
