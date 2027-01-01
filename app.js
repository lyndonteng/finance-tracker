const $=id=>document.getElementById(id);let db,user,household,categories=[],records=[],recovery=false,rateDate=null,rateMode='automatic',fetchSequence=0;
const msg=s=>$('notice').textContent=s;const show=(id,on)=>$(id).classList.toggle('hidden',!on);const screen=id=>['login','request','newpass','app','history'].forEach(k=>show(k,k===id));
const today=()=>{const d=new Date(),offset=d.getTimezoneOffset();return new Date(d.getTime()-offset*60000).toISOString().slice(0,10)};
$('date').value=today();$('date').max=today();$('url').value=localStorage.getItem('sbUrl')||'';$('key').value=localStorage.getItem('sbPublishable')||'';
$('connect').onclick=async()=>{try{const url=$('url').value.trim(),key=$('key').value.trim();if(!/^https:\/\//.test(url)||!key||key.startsWith('sb_secret_'))throw Error('Enter your HTTPS project URL and publishable key only.');db=window.supabase.createClient(url,key);localStorage.setItem('sbUrl',url);localStorage.setItem('sbPublishable',key);show('setup',false);screen('login');db.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){recovery=true;screen('newpass');msg('Recovery link accepted. Set your new password.')}});const {data:{user:u}}=await db.auth.getUser();if(u&&!recovery){if(location.hash.includes('type=recovery')){recovery=true;screen('newpass')}else await ready(u)}else if(!recovery)msg('Connected. Sign in or request a password reset.')}catch(e){msg(e.message)}};
$('signin').onclick=async()=>{try{const {data,error}=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error)throw error;await ready(data.user)}catch(e){msg('Sign-in failed: '+e.message)}};
$('forgot').onclick=()=>{$('resetEmail').value=$('email').value;screen('request');msg('')};$('back').onclick=()=>{screen('login');msg('')};
$('sendReset').onclick=async()=>{try{const email=$('resetEmail').value.trim();if(!email)throw Error('Enter your email address.');const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});if(error)throw error;msg('If eligible, a reset email was requested. Check inbox and spam; avoid repeated requests.')}catch(e){msg('Reset request failed: '+e.message)}};
$('setPassword').onclick=async()=>{try{const p=$('newPassword').value;if(p.length<12)throw Error('Use at least 12 characters.');if(p!==$('confirmPassword').value)throw Error('Passwords do not match.');const {data:{session}}=await db.auth.getSession();if(!session)throw Error('Recovery session missing or expired.');const {error}=await db.auth.updateUser({password:p});if(error)throw error;recovery=false;$('newPassword').value='';$('confirmPassword').value='';await db.auth.signOut();history.replaceState(null,'',location.pathname);screen('login');msg('Password updated. Sign in with your new password.')}catch(e){msg('Could not update password: '+e.message)}};
async function ready(u){user=u;const {data:m,error:me}=await db.from('household_members').select('household_id').eq('user_id',u.id);if(me)throw me;if(m?.length!==1)throw Error('Expected exactly one household membership.');household=m[0].household_id;const {data:c,error:ce}=await db.from('categories').select('id,name,type').eq('household_id',household).order('name');if(ce)throw ce;categories=c||[];show('login',false);show('request',false);show('newpass',false);show('app',true);show('history',true);$('identity').textContent=u.email;renderCategories();await refresh();await loadRate();msg('Signed in. Choose a date, currency and amount.')}
function renderCategories(){const c=categories.filter(x=>x.type===$('type').value);$('category').replaceChildren(...c.map(x=>{const o=document.createElement('option');o.value=x.id;o.textContent=x.name;return o}))}$('type').onchange=renderCategories;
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
$('save').onclick=async()=>{try{const amount=Number($('amount').value),rate=Number($('rate').value),date=$('date').value,currency=$('currency').value;if(!(amount>0&&rate>0)||!rateDate||!date||date>today()||!$('category').value)throw Error('Enter a valid amount, rate, date and category.');const amountSGD=Math.round((amount*rate+Number.EPSILON)*100)/100;if(!Number.isFinite(amountSGD)||amountSGD<=0)throw Error('Converted amount must be positive.');$('save').disabled=true;const joint=$('spender').value==='joint';const {error}=await db.from('transactions').insert({household_id:household,date,type:$('type').value,amount,category_id:$('category').value,description:$('description').value||null,created_by:user.id,spender:joint?null:user.id,spender_type:joint?'joint':'individual',currency,exchange_rate:rate,amount_sgd:amountSGD,rate_date:rateDate});if(error)throw error;$('amount').value='';$('description').value='';updatePreview();await refresh();msg('Saved '+currency+' '+money(amount)+' as SGD '+money(amountSGD)+'. '+(rateMode==='manual'?'Manual':'Reference')+' rate stored with transaction.')}catch(e){msg('Save failed: '+e.message)}finally{updatePreview()}};
async function refresh(){const {data,error}=await db.from('transactions').select('date,type,amount,currency,amount_sgd,exchange_rate,rate_date,category_id,spender_type,description').eq('household_id',household).order('date',{ascending:false}).limit(100);if(error)throw error;records=data||[];$('items').replaceChildren(...records.map(r=>{const a=document.createElement('article');a.textContent=`${r.date} · ${r.type} · ${categories.find(c=>c.id===r.category_id)?.name||'Other'} · ${r.spender_type} · ${r.currency} ${money(r.amount)} (SGD ${money(r.amount_sgd)})`;return a}))}
$('export').onclick=()=>{const cols=['date','type','amount','currency','exchange_rate','rate_date','amount_sgd','category_id','spender_type','description'];const csv=[cols.join(','),...records.map(r=>cols.map(k=>'"'+String(r[k]??'').replaceAll('"','""')+'"').join(','))].join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='household-transactions.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)};
$('signout').onclick=async()=>{await db.auth.signOut();show('app',false);show('history',false);screen('login');msg('Signed out.')};if($('url').value&&$('key').value)$('connect').click();if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
