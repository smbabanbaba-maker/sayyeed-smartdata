'use client';
import {useCallback,useEffect,useState} from 'react';
import Checkout,{type Order} from './checkout';
import {supabase} from './account';
import {RecipientField} from './network-recipient';

async function request(path:string,body?:object){
 const {data}=await supabase().auth.getSession();
 if(!data.session)throw Error('Sign in first');
 const r=await fetch(path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store'});
 const json=await r.json();
 if(!r.ok)throw Error(json.error||'Please check again shortly.');
 return json;
}
export function CustomerDataCheckout({scope}:{scope:string}){
 const [active,setActive]=useState<boolean|null>(null),[phone,setPhone]=useState(''),[order,setOrder]=useState<Order>();
 const refresh=useCallback(async()=>{try{const v=await request('/api/checkout',{action:'status',service:'Data',customerData:true});setActive(v.active===true)}catch{setActive(false)}},[]);
 useEffect(()=>{void refresh();const timer=setInterval(refresh,30000);return()=>clearInterval(timer)},[refresh]);
 if(active===null)return <p className="pc-note" role="status">Checking available purchases…</p>;
 if(!active&&!order)return <div className="svc-card"><h3>Data purchases temporarily unavailable</h3><p className="pc-note">Check back later or review your recent orders in Transactions.</p></div>;
 return <section className="svc-card pc-form" aria-label="Buy mobile data">
  <div className="pc-list-heading"><h3>Buy data</h3><span>MTN</span></div>
  <div className="pc-summary-row"><div><small>Daily bundle</small><strong>75 MB · 1 day</strong></div><b>₦165</b></div>
  <form onSubmit={e=>{e.preventDefault();if(active&&/^0[789]\d{9}$/.test(phone))setOrder({service:'Data',network:'MTN',phone,amount:165,plan:213,sku:'MTN-75MB-1D',bundle:'75 MB · 1 day',ref:crypto.randomUUID(),customerData:true})}}>
   <RecipientField id="customer-data-recipient" scope={scope} value={phone} onValueChange={setPhone} label="MTN phone number"/>
   <button className="primary" disabled={!active||!/^0[789]\d{9}$/.test(phone)}>Review purchase →</button>
  </form>
  <p className="pc-note">Pay from your wallet. Check Transactions for delivery status.</p>
  {order&&<Checkout order={order} close={()=>{setOrder(undefined);void refresh()}}/>}
 </section>;
}

type ReviewOrder={ref:string;reference:string|null;reported:string;state:string;recipient:string;cost:number;ready:boolean};
export function CustomerDataReview({go}:{go:(view:string)=>void}){
 const [order,setOrder]=useState<ReviewOrder|null>(null),[message,setMessage]=useState('Checking orders…'),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false);
 const refresh=useCallback(async()=>{try{const result=await request('/api/customer-data/review');setOrder(result.order);setMessage(result.order?'':'No customer order yet.')}catch{setMessage('Unable to load order status.')}},[]);
 useEffect(()=>{void refresh();const t=setInterval(refresh,15000);return()=>clearInterval(t)},[refresh]);
 async function resolve(outcome:'success'|'refunded'){
  if(!order||!checked||busy||!order.ready||order.state!=='pending')return;
  setBusy(true);setChecked(false);
  try{const result=await request('/api/customer-data/review',{ref:order.ref,outcome,verified:true});setMessage(result.state==='success'?'Delivery confirmed.':result.state==='refunded'?'Wallet refunded.':'Review unavailable.');await refresh()}catch{setMessage('Unable to resolve. Refresh the order before trying again.')}finally{setBusy(false)}
 }
 return <section className="svc-card pc-form"><h3>Data orders</h3>
 {message&&<p role="status">{message}</p>}
 {order&&<><dl><dt>Order</dt><dd style={{overflowWrap:'anywhere'}}>{order.ref}</dd><dt>Recipient</dt><dd>{order.recipient}</dd><dt>Wallet amount</dt><dd>₦{(order.cost/100).toFixed(2)}</dd><dt>Status</dt><dd>{order.state}</dd><dt>Processor report</dt><dd>{order.reported.replace('_',' ')}</dd>{order.reference&&<><dt>Receipt reference</dt><dd>{order.reference}</dd></>}</dl>
 {order.state==='pending'&&<><p>Verify the actual delivery or confirmed failure against the processor record. Never refund an uncertain order.</p><label><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)} disabled={!order.ready||busy}/> I have verified the outcome for this exact order.</label>{!order.ready&&<p>Wait for the submission to finish before resolving.</p>}<button className="primary" disabled={!checked||busy||!order.ready} onClick={()=>resolve('success')}>Mark delivered</button><button className="outline" disabled={!checked||busy||!order.ready} onClick={()=>resolve('refunded')}>Refund ₦{(order.cost/100).toFixed(2)} if confirmed failed</button></>}</>}
 <button className="outline" onClick={()=>go('Data')}>Open customer Data page</button>
 <button className="outline" onClick={()=>{setChecked(false);void refresh()}}>Refresh order</button>
 </section>;
}
