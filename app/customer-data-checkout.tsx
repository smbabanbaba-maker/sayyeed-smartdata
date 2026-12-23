'use client';
import {useCallback,useEffect,useMemo,useState,type ReactNode} from 'react';
import Checkout,{type Order} from './checkout';
import {supabase} from './account';
import {RecipientField} from './network-recipient';
import {combineDataOptions,describeDataPlan,type DataOption,type PublicDataOffer} from '../lib/data-display';
import {dataValidityGroup} from '../lib/data-validity';
import './unified-data.css';

async function request(path:string,body?:object){
 const {data}=await supabase().auth.getSession();
 if(!data.session)throw Error('Sign in first');
 const r=await fetch(path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store'});
 const json=await r.json();
 if(!r.ok)throw Error(json.error||'Please check again shortly.');
 return json;
}
const displayNetwork=(n:string)=>n.toUpperCase();
const validityFilters=['All','Daily','Weekly','Monthly','Other'] as const;
export function CustomerDataCheckout({scope,onHistory,offline=false,banner}:{scope:string;onHistory:()=>void;offline?:boolean;banner?:ReactNode}){
 const cacheKey='sy_data_offers_'+(offline?'offline':'online');const [offers,setOffers]=useState<PublicDataOffer[]|null>(()=>{if(typeof window==='undefined')return null;try{const raw=sessionStorage.getItem(cacheKey);return raw?(JSON.parse(raw) as PublicDataOffer[]).map(p=>({...p,enabled:false})):null}catch{return null}}),[fresh,setFresh]=useState(false),[error,setError]=useState(false),[phone,setPhone]=useState(''),[order,setOrder]=useState<Order>(),[network,setNetwork]=useState('MTN'),[chosen,setChosen]=useState(''),[ported,setPorted]=useState(false),[validity,setValidity]=useState<typeof validityFilters[number]>('All'),[columns,setColumns]=useState<2|3>(3),[notice,setNotice]=useState('');
 const refresh=useCallback(async()=>{
  try{
   const buy=await request('/api/customer-data/offers'+(offline?'?mode=offline':''));
   const list=Array.isArray(buy.offers)?buy.offers:[];
   setOffers(list);setFresh(true);setError(false);
   try{sessionStorage.setItem(cacheKey,JSON.stringify(list))}catch{}
  }catch{
   setOffers(prev=>prev?.map(p=>({...p,enabled:false}))||[]);setFresh(false);
   setError(true);
  }
 },[offline,cacheKey]);
 useEffect(()=>{
  void refresh();
  // Listen for Admin pricing changes so an already-open customer page
  // immediately reloads authoritative checkout quotes.
  const client=supabase();
  const channel=client.channel('customer-data-pricing')
   .on('postgres_changes',{event:'UPDATE',schema:'public',table:'sayyeed_live_versions',filter:'topic=eq.pricing'},()=>{void refresh()})
   .subscribe();
  // Polling and focus refresh remain as fallbacks if Realtime is unavailable.
  const timer=setInterval(()=>{if(document.visibilityState==='visible')void refresh()},60000);
  const onFocus=()=>{void refresh()};
  const onVisibility=()=>{if(document.visibilityState==='visible')void refresh()};
  window.addEventListener('focus',onFocus);
  document.addEventListener('visibilitychange',onVisibility);
  return()=>{
   clearInterval(timer);
   window.removeEventListener('focus',onFocus);
   document.removeEventListener('visibilitychange',onVisibility);
   void client.removeChannel(channel);
  };
 },[refresh]);
 // Online checkout must show only signed, current server quotes. The service catalog is a
 // non-purchasable reference list with older retail prices; merging it here made stale
 // prices remain visible whenever a current provider quote was missing or unmatched.
 const options=useMemo(()=>combineDataOptions(offers||[],[]),[offers]);
 const networkOffers=options.filter(p=>p.network===displayNetwork(network));
 const filtered=networkOffers.filter(p=>validity==='All'||dataValidityGroup(p.title.split(' · ').at(-1)||p.title)===validity);
 const plan=networkOffers.find(p=>p.id===chosen);
 const phoneValid=/^0[789]\d{9}$/.test(phone);
 const valid=!!plan&&phoneValid;
 function review(p:DataOption|undefined){
  if(!p||!phoneValid)return;
  if(!fresh||p.enabled===false){setNotice('This plan is currently unavailable for purchase. Please refresh availability or try again later. No money has been deducted.');return;}
  setNotice('');
  if(!p.sku){setNotice('We cannot complete this purchase right now. Please try again shortly. No money has been deducted.');return;}
  setOrder({service:'Data',network:p.network,phone,amount:p.price,sku:p.sku,bundle:p.title,ref:crypto.randomUUID(),customerData:true,ported});
 }
 function changeNetwork(n:string){
  setNetwork(n);setChosen('');setNotice('');setValidity('All');setPorted(false);
 }
 return <form className="datahub buydatareference data-shop customer-data-shop" aria-label="Buy mobile data" onSubmit={e=>{e.preventDefault();review(plan)}}>
  <section className="ds-recipient-card">
   <div className="ds-title"><h2>{offline?'Offline Data plans':'Mobile Data'}</h2><button type="button" onClick={onHistory}>History</button></div>
   {offline?<div className="ds-promo"><div><strong>Stay connected.</strong><p>USSD-eligible plans — purchase online with your wallet.</p></div></div>:banner}
   <RecipientField id="customer-data-recipient" scope={scope} network={network} onChange={changeNetwork} value={phone} onValueChange={setPhone} label="Recipient phone number"/>
   <label className="ds-ported"><input type="checkbox" checked={ported} onChange={e=>setPorted(e.target.checked)}/> Number has been ported</label>
  </section>
  <section className="ds-plans-card">
   <div className="ds-plans-heading"><div><h3>Data Plans</h3><small>{!network?'Choose your network':offers===null?'Loading plans…':!fresh?'Showing saved plans · refreshing live prices':networkOffers.length+' plans'}</small></div>
    <div className="ds-grid-toggle" role="group" aria-label="Plan layout">{([3,2] as const).map(n=><button type="button" key={n} aria-label={n+' columns'} aria-pressed={columns===n} onClick={()=>setColumns(n)}><span style={{gridTemplateColumns:'repeat('+n+', 1fr)'}}>{Array.from({length:n*2},(_,i)=><i key={i}/>)}</span></button>)}</div>
   </div>
   <div className="ds-duration" role="group" aria-label="Plan validity">{validityFilters.map(v=><button type="button" key={v} aria-pressed={validity===v} className={validity===v?'ds-active':''} onClick={()=>{setValidity(v);setChosen('');setNotice('')}}>{v}</button>)}</div>
   {error&&<button type="button" className="ds-refresh" onClick={refresh}>Refresh availability</button>}
   {offers===null?<div className="ds-loader-wrap" role="status" aria-live="polite" aria-label="Loading data plans">
    <div className="ds-loader-head">
     <div className="ds-orbit-badge" aria-hidden="true">
      <svg className="ds-orbit-ring" viewBox="0 0 80 80"><defs><linearGradient id="dsOrbGrad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="#ff174b"/><stop offset="55%" stopColor="#a50025" stopOpacity=".8"/><stop offset="100%" stopColor="#ff174b" stopOpacity="0"/></linearGradient></defs><circle cx="40" cy="40" r="35" fill="none" stroke="rgba(165,0,37,.12)" strokeWidth="3.5"/><circle cx="40" cy="40" r="35" fill="none" stroke="url(#dsOrbGrad)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="72 150"/></svg>
      <span className="ds-orbit-core"><svg viewBox="0 0 64 64" width="28" height="28" fill="currentColor"><path d="M24 3h38L49 16H29l-8 8h25l10 12-27 25H0l14-13h18l9-9H15L4 27Z"/><path d="M0 55C-5 39 35 16 59 22C75 28 47 43 35 46" fill="none" stroke="#ff174b" strokeWidth="5" strokeLinecap="round"/></svg></span>
     </div>
     <div className="ds-loader-copy"><strong>EL SAYYEED SUB</strong><small>Fetching latest {network||'data'} plans…</small></div>
    </div>
    <div className={'dataplans ds-grid ds-cols-'+columns+' ds-skeleton-grid'} aria-hidden="true">{Array.from({length:columns*2},(_,i)=><div key={i} className="ds-skel-card"><i className="ds-skel-size"/><i className="ds-skel-val"/><i className="ds-skel-price"/></div>)}</div>
   </div>:<div className={'dataplans ds-grid ds-cols-'+columns} role="group" aria-label="Data plans">{filtered.map(p=>{
    const selected=p.id===chosen,info=describeDataPlan(p.title,p.network);
    return <button type="button" className={'ds-plan '+(selected?'selected ':'')+(!info.unit?' ds-text-size':'')} key={p.id} aria-pressed={selected} aria-disabled={!fresh||p.enabled===false} aria-label={p.title+' — ₦'+p.price.toLocaleString('en-NG')} title={p.title} onClick={e=>{setChosen(p.id);if(!fresh||p.enabled===false){setNotice('This plan is currently unavailable for purchase. Please refresh availability or try again later. No money has been deducted.');return;}setNotice('');if(phoneValid)review(p);else e.currentTarget.form?.reportValidity()}}>
     <strong>{info.size}{info.unit&&<span className="ds-unit">{info.unit}</span>}</strong>
     <small className="ds-validity">{info.validity}</small>
     <b>₦{p.price.toLocaleString('en-NG')}</b>
     {info.detail&&<span className="ds-plan-category">{info.detail}</span>}
    </button>;
   })}</div>}
   {offers!==null&&!filtered.length&&<p className="ds-empty" role="status">No matching plans.</p>}
   {notice&&<p className="ds-empty" role="alert">{notice}</p>}
   {plan&&<div className="datareview"><div><small>Selected bundle</small><strong>{plan.title} · ₦{plan.price.toLocaleString('en-NG')}</strong></div><button className="primary" disabled={!valid}>Continue →</button></div>}
  </section>
  {order&&<Checkout order={order} close={()=>{setOrder(undefined);setChosen('');setNotice('');void refresh()}}/>}
 </form>;
}

type ReviewOrder={ref:string;reference:string|null;reported:string;state:string;recipient:string;cost:number;ready:boolean;network:string;processor:string;legacy:boolean};
type Limit={processor:'tosy';remaining_kobo:number};
export function CustomerDataReview({go}:{go:(view:string)=>void}){
 const [orders,setOrders]=useState<ReviewOrder[]>([]),[limits,setLimits]=useState<Limit[]>([]),[tosy,setTosy]=useState<number|null>(null),[message,setMessage]=useState('Checking orders…'),[checked,setChecked]=useState(''),[busy,setBusy]=useState(false),[budget,setBudget]=useState(''),[processor]=useState<'tosy'>('tosy'),[budgetVerified,setBudgetVerified]=useState(false);
 const refresh=useCallback(async()=>{try{const result=await request('/api/customer-data/review');setOrders(result.orders||[]);setLimits(result.limits||[]);setTosy(typeof result.tosyBalance==='number'?result.tosyBalance:null);setMessage(result.orders?.length?'':'No customer data order recorded.')}catch{setMessage('Unable to load order status.')}},[]);
 useEffect(()=>{void refresh();const t=setInterval(refresh,15000);return()=>clearInterval(t)},[refresh]);
 async function resolve(order:ReviewOrder,outcome:'success'|'refunded'){
  if(checked!==order.ref||busy||!order.ready||order.state!=='pending')return;
  setBusy(true);setChecked('');
  try{const result=await request('/api/customer-data/review',{ref:order.ref,outcome,processor:order.processor,legacy:order.legacy,verified:true});await refresh();setMessage(result.state==='success'?'Delivery confirmed.':result.state==='refunded'?'Wallet refunded.':'Review unavailable.')}catch{setMessage('Unable to resolve. Refresh the order before trying again.')}finally{setBusy(false)}
 }
 async function saveBudget(e:React.FormEvent){
  e.preventDefault();const kobo=Math.round(Number(budget)*100);
  if(!budgetVerified||!/^\d+(?:\.\d{1,2})?$/.test(budget)||!Number.isSafeInteger(kobo)||kobo<0||kobo>5000000||busy)return;
  setBusy(true);setBudgetVerified(false);
  try{await request('/api/customer-data/review',{action:'budget',processor,kobo,verified:true});setBudget('');await refresh();setMessage('Spending ceiling saved.')}catch{setMessage('Unable to save budget.')}finally{setBusy(false)}
 }
 return <section className="svc-card pc-form"><h3>Data order management</h3>
 {message&&<p role="status">{message}</p>}
 <h4>Supplier funding</h4>
 {limits.map(l=><p key={l.processor}>Tosy spending ceiling: ₦{(Number(l.remaining_kobo)/100).toFixed(2)}{l.remaining_kobo===0?' (automatic live-balance limit)':''}</p>)}
 <p>Tosy verified live balance: {tosy===null?'Not available':'₦'+(tosy/100).toFixed(2)}</p>
 <form className="pc-form" onSubmit={saveBudget}>
  <label>Supplier</label><strong>Tosy</strong>
  <label htmlFor="data-budget">Available supplier spending ceiling (NGN)</label><input id="data-budget" type="number" min="0" max="50000" step=".01" value={budget} onChange={e=>{setBudget(e.target.value);setBudgetVerified(false)}} required/>
  <label><input type="checkbox" checked={budgetVerified} onChange={e=>setBudgetVerified(e.target.checked)}/> I checked the supplier wallet balance and confirm this spending ceiling.</label>
  <button className="outline" disabled={!budgetVerified||busy}>Save spending ceiling</button>
 </form>
 {orders.map(order=><section key={order.ref} className="svc-card pc-form"><h4>{order.network} data · {order.processor==='alrahuz'?'Alrahuz':order.processor==='faiz'?'Faiz':'Tosy'}</h4><dl><dt>Order</dt><dd style={{overflowWrap:'anywhere'}}>{order.ref}</dd><dt>Recipient</dt><dd>{order.recipient}</dd><dt>Wallet amount</dt><dd>₦{(order.cost/100).toFixed(2)}</dd><dt>Status</dt><dd>{order.state}</dd><dt>Processor report</dt><dd>{order.reported.replace('_',' ')}</dd>{order.reference&&<><dt>Receipt reference</dt><dd>{order.reference}</dd></>}</dl>
 {order.state==='pending'&&<><p>Verify the actual delivery or confirmed failure against the processor record. Never refund an uncertain order.</p><label><input type="checkbox" checked={checked===order.ref} onChange={e=>setChecked(e.target.checked?order.ref:'')} disabled={!order.ready||busy}/> I have verified the outcome of this exact order.</label>{!order.ready&&<p>Wait for the submission to finish before resolving.</p>}<button className="primary" disabled={checked!==order.ref||busy||!order.ready} onClick={()=>resolve(order,'success')}>Mark delivered</button><button className="outline" disabled={checked!==order.ref||busy||!order.ready} onClick={()=>resolve(order,'refunded')}>Refund ₦{(order.cost/100).toFixed(2)} if confirmed failed</button></>}</section>)}
 <button className="outline" onClick={()=>go('Data')}>Open customer Data page</button>
 <button className="outline" onClick={()=>{setChecked('');void refresh()}}>Refresh orders</button>
 </section>;
}
