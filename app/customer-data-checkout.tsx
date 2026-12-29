'use client';
import {useCallback,useEffect,useMemo,useState,type ReactNode} from 'react';
import Checkout,{type Order} from './checkout';
import {supabase} from './account';
import {RecipientField} from './network-recipient';
import {combineDataOptions,describeDataPlan,type DataOption,type PublicDataOffer} from '../lib/data-display';
import {dataValidityGroup} from '../lib/data-validity';
import './unified-data.css';
import OrbitLoader from './orbit-loader';
import TosyAdminPilot from './admin-tosy-pilot';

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
 const cacheKey='sy_data_offers_'+(offline?'offline':'online');const [ownerPilot,setOwnerPilot]=useState(false),[offers,setOffers]=useState<PublicDataOffer[]|null>(null),[fresh,setFresh]=useState(false),[error,setError]=useState(false),[phone,setPhone]=useState(''),[order,setOrder]=useState<Order>(),[network,setNetwork]=useState('MTN'),[chosen,setChosen]=useState(''),[ported,setPorted]=useState(false),[validity,setValidity]=useState<typeof validityFilters[number]>('All'),[columns,setColumns]=useState<2|3>(3),[notice,setNotice]=useState('');
 const refresh=useCallback(async()=>{
  try{
   const buy=await request('/api/customer-data/offers'+(offline?'?mode=offline':''));
   setOwnerPilot(buy.operator===true);const list=Array.isArray(buy.offers)?buy.offers:[];
   setOffers(list);setChosen('');setFresh(true);setError(false);
   try{sessionStorage.setItem(cacheKey,JSON.stringify(list))}catch{}
  }catch{
   setOffers([]);setChosen('');setFresh(false);try{sessionStorage.removeItem(cacheKey)}catch{}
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
 if(ownerPilot)return <TosyAdminPilot/>;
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
   {offers===null?<OrbitLoader detail={'Fetching latest '+(network||'data')+' plans…'} cards={columns*2}/>:<div className={'dataplans ds-grid ds-cols-'+columns} role="group" aria-label="Data plans">{filtered.map(p=>{
    const selected=p.id===chosen,info=describeDataPlan(p.title,p.network);
    return <button type="button" className={'ds-plan '+(selected?'selected ':'')+(!info.unit?' ds-text-size':'')} key={p.id} aria-pressed={selected} aria-disabled={!fresh||p.enabled===false} aria-label={p.title+' — ₦'+p.price.toLocaleString('en-NG')} title={p.title} onClick={e=>{setChosen(p.id);if(!fresh||p.enabled===false){setNotice('This plan is currently unavailable for purchase. Please refresh availability or try again later. No money has been deducted.');return;}setNotice('');if(phoneValid)review(p);else e.currentTarget.form?.reportValidity()}}>
     <strong>{info.size}{info.unit&&<span className="ds-unit">{info.unit}</span>}</strong>
     <small className="ds-validity">{info.validity}</small>
     <b>₦{p.price.toLocaleString('en-NG')}</b>
    </button>;
   })}</div>}
   {offers!==null&&!filtered.length&&<p className="ds-empty" role="status">No matching plans.</p>}
   {notice&&<p className="ds-empty" role="alert">{notice}</p>}
   {plan&&<div className="datareview"><div><small>Selected bundle</small><strong>{plan.title} · ₦{plan.price.toLocaleString('en-NG')}</strong></div><button className="primary" disabled={!valid}>Continue →</button></div>}
  </section>
  {order&&<Checkout order={order} close={()=>{setOrder(undefined);setChosen('');setNotice('');void refresh()}}/>}
 </form>;
}

type ReviewOrder={ref:string;reference:string|null;reported:string;state:string;recipient:string;cost:number;ready:boolean;network:string;processor:'alrahuz'};
export function CustomerDataReview({go}:{go:(view:string)=>void}){
 const [orders,setOrders]=useState<ReviewOrder[]>([]),[message,setMessage]=useState('Checking orders…'),[checked,setChecked]=useState(''),[busy,setBusy]=useState(false);
 const refresh=useCallback(async()=>{try{const result=await request('/api/customer-data/review');setOrders(result.orders||[]);setMessage(result.orders?.length?'':'No Alrahuz data order recorded.')}catch{setMessage('Unable to load data order status.')}},[]);
 useEffect(()=>{void refresh();const t=setInterval(()=>{void refresh()},15000);return()=>clearInterval(t)},[refresh]);
 async function verify(order:ReviewOrder){
  if(busy||!order.ready||order.state!=='pending')return;
  setBusy(true);setChecked(order.ref);
  try{
   const result=await request('/api/customer-data/review',{action:'verify',ref:order.ref});
   await refresh();
   setMessage(result.state==='success'?'ALRAHUZ confirms delivery. Wallet settlement completed.':result.state==='refunded'?'ALRAHUZ confirms failure. Wallet refund completed.':result.reason||'ALRAHUZ has not confirmed a final outcome. The order remains pending; do not retry.');
  }catch(e){setMessage(e instanceof Error?e.message:'Verification failed. No manual settlement was made.')}
  finally{setBusy(false)}
 }
 return <section className="svc-card pc-form"><h3>Data order management</h3><p role="status">{message}</p>
 {orders.map(order=><section key={order.ref} className="svc-card pc-form"><h4>{order.network} data · Alrahuz</h4><dl><dt>Order</dt><dd style={{overflowWrap:'anywhere'}}>{order.ref}</dd><dt>Recipient</dt><dd>{order.recipient}</dd><dt>Wallet amount</dt><dd>₦{(order.cost/100).toFixed(2)}</dd><dt>Status</dt><dd>{order.state}</dd><dt>Provider report</dt><dd>{order.reported.replace('_',' ')}</dd>{order.reference&&<><dt>Receipt reference</dt><dd>{order.reference}</dd></>}</dl>
 {order.state==='pending'&&<><p>Use the authenticated ALRAHUZ verification endpoint. The system will settle success or refund only after the provider confirms the matching order details.</p>{!order.ready&&<p>Wait until the order is at least two minutes old before verification.</p>}<button className="primary" disabled={busy||!order.ready} onClick={()=>void verify(order)}>{busy&&checked===order.ref?'Verifying with ALRAHUZ…':'Verify with ALRAHUZ'}</button></>}</section>)}
 <button className="outline" onClick={()=>go('Data')}>Open customer Data page</button><button className="outline" onClick={()=>{setChecked('');void refresh()}}>Refresh orders</button>
 </section>;
}
