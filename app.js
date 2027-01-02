// Shared DOM helpers and application state.
// These variables hold the active Supabase client, authenticated user,
// household context, category data, history records and exchange-rate state.
const $=id=>document.getElementById(id);
let db,user,household,categories=[],records=[],trips=[],activeTripId=null,authKey=null,recovery=false;
let currentTripDashboardFilter=false;
let dashboardFilterTripId=null;
let rateDate=null,rateMode='automatic',fetchSequence=0;
let editingTransaction=null,editRateDate=null,editRateMode='automatic',editFetchSequence=0;
let transactionFormDirty=false;

// UI helpers show or hide sections and write status messages safely.
const msg=s=>$('notice').textContent=s;
const show=(id,on)=>$(id).classList.toggle('hidden',!on);
const screen=id=>['login','request','newpass','app','history','travel','dashboard','pending','recurring'].forEach(k=>show(k,k===id));

// Return today's local date in the YYYY-MM-DD format used by date inputs.
const today=()=>{const d=new Date(),offset=d.getTimezoneOffset();return new Date(d.getTime()-offset*60000).toISOString().slice(0,10)};
$('date').value=today();$('date').max=today();$('url').value=localStorage.getItem('sbUrl')||'';$('key').value=localStorage.getItem('sbPublishable')||'';
$('connect').onclick=async()=>{try{const url=$('url').value.trim(),key=$('key').value.trim();if(!/^https:\/\//.test(url)||!key||key.startsWith('sb_secret_'))throw Error('Enter your HTTPS project URL and publishable key only.');authKey='sb-'+new URL(url).hostname.split('.')[0]+'-auth-token';db=window.supabase.createClient(url,key,{auth:{storageKey:authKey}});localStorage.setItem('sbUrl',url);localStorage.setItem('sbPublishable',key);show('setup',false);screen('login');db.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){recovery=true;screen('newpass');msg('Recovery link accepted. Set your new password.')}});const {data:{user:u}}=await db.auth.getUser();if(u&&!recovery){if(location.hash.includes('type=recovery')){recovery=true;screen('newpass')}else await ready(u)}else if(!recovery)msg(takeSignOutNote()||'Connected. Sign in or request a password reset.')}catch(e){msg(e.message)}};
$('signin').onclick=async()=>{try{const {data,error}=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error)throw error;await ready(data.user)}catch(e){msg('Sign-in failed: '+e.message)}};
$('forgot').onclick=()=>{$('resetEmail').value=$('email').value;screen('request');msg('')};$('back').onclick=()=>{screen('login');msg('')};
$('sendReset').onclick=async()=>{try{const email=$('resetEmail').value.trim();if(!email)throw Error('Enter your email address.');const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});if(error)throw error;msg('If eligible, a reset email was requested. Check inbox and spam; avoid repeated requests.')}catch(e){msg('Reset request failed: '+e.message)}};
$('setPassword').onclick=async()=>{try{const p=$('newPassword').value;if(p.length<12)throw Error('Use at least 12 characters.');if(p!==$('confirmPassword').value)throw Error('Passwords do not match.');const {data:{session}}=await db.auth.getSession();if(!session)throw Error('Recovery session missing or expired.');const {error}=await db.auth.updateUser({password:p});if(error)throw error;recovery=false;$('newPassword').value='';$('confirmPassword').value='';await db.auth.signOut();history.replaceState(null,'',location.pathname);screen('login');msg('Password updated. Sign in with your new password.')}catch(e){msg('Could not update password: '+e.message)}};
// Authentication: verify household membership and initialize signed-in sections.
async function ready(u){
 user=u;
 $('spender').value=defaultSpenderId();
 const {data:m,error:me}=await db.from('household_members').select('household_id').eq('user_id',u.id);
 if(me)throw me;
 if(m?.length!==1)throw Error('Expected exactly one household membership.');
 household=m[0].household_id;
 const {data:c,error:ce}=await db.from('categories').select('id,name,type').eq('household_id',household).order('name');
 if(ce)throw ce;
 categories=c||[];
 show('login',false);show('request',false);show('newpass',false);
 show('app',true);show('history',true);show('recurring',true);show('pending',true);
 show('travel',true);
 show('tabs',true);show('dashboard',true);show('headerSignout',true);show('headerTravel',true);
 openLinkedTab('dashboard');
 $('identity').textContent=u.email;
 renderCategories();
 await loadTrips();
 await refresh();
 await loadRate();
 renderRecurringCategories();
 await loadRecurring();
 await loadPending();
 await loadDashboard();
 show('tabs',true);
 msg('Signed in. Choose a date, currency and amount.');
}
function renderCategories(){
 const c=categories.filter(x=>x.type===$('type').value);
 const previous=$('category').value;
 $('category').replaceChildren(...c.map(x=>{
  const o=document.createElement('option');o.value=x.id;o.textContent=x.name;return o;
 }));
 if(c.some(x=>x.id===previous))$('category').value=previous;
 else if($('type').value==='expense'){
  const preferred=c.find(x=>x.name.trim().toLowerCase()==='2f.eating out');
  if(preferred)$('category').value=preferred.id;
 }
 updateTransactionTripSelection();
 updatePreview();
}
$('type').onchange=renderCategories;
// Household member IDs map to short labels used throughout the interface.
const MEMBER_LABELS=Object.freeze({'26d55422-18c6-4d9e-8ab2-1ea5d0b9b864':'L','9aa9f45b-01ea-478e-ad1b-c0f1b5cf5da4':'F'});
function defaultSpenderId(){return user&&Object.hasOwn(MEMBER_LABELS,user.id)?user.id:'joint'}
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
// Currency conversion: retrieve a historical Frankfurter rate or prepare manual entry.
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
function setupAmountCalculator(){
 const trigger=document.createElement('button');trigger.type='button';trigger.className='secondary';trigger.textContent='Calculator';trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls','amountCalculator');
 $('amount').closest('label').after(trigger);
 const dialog=$('amountCalculator'),expression=$('calculatorExpression'),result=$('calculatorResult'),status=$('calculatorStatus'),use=$('calculatorUse');
 function evaluate(){
  try{
   const value=calculateExpression(expression.value);
   expression.dataset.result=String(value);result.value=String(value);result.textContent=String(value);status.textContent='Result ready.';use.disabled=value<=0;
  }catch(error){
   delete expression.dataset.result;result.value='';result.textContent='';status.textContent=error.message;use.disabled=true;
  }
 }
 trigger.onclick=()=>{expression.value=$('amount').value;delete expression.dataset.result;result.value='';result.textContent='';status.textContent='Enter a calculation, then choose =.';use.disabled=true;dialog.showModal();expression.focus()};
 expression.addEventListener('input',()=>{delete expression.dataset.result;result.value='';result.textContent='';status.textContent='Enter a calculation, then choose =.';use.disabled=true});
 expression.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();evaluate()}});
 $('calculatorKeys').addEventListener('click',event=>{
  const key=event.target.closest('button');if(!key)return;
  const action=key.dataset.calculatorAction;
  if(action==='clear')expression.value='';
  else if(action==='backspace')expression.value=expression.value.slice(0,-1);
  else if(action==='evaluate'){evaluate();return}
  else expression.value+=key.dataset.calculatorKey||'';
  expression.dispatchEvent(new Event('input',{bubbles:true}));
 });
 use.onclick=()=>{
  const value=Number(expression.dataset.result);
  if(!Number.isFinite(value)||value<=0)return;
  $('amount').value=String(value);transactionFormDirty=true;
  $('amount').dispatchEvent(new Event('input',{bubbles:true}));dialog.close();$('amount').focus();
 };
 $('calculatorCancel').onclick=()=>dialog.close();
}
setupAmountCalculator();
$('rate').oninput=()=>{fetchSequence++;const r=Number($('rate').value);if(!$('rate').value||!Number.isFinite(r)||r<=0){rateDate=null;$('fxStatus').textContent='Enter a positive exchange rate.'}else if($('date').value&&$('date').value<=today()){rateDate=$('date').value;rateMode='manual';$('fxStatus').textContent='Manual rate entered. Check the original amount and SGD preview.'}updatePreview()};
$('save').onclick=async()=>{
 try{
  const amount=Number($('amount').value),rate=Number($('rate').value),date=$('date').value,currency=$('currency').value;
  if(!(amount>0&&rate>0)||!rateDate||!date||date>today()||!$('category').value)throw Error('Enter a valid amount, rate, date and category.');
  const amountSGD=Math.round((amount*rate+Number.EPSILON)*100)/100;
  if(!Number.isFinite(amountSGD)||amountSGD<=0)throw Error('Converted amount must be positive.');
  $('save').disabled=true;
  const selectedSpender=$('spender').value;
  const joint=selectedSpender==='joint';
  if(!joint&&!Object.hasOwn(MEMBER_LABELS,selectedSpender))throw Error('Select L, F or Joint.');
  const tripId=$('type').value==='expense'?($('transactionTrip').value||null):null;
  const {error}=await db.from('transactions').insert({
   household_id:household,date,type:$('type').value,amount,category_id:$('category').value,
   description:$('description').value||null,created_by:user.id,
   spender:joint?null:selectedSpender,spender_type:joint?'joint':'individual',
   currency,exchange_rate:rate,amount_sgd:amountSGD,rate_date:rateDate,trip_id:tripId
  });
  if(error)throw error;
  $('amount').value='';$('description').value='';$('spender').value=defaultSpenderId();transactionFormDirty=false;
  updatePreview();await refresh();await loadDashboard();
  msg('Saved '+currency+' '+money(amount)+' as SGD '+money(amountSGD)+'. '+(rateMode==='manual'?'Manual':'Reference')+' rate stored with transaction.');
 }catch(e){msg('Save failed: '+e.message)}finally{updatePreview()}
};
// History: full results are loaded in pages, filtered in the browser, and displayed
// with a five-row default and an explicit expand/collapse control.
let historyRows=[],historyLoaded=false,historyLoading=false,historyExpanded=false;
const historyColumns=['id','date','type','amount','currency','exchange_rate','rate_date','amount_sgd','category_id','spender_type','spender','created_by','description','edit_version','trip_id'];
function historySpender(row){return row.spender_type==='joint'?'Joint':(MEMBER_LABELS[row.spender]||'Unknown')}
function tripName(tripId){return trips.find(t=>t.id===tripId)?.name||''}
function filteredHistory(){
 const text=$('historySearch').value.trim().toLowerCase(),who=$('historySpender').value,trip=$('historyTrip')?.value||'',from=$('historyFrom').value,to=$('historyTo').value;
 return historyRows.filter(r=>(!from||r.date>=from)&&(!to||r.date<=to)&&(!who||historySpender(r)===who)&&(!trip||(trip==='everyday'?r.trip_id==null:r.trip_id===trip))&&(!text||[r.description,r.date,r.currency,r.type,categories.find(c=>c.id===r.category_id)?.name,historySpender(r),tripName(r.trip_id)].some(v=>String(v||'').toLowerCase().includes(text))))
  .sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(b.created_at||'').localeCompare(String(a.created_at||''))||String(b.id||'').localeCompare(String(a.id||'')));
}
function renderHistory(){
 const rows=filteredHistory(),host=$('items');host.replaceChildren();
 const visible=historyExpanded?rows.slice(0,200):rows.slice(0,5);
 $('historyStatus').textContent=rows.length+' matching transactions of '+historyRows.length+' loaded.';
 for(const r of visible){
  const a=document.createElement('article');const line=document.createElement('p');
  line.textContent=`${r.date} · ${r.type} · ${categories.find(c=>c.id===r.category_id)?.name||'Other'} · ${historySpender(r)} · ${r.currency} ${money(r.amount)} (SGD ${money(r.amount_sgd)})${r.trip_id?' · Trip: '+(tripName(r.trip_id)||r.trip_id):''}${r.description?' · '+r.description:''}`;
  const edit=document.createElement('button');edit.type='button';edit.textContent='Edit';edit.className='secondary';edit.setAttribute('aria-label','Edit transaction on '+r.date);edit.onclick=()=>openEditTransaction(r);a.append(line,edit);host.append(a);
 }
 const expand=$('historyExpand');
 if(rows.length<=5){expand.classList.add('hidden')}
 else{expand.classList.remove('hidden');expand.textContent=historyExpanded?'Show 5 most recent':'Show all matching transactions';expand.setAttribute('aria-expanded',String(historyExpanded))}
 if(historyExpanded&&rows.length>200){const p=document.createElement('p');p.className='muted';p.textContent='Showing first 200 matches on screen. Export CSV to include every matching transaction.';host.append(p)}
}
async function loadHistoryAll(force=false){if(!db||!household||historyLoading)return;if(historyLoaded&&!force){renderHistory();return}historyLoading=true;$('historyStatus').textContent='Loading all household transactions…';try{const all=[];let offset=0;while(true){const {data,error}=await db.from('transactions').select([...historyColumns,'created_at'].join(',')).eq('household_id',household).order('date',{ascending:false}).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+499);if(error)throw error;const rows=data||[];all.push(...rows);if(rows.length<500)break;offset+=500;if(offset>=100000)throw Error('Export safety limit reached (100,000 records). Contact support for a server-side export.')}historyRows=all;historyLoaded=true;renderHistory()}catch(e){$('historyStatus').textContent='Could not load history: '+e.message}finally{historyLoading=false}}
async function refresh(){historyLoaded=false;if(!document.getElementById('history').classList.contains('tab-hidden'))await loadHistoryAll(true)}
for(const id of ['historySearch','historySpender','historyTrip','historyFrom','historyTo'])$(id).addEventListener(id==='historySearch'?'input':'change',()=>{if(historyLoaded)renderHistory()});
$('historyReload').onclick=()=>loadHistoryAll(true);
$('historyExpand').onclick=()=>{historyExpanded=!historyExpanded;renderHistory()};
// Spreadsheet-oriented CSV protection. Apply to EVERY cell before CSV quoting.
// Prefix a tab inside the quoted field when a value could be parsed as a formula.
function csvSafeCell(value){
 const raw=String(value??'');
 const dangerous=/^[\s\u0000-\u001f\u007f\u00a0\u2000-\u200b\u2028\u2029\ufeff]*[=+\-@\uff1d\uff0b\uff0d\uff20]/u.test(raw)
  || /^[\t\r\n]/.test(raw);
 const text=dangerous?'\t'+raw:raw;
 return '"'+text.replaceAll('"','""')+'"';
}
$('export').onclick=async()=>{
 if(!historyLoaded)await loadHistoryAll();
 if(!historyLoaded)return;
 const rows=filteredHistory();
 const exportColumns=[...historyColumns,'trip_name'];
 const csv=[exportColumns.join(','),...rows.map(r=>exportColumns.map(k=>csvSafeCell(k==='trip_name'?tripName(r.trip_id):r[k])).join(','))].join('\r\n');
 const a=document.createElement('a');
 const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));a.href=url;a.download='household-transactions-filtered.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
};
// Travel Mode: device-specific active trip scoped to project, household and user.
function travelStorageKey(){
 if(!db||!household||!user)return null;
 return 'household-ledger:travel:'+location.origin+':'+household+':'+user.id;
}
function clearActiveTrip(){activeTripId=null;const key=travelStorageKey();if(key)localStorage.removeItem(key)}
function updateHeaderTravel(){
 const active=trips.find(t=>t.id===activeTripId&&!t.archived_at);
 const button=$('headerTravel');
 if(!button)return;
 button.textContent=active?'Travel: '+active.name:'Travel: Off';
 button.classList.toggle('active',!!active);
 button.setAttribute('aria-pressed',String(!!active));
 button.title=active?'Deactivate Travel Mode':'Open Travel Mode';
 updateDashboardTripFilter();
}
function updateDashboardTripFilter(){
 const button=$('dashTripFilter');
 if(!button)return;
 const previousTripId=dashboardFilterTripId;
 const active=trips.find(t=>t.id===activeTripId&&!t.archived_at);
 if(!active)currentTripDashboardFilter=false;
 dashboardFilterTripId=currentTripDashboardFilter?active.id:null;
 button.disabled=!active;
 button.textContent=currentTripDashboardFilter?'Current trip filter: On':'Current trip filter: Off';
 button.setAttribute('aria-pressed',String(currentTripDashboardFilter));
 button.title=active?'Show only expenses for '+active.name:'Activate a trip to filter the dashboard';
 const incomeOption=$('dashView').querySelector('option[value="income"]');
 incomeOption.disabled=currentTripDashboardFilter;
 if(currentTripDashboardFilter&&$('dashView').value==='income')$('dashView').value='expense';
 if(previousTripId!==dashboardFilterTripId)loadDashboard();
}
function updateTransactionTripSelection(){
 if(! $('transactionTrip'))return;
 const options=[['','No trip']];
 for(const trip of trips.filter(t=>!t.archived_at))options.push([trip.id,trip.name]);
 if(activeTripId&&!trips.find(t=>t.id===activeTripId&&!t.archived_at))activeTripId=null;
 $('transactionTrip').replaceChildren(...options.map(([value,label])=>{
  const option=document.createElement('option');option.value=value;option.textContent=label;return option;
 }));
 if($('type').value==='expense'&&activeTripId&&trips.find(t=>t.id===activeTripId&&!t.archived_at)){
  $('transactionTrip').value=activeTripId;
 }else $('transactionTrip').value='';
 $('transactionTrip').disabled=$('type').value==='income';
 if($('type').value==='income')$('transactionTrip').value='';
}
function prepareFreshTransactionForm(){
 if(transactionFormDirty)return;
 $('spender').value=defaultSpenderId();
 if($('type').value==='expense'){
  const active=trips.find(t=>t.id===activeTripId&&!t.archived_at);
  if(active){
   $('transactionTrip').value=active.id;
   $('currency').value=active.default_currency||'SGD';
   loadRate();
  }
 }
 for(const id of ['type','date','amount','currency','category','transactionTrip','spender','description']){
  const control=$(id);
  if(!control)continue;
  control.addEventListener(control.tagName==='SELECT'||control.type==='date'?'change':'input',()=>{
   transactionFormDirty=true;
  });
 }
}
async function loadTrips(){
 if(!db||!household)return;
 const {data,error}=await db.from('trips').select('id,household_id,name,destination,start_date,end_date,default_currency,created_by,created_at,archived_at').eq('household_id',household).order('created_at',{ascending:false});
 if(error){$('travelStatus').textContent='Could not load trips: '+error.message;return}
 trips=data||[];
 const key=travelStorageKey();
 const saved=key?localStorage.getItem(key):null;
 if(saved&&trips.find(t=>t.id===saved&&!t.archived_at))activeTripId=saved;
 else{activeTripId=null;if(key)localStorage.removeItem(key)}
 renderTrips();
 updateTransactionTripSelection();
 updateHeaderTravel();
 populateHistoryTripFilter();
}
function populateHistoryTripFilter(){
 const select=$('historyTrip');
 if(!select)return;
 const previous=select.value;
 const options=[['','All trips'],['everyday','Everyday only']];
 for(const trip of trips)options.push([trip.id,trip.name+(trip.archived_at?' · Archived':'')]);
 select.replaceChildren(...options.map(([value,label])=>{
  const option=document.createElement('option');option.value=value;option.textContent=label;return option;
 }));
 if(options.some(([value])=>value===previous))select.value=previous;
 if(historyLoaded)renderHistory();
}
function renderTrips(){
 $('tripList').replaceChildren();
 $('archivedTripList').replaceChildren();
 const archivedTrips=trips.filter(t=>t.archived_at);
 $('archivedTripGroup').classList.toggle('hidden',archivedTrips.length===0);
 const active=trips.find(t=>t.id===activeTripId&&!t.archived_at);
 $('activeTripBox').replaceChildren();
 if(active){
  const p=document.createElement('p');p.textContent='Active: '+active.name+(active.destination?' · '+active.destination:'');
  const deactivate=document.createElement('button');deactivate.type='button';deactivate.className='secondary';deactivate.textContent='Deactivate Travel Mode';
  deactivate.onclick=()=>{clearActiveTrip();renderTrips();updateTransactionTripSelection();updateHeaderTravel();$('travelStatus').textContent='Travel Mode deactivated.'};
  $('activeTripBox').append(p,deactivate);
 }else{
  const p=document.createElement('p');p.className='muted';p.textContent='No trip active.';$('activeTripBox').append(p);
 }
 if(!trips.some(t=>!t.archived_at)){
  const p=document.createElement('p');p.className='muted';p.textContent='No active trips yet.';$('tripList').append(p);
 }
 for(const trip of trips){
  const list=trip.archived_at?$('archivedTripList'):$('tripList');
  const card=document.createElement('article');
  const title=document.createElement('strong');title.textContent=trip.name+(trip.archived_at?' · Archived':'');card.append(title);
  const detail=document.createElement('p');detail.textContent=(trip.destination||'No destination')+' · '+(trip.start_date||'No start')+' to '+(trip.end_date||'No end')+' · '+trip.default_currency;card.append(detail);
  if(!trip.archived_at){
   const activate=document.createElement('button');activate.type='button';activate.textContent=activeTripId===trip.id?'Active':'Activate Travel Mode';
   activate.disabled=activeTripId===trip.id;
   activate.onclick=()=>{activeTripId=trip.id;const key=travelStorageKey();if(key)localStorage.setItem(key,trip.id);renderTrips();updateTransactionTripSelection();updateHeaderTravel();if($('type').value==='expense'){$('currency').value=trip.default_currency;loadRate()}$('travelStatus').textContent='Travel Mode active: '+trip.name};
   card.append(activate);
  }
  const edit=document.createElement('button');edit.type='button';edit.className='secondary';edit.textContent='Edit';
  edit.onclick=()=>{$('tripName').value=trip.name;$('tripDestination').value=trip.destination||'';$('tripStart').value=trip.start_date||'';$('tripEnd').value=trip.end_date||'';$('tripCurrency').value=trip.default_currency||'SGD';editingTripId=trip.id;$('tripCreate').textContent='Save trip changes';$('tripCancel')?.classList.remove('hidden')||null;$('tripName').focus()};
  card.append(edit);
  const view=document.createElement('button');view.type='button';view.className='secondary';
  if(trip.archived_at){view.textContent='Open trip report';view.onclick=()=>openTripDashboard(trip)}
  else{view.textContent='View travel dashboard';view.onclick=()=>viewTripDashboard(trip)}
  card.append(view);
  if(!trip.archived_at){const archive=document.createElement('button');archive.type='button';archive.className='secondary';archive.textContent='Archive';archive.onclick=async()=>{if(!window.confirm('Archive this trip? Existing trip transactions and history will be preserved.'))return;const {error}=await db.rpc('ledger_archive_trip',{p_trip_id:trip.id});if(error){$('travelStatus').textContent=error.message;return}if(activeTripId===trip.id)clearActiveTrip();await loadTrips();updateHeaderTravel();$('travelStatus').textContent='Trip archived.'};card.append(archive)}
  list.append(card);
 }
}
function viewTripDashboard(trip){
 if(trip.archived_at)return;
 activeTripId=trip.id;
 const key=travelStorageKey();if(key)localStorage.setItem(key,trip.id);
 currentTripDashboardFilter=true;
 dashboardFilterTripId=trip.id;
 renderTrips();
 updateTransactionTripSelection();
 updateHeaderTravel();
 activateTab('dashboard');
 loadDashboard();
}
async function openTripDashboard(trip){
  const box=$('tripDashboard');box.classList.remove('hidden');box.replaceChildren();
  const title=document.createElement('h3');title.textContent=trip.name+' trip report';box.append(title);
  if(trip.destination){const destination=document.createElement('p');destination.textContent=trip.destination;box.append(destination)}
  if(trip.start_date||trip.end_date){const dates=document.createElement('p');dates.textContent=(trip.start_date||'Start not set')+' to '+(trip.end_date||'End not set');box.append(dates)}
  const status=document.createElement('p');status.className='muted';status.textContent='Loading trip transactions…';box.append(status);
  try{
   const all=[];let offset=0;
   while(true){
    const {data,error}=await db.from('transactions').select('id,date,type,amount,currency,amount_sgd,category_id,spender_type,spender,description,trip_id').eq('household_id',household).eq('trip_id',trip.id).order('date',{ascending:false}).range(offset,offset+499);
    if(error)throw error;
    const rows=data||[];all.push(...rows);if(rows.length<500)break;offset+=500;if(offset>=10000)throw Error('Trip report safety limit reached.');
   }
   let total=0;const spenders=new Map([['L',0],['F',0],['Joint',0]]),categoriesMap=new Map();
   for(const r of all){if(r.type!=='expense')continue;const amount=Number(r.amount_sgd);if(!Number.isFinite(amount)||amount<0)throw Error('Invalid trip SGD amount');total+=amount;const who=r.spender_type==='joint'?'Joint':(MEMBER_LABELS[r.spender]||'Unknown individual');spenders.set(who,(spenders.get(who)||0)+amount);const name=categories.find(c=>c.id===r.category_id)?.name||'Uncategorised';categoriesMap.set(name,(categoriesMap.get(name)||0)+amount)}
   status.textContent='Stored-SGD trip total';
   const totalRow=document.createElement('p');totalRow.textContent='Total expenses: '+sgd(total);box.append(totalRow);
   for(const [label,amount] of spenders){const row=document.createElement('p');row.textContent=label+': '+sgd(amount);box.append(row)}
   for(const [name,amount] of [...categoriesMap].sort((a,b)=>b[1]-a[1])){const row=document.createElement('p');row.textContent=name+': '+sgd(amount);box.append(row)}
   const history=document.createElement('h4');history.textContent='Trip transactions';box.append(history);
   for(const r of all){const row=document.createElement('article');row.textContent=r.date+' · '+r.type+' · '+(categories.find(c=>c.id===r.category_id)?.name||'Other')+' · '+r.currency+' '+money(r.amount)+' (SGD '+money(r.amount_sgd)+')'+(r.description?' · '+r.description:'');box.append(row)}
   if(!all.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='No transactions tagged with this trip.';box.append(empty)}
   const exportTrip=document.createElement('button');exportTrip.type='button';exportTrip.className='secondary';exportTrip.textContent='Export trip CSV';
   exportTrip.onclick=()=>{const cols=['date','type','amount','currency','exchange_rate','rate_date','amount_sgd','category_id','spender_type','spender','created_by','description','trip_id','trip_name'];const csv=[cols.join(','),...all.map(r=>cols.map(k=>csvSafeCell(k==='trip_name'?trip.name:k==='trip_id'?trip.id:r[k])).join(','))].join('\r\n');const a=document.createElement('a');const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));a.href=url;a.download='trip-'+trip.name.replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'').toLowerCase()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)};
   box.append(exportTrip);
  }catch(e){status.textContent='Could not load trip report: '+e.message}
  box.scrollIntoView({behavior:'smooth'});
}
let editingTripId=null;
$('tripCreate').onclick=async()=>{
 const name=$('tripName').value.trim(),destination=$('tripDestination').value.trim(),start=$('tripStart').value||null,end=$('tripEnd').value||null,currency=$('tripCurrency').value;
 if(!name){$('travelStatus').textContent='Enter a trip name.';return}
 if(start&&end&&start>end){$('travelStatus').textContent='Start date must not be after end date.';return}
 $('tripCreate').disabled=true;
 try{
  if(editingTripId){
   const {error}=await db.rpc('ledger_edit_trip',{p_trip_id:editingTripId,p_name:name,p_destination:destination||null,p_start_date:start,p_end_date:end,p_default_currency:currency});
   if(error)throw error;
  }else{
   const {error}=await db.rpc('ledger_create_trip',{p_name:name,p_destination:destination||null,p_start_date:start,p_end_date:end,p_default_currency:currency});
   if(error)throw error;
  }
  editingTripId=null;$('tripCreate').textContent='Create trip';$('tripName').value='';$('tripDestination').value='';$('tripStart').value='';$('tripEnd').value='';$('tripCurrency').value='SGD';await loadTrips();$('travelStatus').textContent='Trip saved.';
 }catch(e){$('travelStatus').textContent='Could not save trip: '+e.message}
 finally{$('tripCreate').disabled=false}
};
const dashTripFilterButton=$('openTravel');
dashTripFilterButton.id='dashTripFilter';
dashTripFilterButton.textContent='Current trip filter: Off';
dashTripFilterButton.setAttribute('aria-pressed','false');
dashTripFilterButton.disabled=true;
dashTripFilterButton.onclick=()=>{
 if(!trips.find(t=>t.id===activeTripId&&!t.archived_at))return;
 currentTripDashboardFilter=!currentTripDashboardFilter;
 updateDashboardTripFilter();
};

// Transaction editing: rebuild category choices when type changes and preserve
// the transaction's creator and household through the server-side RPC.
function renderEditCategories(){
 const list=categories.filter(c=>c.type===$('editType').value);
 $('editCategory').replaceChildren(...list.map(c=>{
  const option=document.createElement('option');option.value=c.id;option.textContent=c.name;return option;
 }));
}
function renderEditTripOptions(selectedTripId){
 const options=[['','No trip']];
 for(const trip of trips.filter(t=>!t.archived_at))options.push([trip.id,trip.name]);
 if(selectedTripId&&!trips.find(t=>t.id===selectedTripId&&!t.archived_at))options.push([selectedTripId,tripName(selectedTripId)+' (archived/existing)']);
 $('editTrip').replaceChildren(...options.map(([value,label])=>{
  const option=document.createElement('option');option.value=value;option.textContent=label;return option;
 }));
 $('editTrip').value=selectedTripId||'';
 $('editTrip').disabled=$('editType').value==='income';
 if($('editType').value==='income')$('editTrip').value='';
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
 if(currency==='SGD'){$('editRate').value='1';editRateDate=date;editRateMode='automatic';$('editFxStatus').textContent='SGD transaction: no conversion required.';updateEditPreview();return}
 editRateMode='automatic';$('editFxStatus').textContent='Retrieving '+currency+' to SGD rate…';updateEditPreview();
 try{
  const url=new URL('https://api.frankfurter.dev/v2/rate/'+encodeURIComponent(currency)+'/SGD');url.searchParams.set('date',date);
  const response=await fetch(url,{cache:'no-store'});if(!response.ok)throw Error('Exchange-rate service returned HTTP '+response.status);
  const row=await response.json();
  if(row.base!==currency||row.quote!=='SGD'||!(Number(row.rate)>0)||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||row.date>date)throw Error('No suitable historical SGD rate returned');
  if(seq!==editFetchSequence)return;
  $('editRate').value=String(row.rate);editRateDate=row.date;$('editFxStatus').textContent='Rate loaded for '+row.date+'. You can override it with your bank rate.';updateEditPreview();
 }catch(e){if(seq!==editFetchSequence)return;$('editFxStatus').textContent='Automatic rate unavailable ('+e.message+'). Enter a manual rate below.';updateEditPreview()}
}
$('editType').onchange=()=>{renderEditCategories();if($('editType').value==='income'){$('editTrip').value='';$('editTrip').disabled=true}else{$('editTrip').disabled=false}};
$('editCurrency').onchange=loadEditRate;$('editDate').onchange=loadEditRate;$('editAmount').oninput=updateEditPreview;
$('editRate').oninput=()=>{
 ++editFetchSequence;const rate=Number($('editRate').value);
 if(!$('editRate').value||!Number.isFinite(rate)||rate<=0){editRateDate=null;$('editFxStatus').textContent='Enter a positive exchange rate.'}
 else if($('editDate').value&&$('editDate').value<=today()){editRateDate=$('editDate').value;editRateMode='manual';$('editFxStatus').textContent='Manual rate entered.'}
 updateEditPreview();
};
$('editCancel').onclick=()=>{editingTransaction=null;$('editTransaction').close()};
function openEditTransaction(record){
 editingTransaction=record;$('editDate').max=today();$('editDate').value=record.date||today();$('editType').value=record.type||'expense';renderEditCategories();$('editCategory').value=record.category_id;$('editAmount').value=record.amount;$('editCurrency').value=record.currency||'SGD';$('editDescription').value=record.description||'';$('editSpender').value=record.spender_type==='joint'?'joint':(record.spender||'joint');
 renderEditTripOptions(record.trip_id);
 $('editStatus').textContent='Review the values carefully before saving.';
 $('editTransaction').showModal();editFetchSequence++;
 if((record.currency||'SGD')==='SGD'){$('editRate').value='1';editRateDate=record.date||today();editRateMode='automatic';$('editFxStatus').textContent='SGD transaction: no conversion required.'}
 else{$('editRate').value=String(record.exchange_rate||'');editRateDate=record.rate_date||null;editRateMode='manual';$('editFxStatus').textContent=editRateDate?'Existing conversion retained. Change date or currency to retrieve a different rate.':'Enter a valid historical or manual exchange rate.'}
 updateEditPreview();
}
$('editSave').onclick=async()=>{
 if(!editingTransaction)return;
 const amount=Number($('editAmount').value),rate=Number($('editRate').value),date=$('editDate').value,currency=$('editCurrency').value;
 if(!(amount>0)||!Number.isFinite(rate)||rate<=0||!date||date>today()||!$('editCategory').value){$('editStatus').textContent='Enter a valid date, amount, currency, rate and category.';return}
 if(currency==='SGD'&&(rate!==1||editRateDate!==date)){ $('editStatus').textContent='For SGD, the exchange rate must be 1 and the rate date must equal the transaction date.';return }
 if(currency!=='SGD'&&(!editRateDate||editRateDate>date)){ $('editStatus').textContent='Enter or retrieve a valid historical exchange rate.';return }
 const amountSGD=Math.round((amount*rate+Number.EPSILON)*100)/100;if(!Number.isFinite(amountSGD)||amountSGD<=0){$('editStatus').textContent='The converted SGD amount must be positive.';return}
 if(!window.confirm('Save changes to this transaction? This edit will be recorded in the audit history.'))return;
 $('editSave').disabled=true;
 try{
  const spender=$('editSpender').value,spenderId=spender==='joint'?null:spender;if(spenderId&&!Object.hasOwn(MEMBER_LABELS,spenderId))throw Error('Select L, F or Joint.');
  const tripId=$('editType').value==='expense'?($('editTrip').value||null):null;
  const {error}=await db.rpc('ledger_edit_transaction',{p_transaction_id:editingTransaction.id,p_date:date,p_type:$('editType').value,p_amount:amount,p_currency:currency,p_exchange_rate:currency==='SGD'?1:rate,p_rate_date:currency==='SGD'?date:editRateDate,p_category_id:$('editCategory').value,p_description:$('editDescription').value||null,p_spender_id:spenderId,p_trip_id:tripId,p_expected_edit_version:Number(editingTransaction.edit_version||0)});
  if(error)throw error;$('editTransaction').close();editingTransaction=null;await refresh();await loadDashboard();msg('Transaction updated. Audit history recorded.');
 }catch(e){$('editStatus').textContent='Save failed: '+e.message;if(/changed since|stale|reload/i.test(e.message)){await refresh();$('editStatus').textContent='The transaction changed after the form opened. Reloaded; reopen it to retry.'}}
 finally{$('editSave').disabled=false;updateEditPreview()}
};
// Sign-out must always clear this device, even if Supabase is unreachable. Reloading wipes all household data from the page and memory.
// authKey is the library's own default storage name, set explicitly so the saved login can be removed here.
function forgetSavedLogin(){for(const k of Object.keys(localStorage))if(k===authKey||k.startsWith(authKey+'-'))localStorage.removeItem(k)}
function takeSignOutNote(){const note=sessionStorage.getItem('signOutNote');sessionStorage.removeItem('signOutNote');return note}
$('headerSignout').onclick=async()=>{$('headerSignout').disabled=true;show('headerSignout',false);show('headerTravel',false);clearActiveTrip();msg('Signing out…');let revoked=false;try{const {error}=await Promise.race([db.auth.signOut(),new Promise((_,reject)=>setTimeout(()=>reject(Error('Timed out')),5000))]);revoked=!error}catch{}forgetSavedLogin();sessionStorage.setItem('signOutNote',revoked?'Signed out.':'Signed out on this device. Supabase could not be reached, so other devices may still be signed in.');location.reload()};
$('headerTravel').onclick=()=>{
 if(activeTripId){
  clearActiveTrip();
  renderTrips();
  updateTransactionTripSelection();
  updateHeaderTravel();
  $('travelStatus').textContent='Travel Mode deactivated.';
 }else{
  activateTab('travel');
  loadTrips();
 }
};
if($('url').value&&$('key').value)$('connect').click();if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});

// Recurring schedule creation and read-only review. Confirmation requires audited server-side function.
function renderRecurringCategories(){const options=categories.filter(c=>c.type===$('rType').value).map(c=>{const o=document.createElement('option');o.value=c.id;o.textContent=c.name;return o});$('rCategory').replaceChildren(...options)}
$('rType').onchange=renderRecurringCategories;
$('rStart').value=today();
$('rSave').onclick=async()=>{try{if(!db||!household)throw Error('Sign in first.');const amount=Number($('rAmount').value),start=$('rStart').value,end=$('rEnd').value;if(!(amount>0)||!start||!$('rCategory').value||end&&end<start)throw Error('Check amount, category and dates.');const row={household_id:household,created_by:user.id,type:$('rType').value,amount,category_id:$('rCategory').value,currency:$('rCurrency').value,frequency:$('rFrequency').value,start_date:start,next_run_date:start,end_date:end||null,description:$('rDescription').value.trim()||null};const {error}=await db.from('recurring_transactions').insert(row);if(error)throw error;$('rDescription').value='';$('rStatus').textContent='Recurring schedule created. No transaction was posted.';await loadRecurring()}catch(e){$('rStatus').textContent='Could not create schedule: '+e.message}};
let editingRule=null;
function activateTab(name){
 for(const id of ['dashboard','app','pending','recurring','travel','history']){
  $(id).classList.toggle('tab-hidden',id!==name);
  show(id,id===name);
 }
 for(const b of document.querySelectorAll('#tabs button')){b.classList.toggle('active',b.dataset.tab===name);b.setAttribute('aria-pressed',String(b.dataset.tab===name))}
 if(name==='app')prepareFreshTransactionForm();
 window.scrollTo(0,0);
}
// Links such as .../finance-tracker/#add open a tab directly (used by the phone widget). The link is cleared once used.
const LINKED_TABS=Object.freeze({add:'app',overview:'dashboard',pending:'pending',recurring:'recurring',travel:'travel',history:'history'});
function openLinkedTab(fallback){const key=location.hash.slice(1),linked=Object.hasOwn(LINKED_TABS,key);if(linked)window.history.replaceState(null,'',location.pathname+location.search);if(linked||fallback)activateTab(linked?LINKED_TABS[key]:fallback)}
window.addEventListener('hashchange',()=>{if($('tabs').classList.contains('hidden'))return;openLinkedTab();if(!$('history').classList.contains('tab-hidden'))loadHistoryAll()});
for(const b of document.querySelectorAll('#tabs button'))b.onclick=()=>{activateTab(b.dataset.tab);if(b.dataset.tab==='pending')loadPending();if(b.dataset.tab==='recurring')loadRecurring();if(b.dataset.tab==='dashboard')loadDashboard();if(b.dataset.tab==='history')loadHistoryAll()};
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
 for(const r of rules){const el=document.createElement('article');const label=document.createElement('p');label.textContent=`${categories.find(c=>c.id===r.category_id)?.name||'Category'} · ${r.type} · ${r.currency} ${money(r.amount)} · ${r.frequency} · next ${r.next_run_date}${r.hidden_at?' · Hidden':''}`;el.append(label);if(r.description){const detail=document.createElement('p');detail.className='muted';detail.textContent='Description: '+r.description;el.append(detail)}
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
$('dashSpendingView').onchange=loadDashboard;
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
   const {data,error}=await db.from('transactions').select('id,date,type,amount_sgd,category_id,spender_type,spender,trip_id').eq('household_id',household).gte('date',start).lt('date',next).order('id',{ascending:true}).range(offset,offset+499);
   if(error)throw error;if(request!==dashRequest)return;
   const rows=data||[];all.push(...rows);if(rows.length<500)break;offset+=500;
   if(offset>=10000)throw Error('Too many transactions for the browser dashboard. Use a server-side aggregate for larger datasets.');
  }
  let income=0,expense=0;const cats=new Map(),incomeCats=new Map(),spenders=new Map([['L',0],['F',0],['Joint',0]]);
  const spendingView=$('dashSpendingView')?.value||'all';
  const activeTrip=trips.find(t=>t.id===activeTripId&&!t.archived_at);
  const tripFilter=currentTripDashboardFilter?activeTrip:null;
  if(currentTripDashboardFilter&&!tripFilter)updateDashboardTripFilter();
  const filtered=all.filter(r=>{
   if(tripFilter)return r.type==='expense'&&r.trip_id===tripFilter.id;
   if(spendingView==='everyday')return r.trip_id==null;
   if(spendingView==='travel')return r.trip_id!=null;
   return true;
  });
  for(const r of filtered){
   const amount=Number(r.amount_sgd);
   if(!Number.isFinite(amount)||amount<0)throw Error('A transaction has an invalid SGD amount.');
   if(r.type==='income'){
    income+=amount;
    const name=categories.find(c=>c.id===r.category_id)?.name||'Uncategorised';
    incomeCats.set(name,(incomeCats.get(name)||0)+amount);
   }else if(r.type==='expense'){
    expense+=amount;
    const name=categories.find(c=>c.id===r.category_id)?.name||'Uncategorised';
    cats.set(name,(cats.get(name)||0)+amount);
    const who=r.spender_type==='joint'?'Joint':(MEMBER_LABELS[r.spender]||'Unknown individual');
    spenders.set(who,(spenders.get(who)||0)+amount);
   }
  }
  if(request!==dashRequest)return;
  $('dashIncome').textContent=sgd(income);$('dashExpense').textContent=sgd(expense);$('dashNet').textContent=sgd(income-expense);$('dashCount').textContent=String(filtered.length);
  window.dashboardCache={cats,incomeCats};renderDashBreakdown(window.dashboardCache);renderSpenderPie(spenders);
  const viewLabel=tripFilter?tripFilter.name+' expenses':spendingView==='everyday'?'Everyday only':spendingView==='travel'?'Travel only':'All spending';
  $('dashStatus').textContent=viewLabel+' · Showing '+start+' to '+new Date(new Date(next+'T00:00:00Z').getTime()-86400000).toISOString().slice(0,10)+' · '+filtered.length+' matching saved transactions.';
 }catch(e){if(request===dashRequest)$('dashStatus').textContent='Dashboard could not load: '+e.message}
}

function renderCategoryPie(map){
 const host=$('dashCategories');host.replaceChildren();
 const entries=[...map].filter(([,v])=>Number(v)>0).sort((a,b)=>b[1]-a[1]);
 const total=entries.reduce((n,[,v])=>n+Number(v),0);
 if(total<=0){const note=document.createElement('p');note.className='empty-note';note.textContent='No matching transactions for this period.';host.append(note);return}
 const colors=['#16816d','#e7a34b','#6d85d4','#d5768c','#7eae65','#9774bd','#40a6b5','#ba8766','#8b8f99','#cebd58'];
 const layout=document.createElement('div');layout.className='spender-pie-layout';
 const pie=document.createElement('div');pie.className='spender-pie';pie.setAttribute('role','img');
 pie.setAttribute('aria-label',entries.map(([name,v])=>name+': '+sgd(v)+' ('+(v/total*100).toFixed(1)+'%)').join('; '));
 const stops=[];let cursor=0;
 entries.forEach(([name,value],i)=>{const end=cursor+Number(value)/total*100;stops.push(colors[i%colors.length]+' '+cursor.toFixed(6)+'% '+end.toFixed(6)+'%');cursor=end});
 pie.style.background='conic-gradient('+stops.join(',')+')';
 const centre=document.createElement('div');centre.className='spender-pie-centre';
 const small=document.createElement('small');small.textContent=$('dashView').value==='income'?'Total income':'Total expenses';
 const strong=document.createElement('strong');strong.textContent=sgd(total);centre.append(small,strong);pie.append(centre);
 const legend=document.createElement('div');legend.className='spender-pie-legend';
 entries.forEach(([name,value],i)=>{const row=document.createElement('div');row.className='spender-legend-row';const swatch=document.createElement('span');swatch.className='spender-swatch';swatch.style.backgroundColor=colors[i%colors.length];const label=document.createElement('span');label.textContent=name;const amount=document.createElement('strong');amount.textContent=sgd(value)+' · '+(value/total*100).toFixed(1)+'%';row.append(swatch,label,amount);legend.append(row)});
 layout.append(pie,legend);host.append(layout);
}
function renderDashBreakdown({cats,incomeCats}){const isIncome=$('dashView').value==='income';$('dashBreakTitle').textContent=isIncome?'Income by category':'Expenses by category';renderCategoryPie(isIncome?incomeCats:cats);}
