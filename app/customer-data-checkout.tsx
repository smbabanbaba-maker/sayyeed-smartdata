'use client';
import {useCallback,useEffect,useState} from 'react';
import Checkout,{type Order} from './checkout';
import {supabase} from './account';
import {CarrierPicker,RecipientField} from './network-recipient';

async function request(path:string,body?:object){
 const {data}=await supabase().auth.getSession();
 if(!data.session)throw Error('Sign in first');
 const r=await fetch(path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store'});
 const json=await r.json();
 if(!r.ok)throw Error(json.error||'Please check again shortly.');
 return json;
}
type Offer={sku:string;network:string;title:string;price:number;enabled:boolean};
const displayNetwork=(n:string)=>n.toUpperCase();
export function CustomerDataCheckout({scope,selection='1'}:{scope:string;selection?:'1'|'2'}){
 const [offers,setOffers]=useState<Offer[]|null>(null),[error,setError]=useState(false),[phone,setPhone]=useState(''),[order,setOrder]=useState<Order>(),[network,setNetwork]=useState('MTN'),[chosen,setChosen]=useState(''),[ported,setPorted]=useState(false);
 const refresh=useCallback(async()=>{try{const v=await request('/api/customer-data/offers?selection='+selection);setOffers(Array.isArray(v.offers)?v.offers:[]);setError(false)}catch{setOffers([]);setError(true)}},[selection]);
 useEffect(()=>{void refresh();const timer=setInterval(refresh,45000);return()=>clearInterval(timer)},[refresh]);
 const networkOffers=offers?.filter(p=>p.network===displayNetwork(network))||[],plan=networkOffers.find(p=>p.sku===chosen),valid=!!plan?.enabled&&/^0[789]\d{9}$/.test(phone);
 if(offers===null)return <p className="pc-note" role="status">Checking available purchases…</p>;
 return <section className="svc-card pc-form" aria-label={'Buy Data '+selection}>
  <div className="pc-list-heading"><h3>Buy Data {selection}</h3><span>{networkOffers.filter(p=>p.enabled).length} available</span></div>
  <form className="pc-form" onSubmit={e=>{e.preventDefault();if(valid&&plan)setOrder({service:'Data',network:plan.network,phone,amount:plan.price,sku:plan.sku,bundle:plan.title,ref:crypto.randomUUID(),customerData:true,ported})}}>
   <CarrierPicker network={network} onChange={n=>{setNetwork(n);setChosen('')}}/>
   <RecipientField id="customer-data-recipient" scope={scope} value={phone} onValueChange={setPhone} label="Recipient phone number"/>
   <label htmlFor="customer-bundle">Choose data plan</label>
   <select id="customer-bundle" required value={chosen} onChange={e=>setChosen(e.target.value)}>
    <option value="">Select a plan</option>
    {networkOffers.map(p=><option key={p.sku} value={p.sku} disabled={!p.enabled}>{p.title} — ₦{p.price.toLocaleString('en-NG')}{p.enabled?'':' · unavailable'}</option>)}
   </select>
   <label className="pay-sheet-consent"><input type="checkbox" checked={ported} onChange={e=>setPorted(e.target.checked)}/> Number has been moved to this network</label>
   {error?<p role="status">Could not load purchase options. <button type="button" className="outline" onClick={refresh}>Refresh</button></p>:!networkOffers.some(p=>p.enabled)&&<p className="pc-note">Purchases for this network are temporarily unavailable.</p>}
   <div className="pc-summary-row"><strong>Total payable</strong><b>{plan?'₦'+plan.price.toLocaleString('en-NG'):'—'}</b></div>
   <button className="primary" disabled={!valid}>Review purchase →</button>
  </form>
  <p className="pc-note">Pay with your wallet. Check Transactions for delivery status.</p>
  {order&&<Checkout order={order} close={()=>{setOrder(undefined);setChosen('');void refresh()}}/>}
 </section>;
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
  try{const result=await request('/api/customer-data/review',{ref:order.ref,outcome,legacy:order.legacy,verified:true});await refresh();setMessage(result.state==='success'?'Delivery confirmed.':result.state==='refunded'?'Wallet refunded.':'Review unavailable.')}catch{setMessage('Unable to resolve. Refresh the order before trying again.')}finally{setBusy(false)}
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
 {orders.map(order=><section key={order.ref} className="svc-card pc-form"><h4>{order.network} data · {order.processor==='faiz'?'Faiz':'Tosy'}</h4><dl><dt>Order</dt><dd style={{overflowWrap:'anywhere'}}>{order.ref}</dd><dt>Recipient</dt><dd>{order.recipient}</dd><dt>Wallet amount</dt><dd>₦{(order.cost/100).toFixed(2)}</dd><dt>Status</dt><dd>{order.state}</dd><dt>Processor report</dt><dd>{order.reported.replace('_',' ')}</dd>{order.reference&&<><dt>Receipt reference</dt><dd>{order.reference}</dd></>}</dl>
 {order.state==='pending'&&<><p>Verify the actual delivery or confirmed failure against the processor record. Never refund an uncertain order.</p><label><input type="checkbox" checked={checked===order.ref} onChange={e=>setChecked(e.target.checked?order.ref:'')} disabled={!order.ready||busy}/> I have verified the outcome of this exact order.</label>{!order.ready&&<p>Wait for the submission to finish before resolving.</p>}<button className="primary" disabled={checked!==order.ref||busy||!order.ready} onClick={()=>resolve(order,'success')}>Mark delivered</button><button className="outline" disabled={checked!==order.ref||busy||!order.ready} onClick={()=>resolve(order,'refunded')}>Refund ₦{(order.cost/100).toFixed(2)} if confirmed failed</button></>}</section>)}
 <button className="outline" onClick={()=>go('Data')}>Open customer Data page</button>
 <button className="outline" onClick={()=>{setChecked('');void refresh()}}>Refresh orders</button>
 </section>;
}
