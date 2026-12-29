'use client';
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {supabase} from './account';

type Readiness={
 state:string;pilot_enabled:boolean;provider_configured:boolean;policy_open:boolean;
 provider_wallet_kobo:number|null;purchase_performed:boolean;wallet_changed:boolean;
 plan:{id:number;network:string;size:string;validity:string;supplier_cost_kobo:number;retail_price_kobo:number}
};
type Result={state?:string;message?:string;error?:string;verified?:boolean;exact_match?:boolean;provider_order_id?:number};
const money=(v:number|null|undefined)=>v===null||v===undefined?'Unavailable':new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'}).format(v/100);
export default function TosyAdminPilot(){
 const [ready,setReady]=useState<Readiness|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('Checking TOSY pilot readiness…');
 const [phone,setPhone]=useState(''),[pin,setPin]=useState(''),[ported,setPorted]=useState(false),[ref,setRef]=useState('');
 const [providerId,setProviderId]=useState(''),[ident,setIdent]=useState(''),[reconcileRef,setReconcileRef]=useState('');
 const token=useCallback(async()=>{const {data:{session}}=await supabase().auth.getSession();if(!session)throw Error('Sign in again to continue.');return session.access_token},[]);
 const refresh=useCallback(async()=>{
  setBusy(true);
  try{const access=await token();const r=await fetch('/api/admin/tosy-pilot',{headers:{Authorization:'Bearer '+access},cache:'no-store'});const data=await r.json();if(!r.ok)throw Error(data.message||data.error||'Readiness check failed.');setReady(data);setNotice(data.state==='ready'?'TOSY admin pilot is ready for an owner-approved test.':'TOSY pilot is not ready. Customer checkout remains disabled.');}
  catch(e){setReady(null);setNotice(e instanceof Error?e.message:'Readiness check unavailable.');}
  finally{setBusy(false);}
 },[token]);
 useEffect(()=>{void refresh()},[refresh]);
 const purchase=async(e:FormEvent)=>{
  e.preventDefault();
  if(!ready||ready.state!=='ready'||busy)return;
  if(!window.confirm('This sends one real MTN 500MB TOSY order and reserves the displayed amount from your wallet. Continue only if you approve this live test.'))return;
  setBusy(true);setNotice('Submitting the owner-only test order…');
  const orderRef=ref||crypto.randomUUID();setRef(orderRef);
  try{
   const access=await token();
   const r=await fetch('/api/admin/tosy-pilot',{method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({ref:orderRef,phone,pin,planId:208,ported})});
   const data:Result=await r.json();
   setPin('');
   const summary=(data.state||'unknown')+': '+(data.message||data.error|| (data.verified?'Provider details verified.':'Check this same order reference before retrying.'));
   if(data.state==='success'||data.state==='refunded'){setPhone('');setRef('');}
   await refresh();
   setNotice(summary);
  }catch(e){setNotice(e instanceof Error?e.message:'Purchase result unknown. Check the same reference before retrying.');}
  finally{setBusy(false);}
 };
 const checkOrder=async()=>{
  if(!reconcileRef)return;
  setBusy(true);
  try{const access=await token();const r=await fetch('/api/admin/tosy-order-check?ref='+encodeURIComponent(reconcileRef),{headers:{Authorization:'Bearer '+access},cache:'no-store'});const data:Result=await r.json();setNotice(r.ok?'Provider lookup: '+(data.state||'unknown')+'. Exact match: '+String(data.exact_match===true):data.message||data.error||'Order check failed.');}
  catch(e){setNotice(e instanceof Error?e.message:'Order check unavailable.');}
  finally{setBusy(false);}
 };
 const reconcile=async(e:React.FormEvent)=>{
  e.preventDefault();if(!reconcileRef||!providerId||!ident)return;
  setBusy(true);
  try{const access=await token();const r=await fetch('/api/admin/tosy-order-check',{method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({ref:reconcileRef,provider_id:providerId,ident})});const data:Result=await r.json();setNotice((data.state||'unknown')+': '+(data.message||data.error||(data.exact_match?'Provider details matched.':'No settlement was made.')));if(data.exact_match){setProviderId('');setIdent('');}}
  catch(e){setNotice(e instanceof Error?e.message:'Reconciliation unavailable.');}
  finally{setBusy(false);}
 };
 return <section className="ao-tosy-pilot">
  <div className="ao-surface">
   <div className="ao-head"><div><h3>TOSY owner pilot</h3><small>Admin-only · MTN 500MB · one-month plan</small></div><button className="outline" disabled={busy} onClick={()=>void refresh()}>{busy?'Checking…':'Refresh readiness'}</button></div>
   {ready&&<div className="ao-grid">
    <div className="ao-tile"><small>Provider wallet</small><strong>{money(ready.provider_wallet_kobo)}</strong></div>
    <div className="ao-tile"><small>Supplier cost</small><strong>{money(ready.plan.supplier_cost_kobo)}</strong></div>
    <div className="ao-tile"><small>Customer retail</small><strong>{money(ready.plan.retail_price_kobo)}</strong></div>
    <div className="ao-tile"><small>Pilot switch</small><strong>{ready.pilot_enabled?'Enabled':'Disabled'}</strong></div>
   </div>}
   <p role="status" aria-live="polite">{notice}</p>
   <div className="ao-status"><span>TOSY API credentials</span><b>{ready?.provider_configured?'Configured':'Unavailable'}</b></div>
   <div className="ao-status"><span>Pricing policy</span><b>{ready?.policy_open?'Open':'Paused / unknown'}</b></div>
   <div className="ao-status"><span>Customer checkout</span><b>Disabled</b></div>
   <small>The readiness check is read-only. It does not submit an order or change any wallet.</small>
  </div>
  <div className="ao-surface">
   <h4>Run one supervised test</h4>
   <p>Only submit after the readiness status says ready and you approve the displayed retail amount.</p>
   <form className="ao-tosy-form" onSubmit={purchase}>
    <label>MTN phone number<input value={phone} onChange={e=>setPhone(e.target.value.replace(/[^0-9]/g,'').slice(0,11))} inputMode="numeric" placeholder="08012345678" required pattern="0[789][0-9]{9}"/></label>
    <label>4-digit transaction PIN<input value={pin} onChange={e=>setPin(e.target.value.replace(/[^0-9]/g,'').slice(0,4))} inputMode="numeric" type="password" autoComplete="off" required pattern="[0-9]{4}"/></label>
    <label className="ao-tosy-check"><input type="checkbox" checked={ported} onChange={e=>setPorted(e.target.checked)}/> Number is ported</label>
    <button className="primary" disabled={busy||ready?.state!=='ready'||!/^0[789][0-9]{9}$/.test(phone)||!/^\\d{4}$/.test(pin)}>Submit one MTN 500MB test</button>
    {ref&&<small>Keep this order reference for checking: {ref}</small>}
   </form>
  </div>
  <div className="ao-surface">
   <h4>Reconcile an existing TOSY order</h4>
   <p>Use the same EL SAYYEED order reference. A provider ID and ident are checked against phone, network, plan and amount before settlement.</p>
   <label>EL SAYYEED order reference<input value={reconcileRef} onChange={e=>setReconcileRef(e.target.value.trim())} placeholder="Order UUID" autoComplete="off"/></label>
   <div className="ao-presets"><button type="button" className="outline" disabled={busy||!reconcileRef} onClick={()=>void checkOrder()}>Read provider status</button></div>
   <form className="ao-tosy-form" onSubmit={reconcile}>
    <label>TOSY provider order ID<input value={providerId} onChange={e=>setProviderId(e.target.value.replace(/[^0-9]/g,'').slice(0,20))} inputMode="numeric" placeholder="Provider numeric ID" required/></label>
    <label>TOSY ident<input value={ident} onChange={e=>setIdent(e.target.value.replace(/[^A-Za-z0-9_-]/g,'').slice(0,128))} placeholder="Provider ident" required/></label>
    <button className="outline" disabled={busy||!reconcileRef||!providerId||!ident}>Verify and reconcile exact order</button>
   </form>
  </div>
 </section>;
}
