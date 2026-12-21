'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import Checkout,{type Order} from './checkout';
import {supabase} from './account';
import {RecipientField} from './network-recipient';
import {combineDataOptions,describeDataPlan,type DataOption,type PublicDataOffer,type ListedDataPlan} from '../lib/data-display';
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
export function CustomerDataCheckout({scope,onHistory,offline=false}:{scope:string;onHistory:()=>void;offline?:boolean}){
 const [offers,setOffers]=useState<PublicDataOffer[]|null>(null),[listed,setListed]=useState<ListedDataPlan[]>([]),[error,setError]=useState(false),[phone,setPhone]=useState(''),[order,setOrder]=useState<Order>(),[network,setNetwork]=useState('MTN'),[chosen,setChosen]=useState(''),[ported,setPorted]=useState(false),[validity,setValidity]=useState<typeof validityFilters[number]>('All'),[columns,setColumns]=useState<2|3>(3);
 const refresh=useCallback(async()=>{
  const [buy,catalog]=await Promise.allSettled([request('/api/customer-data/offers'+(offline?'?mode=offline':'')),offline?Promise.resolve({items:[]}):fetch('/api/service-catalog?service=data',{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error('Catalog unavailable');return r.json()})]);
  const valid=buy.status==='fulfilled'&&Array.isArray(buy.value.offers);
  setOffers(valid?buy.value.offers:[]);
  setError(!valid);
  setListed(catalog.status==='fulfilled'&&Array.isArray(catalog.value.items)?catalog.value.items:[]);
 },[offline]);
 useEffect(()=>{void refresh();const timer=setInterval(refresh,45000);return()=>clearInterval(timer)},[refresh]);
 const options=useMemo(()=>combineDataOptions(offers||[],listed),[offers,listed]);
 const networkOffers=options.filter(p=>p.network===displayNetwork(network));
 const filtered=networkOffers.filter(p=>validity==='All'||dataValidityGroup(p.title.split(' · ').at(-1)||p.title)===validity);
 const enabledCount=networkOffers.filter(p=>p.enabled).length;
 const plan=networkOffers.find(p=>p.sku===chosen);
 const phoneValid=/^0[789]\d{9}$/.test(phone);
 const valid=!!plan?.enabled&&!!plan?.sku&&phoneValid;
 function review(p:DataOption|undefined){
  if(!p?.enabled||!p.sku||!phoneValid)return;
  setOrder({service:'Data',network:p.network,phone,amount:p.price,sku:p.sku,bundle:p.title,ref:crypto.randomUUID(),customerData:true,ported});
 }
 function changeNetwork(n:string){
  setNetwork(n);setChosen('');setValidity('All');setPorted(false);
 }
 return <form className="datahub buydatareference data-shop customer-data-shop" aria-label="Buy mobile data" onSubmit={e=>{e.preventDefault();review(plan)}}>
  <section className="ds-recipient-card">
   <div className="ds-title"><h2>{offline?'Offline Data plans':'Mobile Data'}</h2><button type="button" onClick={onHistory}>History</button></div>
   <div className="ds-promo"><div><strong>Stay connected.</strong><p>{offline?'USSD-eligible plans — purchase online with your wallet.':'Find the right bundle for your network.'}</p></div></div>
   <RecipientField id="customer-data-recipient" scope={scope} network={network} onChange={changeNetwork} value={phone} onValueChange={setPhone} label="Recipient phone number"/>
   <label className="ds-ported"><input type="checkbox" checked={ported} onChange={e=>setPorted(e.target.checked)}/> Number has been ported</label>
  </section>
  <section className="ds-plans-card">
   <div className="ds-plans-heading"><div><h3>Data Plans</h3><small>{!network?'Choose your network':offers===null?'Loading plans…':error?'Availability could not be verified':enabledCount?enabledCount+' available':'Purchases temporarily unavailable'}</small></div>
    <div className="ds-grid-toggle" role="group" aria-label="Plan layout">{([3,2] as const).map(n=><button type="button" key={n} aria-label={n+' columns'} aria-pressed={columns===n} onClick={()=>setColumns(n)}><span style={{gridTemplateColumns:'repeat('+n+', 1fr)'}}>{Array.from({length:n*2},(_,i)=><i key={i}/>)}</span></button>)}</div>
   </div>
   <div className="ds-duration" role="group" aria-label="Plan validity">{validityFilters.map(v=><button type="button" key={v} aria-pressed={validity===v} className={validity===v?'ds-active':''} onClick={()=>{setValidity(v);setChosen('')}}>{v}</button>)}</div>
   {error&&<button type="button" className="ds-refresh" onClick={refresh}>Refresh availability</button>}
   <div className={'dataplans ds-grid ds-cols-'+columns} role="group" aria-label="Data plans">{filtered.map(p=>{
    const selected=p.enabled&&p.sku===chosen,info=describeDataPlan(p.title,p.network);
    return <button type="button" className={'ds-plan '+(selected?'selected ':'')+(!p.enabled?'ds-unavailable':'')+(!info.unit?' ds-text-size':'')} key={p.id} aria-pressed={selected} disabled={!p.enabled||!p.sku} aria-label={p.title+' — ₦'+p.price.toLocaleString('en-NG')+(p.enabled?'':' — unavailable')} title={p.title} onClick={e=>{if(!p.enabled||!p.sku)return;setChosen(p.sku);if(phoneValid)review(p);else e.currentTarget.form?.reportValidity()}}>
     <strong>{info.size}{info.unit&&<span className="ds-unit">{info.unit}</span>}</strong>
     <small className="ds-validity">{info.validity}</small>
     <b>₦{p.price.toLocaleString('en-NG')}</b>
     {info.detail&&<span className="ds-plan-category">{info.detail}</span>}
     {!p.enabled&&<span className="ds-unavailable-label">Unavailable</span>}
    </button>;
   })}</div>
   {offers!==null&&!filtered.length&&<p className="ds-empty" role="status">No matching plans.</p>}
   {plan?.enabled&&<div className="datareview"><div><small>Selected bundle</small><strong>{plan.title} · ₦{plan.price.toLocaleString('en-NG')}</strong></div><button className="primary" disabled={!valid}>Continue →</button></div>}
  </section>
  {order&&<Checkout order={order} close={()=>{setOrder(undefined);setChosen('');void refresh()}}/>}
 </form>;
}

type ReviewOrder={ref:string;reference:string|null;reported:string;state:string;recipient:string;cost:number;ready:boolean;network:string;processor:string;legacy:boolean};
type Limit={processor:'faiz'|'tosy';remaining_kobo:number};
export function CustomerDataReview({go}:{go:(view:string)=>void}){
 const [orders,setOrders]=useState<ReviewOrder[]>([]),[limits,setLimits]=useState<Limit[]>([]),[tosy,setTosy]=useState<number|null>(null),[message,setMessage]=useState('Checking orders…'),[checked,setChecked]=useState(''),[busy,setBusy]=useState(false),[budget,setBudget]=useState(''),[processor,setProcessor]=useState<'faiz'|'tosy'>('faiz'),[budgetVerified,setBudgetVerified]=useState(false);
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
 {limits.map(l=><p key={l.processor}>{l.processor==='faiz'?'Faiz':'Tosy'} spending ceiling: ₦{(Number(l.remaining_kobo)/100).toFixed(2)}{l.processor==='tosy'&&l.remaining_kobo===0?' (automatic live-balance limit)':''}</p>)}
 <p>Tosy verified live balance: {tosy===null?'Not available':'₦'+(tosy/100).toFixed(2)}</p>
 <form className="pc-form" onSubmit={saveBudget}>
  <label htmlFor="data-processor">Supplier</label><select id="data-processor" value={processor} onChange={e=>{setProcessor(e.target.value as 'faiz'|'tosy');setBudgetVerified(false)}}><option value="faiz">Faiz</option><option value="tosy">Tosy</option></select>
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
