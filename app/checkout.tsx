'use client';
import {useState,useEffect,useRef,type FormEvent} from 'react';
import {createPortal} from 'react-dom';
import './checkout-sheet.css';
import {TRANSACTION_PIN_LENGTH,TRANSACTION_PIN_PATTERN,isTransactionPin,normalizeTransactionPin} from '../lib/transaction-pin';
import {supabase} from './account';
import OrbitLoader from './orbit-loader';
async function call(payload:object){
 const {data}=await supabase().auth.getSession();
 if(!data.session)return {status:'signin'};
 const res=await fetch('/api/checkout',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store',signal:AbortSignal.timeout(20000)});
 const result=await res.json().catch(()=>({status:'unavailable'}));
 return result&&typeof result.status==='string'?result:{status:'unavailable'};
}
const messages:Record<string,string>={pending_network:'The data provider did not respond because of a network issue or timeout. Your order is being checked; do not pay again.',review_rejected:'The data provider rejected this order. It has been saved for Admin review; do not pay again.',pending_unconfirmed:'The data provider has not fully confirmed this order. It is being checked; do not pay again.',
 saved:'Transaction PIN saved.',signin:'Sign in with a verified email first.',password:'Could not confirm your account password.',incorrect:'Incorrect PIN.',locked:'Too many attempts. Try again in 15 minutes.',setup:'Set your new 4-digit transaction PIN in Settings. If you already had a PIN, reset it.',invalid:'Check the phone number, network, amount and four-digit PIN.',pending:'The data provider has not confirmed the result yet. Your order is being checked; do not pay again.',review:'The data provider rejected or did not accept this request. Your wallet is being checked; do not pay again until the order is resolved.',duplicate:'Recent or pending purchase. Check your history.',success:'Purchase successful.',refunded:'Purchase failed. Your wallet has been refunded.',insufficient:'Insufficient wallet balance.',price:'Plan or price changed. Reload the plans.',disabled:'We cannot complete this purchase right now. Please try again shortly. No money has been deducted.',unavailable:'Unable to confirm. Check your history before retrying.'
};
export type Order={service:string;phone:string;network:string;amount:number;plan?:number;ref:string;bundle?:string;pilot?:boolean;ported?:boolean;accountType?:string;liveSak?:boolean;customerData?:boolean;alrahuz?:boolean;sku?:string;faceAmount?:number};
function LegacyCheckout({order,close}:{order?:Order;close?:()=>void}){
 const [state,setState]=useState('loading'),[busy,setBusy]=useState(false);
 useEffect(()=>{let live=true;call({action:'status',service:order?.service,customerData:order?.customerData,alrahuz:order?.alrahuz,sku:order?.sku,network:order?.network,amount:order?.amount,faceAmount:order?.faceAmount}).then(v=>{if(live)setState(v.status||(order&&!v.active?'disabled':order&&!v.configured?'setup':'ready'))}).catch(()=>{if(live)setState('unavailable')});return()=>{live=false}},[order]);
 async function submit(e:FormEvent<HTMLFormElement>){
 e.preventDefault();if(busy)return;
 const form=e.currentTarget,f=new FormData(form),pin=f.get('pin');
 if(!isTransactionPin(pin)){setState('invalid');return}
 if(!order&&pin!==f.get('confirm')){setState('mismatch');return}
 setBusy(true);
 try{const result=await call({...order,action:order?'purchase':'setup',password:f.get('password'),pin,acceptPilot:f.get('acceptPilot')==='on'});setState(result.status||'unavailable')}
 catch{setState(order?'pending':'unavailable')}finally{form.reset();setBusy(false)}
 }
 return <section className="sdwalletgroup checkoutbox premium-checkout"><div className="pc-checkout-heading"><span className="pc-checkout-lock" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg></span><div><h3>{order?'Review purchase':'Transaction PIN'}</h3><p>{order?'Confirm the amount and recipient':'Set or change your secure PIN'}</p></div></div>
 {order&&<div className="pc-checkout-receipt"><small>Total payable</small><strong className="pc-checkout-amount">₦{order.amount.toLocaleString('en-NG')}</strong><dl><div><dt>Service</dt><dd>{order.service}</dd></div><div><dt>Plan</dt><dd>{order.bundle||order.network}</dd></div><div><dt>Recipient</dt><dd>{order.phone}</dd></div></dl></div>}
 <p role="status" className={'pc-checkout-status pc-state-'+state}>{state==='loading'?'Checking account…':state==='mismatch'?'PINs do not match.':messages[state]}</p>
 {['ready','incorrect','password','mismatch','invalid'].includes(state)&&<form onSubmit={submit}>
 {order?.liveSak&&<label className="pc-consent"><input type="checkbox" name="acceptPilot" required/> I agree to this real service purchase from my wallet. If confirmation is delayed, check history before trying again.</label>}{order?.pilot&&<label className="pc-consent"><input type="checkbox" name="acceptPilot" required/> Operator test only: I agree to reserve ₦218 from my own app wallet and send one 500 MB purchase to the service processor. The order will remain pending until the provider receipt is verified. Do not retry.</label>}
 {!order&&<input required type="password" name="password" placeholder="Current account password" autoComplete="current-password"/>}
 <label className="pc-pin-label">Transaction PIN<input required type="password" inputMode="numeric" name="pin" pattern={TRANSACTION_PIN_PATTERN} maxLength={TRANSACTION_PIN_LENGTH} placeholder="Enter 4-digit PIN" autoComplete="off"/></label>
 {!order&&<input required type="password" inputMode="numeric" name="confirm" pattern={TRANSACTION_PIN_PATTERN} maxLength={TRANSACTION_PIN_LENGTH} placeholder="Confirm PIN" autoComplete="off"/>}
 <button disabled={busy} className="primary">{busy?'Please wait…':order?(order.pilot?'Test purchase ₦':'Pay ₦')+order.amount.toLocaleString('en-NG'):'Save PIN'}</button></form>}
 {order&&<button className="outline" disabled={busy} onClick={close}>{state==='success'||state==='pending'||state==='refunded'?'Done':'Back'}</button>}</section>
}

const readyStates=['ready','incorrect','invalid'];
// Customer-data availability is revalidated by the purchase endpoint itself.
// If the preliminary status probe is temporarily unavailable, allow one submit;
// the server still validates the SKU, price, wallet and order reservation.
const finalStates=['success','pending','review','pending_network','review_rejected','pending_unconfirmed','refunded','duplicate','unavailable','disabled','insufficient','price'];
function PurchaseSheet({order,close,balance}:{order:Order;close?: (completed?:boolean)=>void;balance?:string}){
 const [state,setState]=useState('loading'),[step,setStep]=useState<'review'|'pin'>('review'),[pin,setPin]=useState(''),[accepted,setAccepted]=useState(false),[busy,setBusy]=useState(false),[submitted,setSubmitted]=useState(false),[reason,setReason]=useState(''),[walletStatus,setWalletStatus]=useState('unknown');
 const busyRef=useRef(false),restoredRef=useRef(false),dialog=useRef<HTMLDivElement>(null),pinInput=useRef<HTMLInputElement>(null),pinForm=useRef<HTMLFormElement>(null);
 const amount='₦'+order.amount.toLocaleString('en-NG');
 const requiresConsent=!!(order.pilot||order.liveSak||order.customerData||order.alrahuz);
 const completed=submitted&&step==='pin'&&finalStates.includes(state);
 useEffect(()=>{restoredRef.current=false;try{const raw=sessionStorage.getItem('elsayyeed:checkout-result:'+order.ref);if(raw){const saved=JSON.parse(raw);if(saved&&saved.submitted===true&&typeof saved.state==='string'){setState(saved.state);setReason(typeof saved.reason==='string'?saved.reason:'');setWalletStatus(typeof saved.walletStatus==='string'?saved.walletStatus:'unknown');setSubmitted(true);setStep('pin');restoredRef.current=true;}}}catch{}},[order.ref]);
 useEffect(()=>{let live=true;if(submitted||restoredRef.current)return()=>{live=false};call({action:'status',service:order.service,customerData:order.customerData,alrahuz:order.alrahuz,sku:order.sku,network:order.network,amount:order.amount,faceAmount:order.faceAmount}).then(v=>{if(live&&!busyRef.current&&!submitted&&!restoredRef.current)setState(v.status||(!v.active?'disabled':!v.configured?'setup':'ready'))}).catch(()=>{if(live&&!busyRef.current&&!submitted&&!restoredRef.current)setState('unavailable')});return()=>{live=false}},[order.ref,submitted]);
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement|null;const overflow=document.body.style.overflow;document.body.style.overflow='hidden';
  dialog.current?.focus();
  return()=>{document.body.style.overflow=overflow;previous?.focus()};
 },[]);
 useEffect(()=>{if(step==='pin')pinInput.current?.focus({preventScroll:true})},[step]);
 useEffect(()=>{if(step!=='pin'||pin.length!==TRANSACTION_PIN_LENGTH||busyRef.current||!(readyStates.includes(state)||(order.customerData&&state==='unavailable'))||(requiresConsent&&!accepted))return;const timer=window.setTimeout(()=>pinForm.current?.requestSubmit(),120);return()=>window.clearTimeout(timer)},[step,pin,state,accepted,requiresConsent,order.customerData]);
 function dismiss(){if(!busyRef.current)close?.(completed)}
 function digit(value:string){if(!busyRef.current)setPin(p=>value==='back'?p.slice(0,-1):normalizeTransactionPin(p+value))}
 async function pay(e:FormEvent<HTMLFormElement>){
  e.preventDefault();e.stopPropagation();if(busyRef.current||!isTransactionPin(pin)||!(readyStates.includes(state)||(order.customerData&&state==='unavailable'))||(requiresConsent&&!accepted))return;
  busyRef.current=true;setBusy(true);setSubmitted(true);
  try{const result=await call({...order,action:'purchase',pin,acceptPilot:accepted});const detail=typeof result.reason==='string'&&result.reason.trim()?result.reason.trim():'';const http=Number(result.providerHttpStatus);const code=typeof result.providerErrorCode==='string'?result.providerErrorCode:'';const providerMessage=code==='network_or_timeout'?'The connection to the data provider timed out or failed before a response was received. The order is being checked; do not retry.':code==='provider_http_error'&&http>0?`The data provider returned HTTP ${http}. ${detail||'The provider rejected or could not process the request.'}`:code==='provider_error'?(detail||'The data provider returned an error response.'):code==='missing_provider_reference'?'The provider response did not include a transaction reference, so delivery cannot yet be confirmed.':code==='missing_status'||code==='unknown_status'?'The provider response did not contain a recognized transaction status. The order needs reconciliation.':'';const nextState=result.status||'unavailable',nextReason=detail||providerMessage||((nextState==='review'||nextState==='pending')&&Number.isInteger(http)&&http>0?`The data provider returned HTTP ${http}. Admin will check the provider response.`:'');const nextWallet=typeof result.walletStatus==='string'?result.walletStatus:nextState==='success'?'debited':nextState==='refunded'?'refunded':['review','pending','pending_network'].includes(nextState)?'pending':'not_debited';setReason(nextReason);setWalletStatus(nextWallet);setState(nextState);try{sessionStorage.setItem('elsayyeed:checkout-result:'+order.ref,JSON.stringify({submitted:true,state:nextState,reason:nextReason,walletStatus:nextWallet}))}catch{}}
  catch{const nextState='pending_network',nextReason='The request timed out or the connection was interrupted. The order status must be checked before retrying.';setState(nextState);setReason(nextReason);setWalletStatus('pending');try{sessionStorage.setItem('elsayyeed:checkout-result:'+order.ref,JSON.stringify({submitted:true,state:nextState,reason:nextReason,walletStatus:'pending'}))}catch{}}finally{setPin('');setBusy(false);busyRef.current=false}
 }
 const content=<div className="pay-sheet-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)dismiss()}}>
 <div className="pay-sheet" role="dialog" aria-modal="true" aria-labelledby="pay-sheet-title" tabIndex={-1} ref={dialog} onKeyDown={e=>{
  if(e.key==='Escape'){e.preventDefault();dismiss()}
  if(e.key==='Tab'){const nodes=Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),[href],[tabindex="0"]')||[]);const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement===dialog.current)){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}}
 }}>
 <div className="pay-sheet-grip"/><header className="pay-sheet-header"><button type="button" className="pay-sheet-close" aria-label={step==='pin'&&!completed?'Back':'Close'} disabled={busy} onClick={()=>{if(step==='pin'&&!completed){setStep('review');setPin('')}else dismiss()}}>{step==='pin'&&!completed?'‹':'×'}</button><h2 id="pay-sheet-title">{completed?'Payment status':step==='pin'?'Authorize payment':'Confirm payment'}</h2><span className="pay-sheet-secure">Secure</span></header>
 {completed?<div className="pay-sheet-result"><div className={'pay-sheet-result-icon '+(state==='success'?'ok':state==='refunded'?'fail':'wait')}>{state==='success'?'✓':state==='refunded'||state==='review'?'×':'…'}</div><h3>{state==='success'?'Payment successful':state==='refunded'?'Payment refunded':state==='review'?'Purchase not accepted':state==='pending'?'Payment pending':['disabled','insufficient','price'].includes(state)?'Payment not completed':'Check transaction status'}</h3><strong>{amount}</strong><p role="status">{reason||messages[state]}</p><p className="pay-sheet-wallet-state">Wallet status: {walletStatus==='debited'?'Money debited':walletStatus==='refunded'?'Money refunded':walletStatus==='pending'?'Debit reserved · pending confirmation':walletStatus==='not_debited'?'No money deducted':'Checking wallet ledger…'}</p>{state==='review'&&!reason&&<p>The supplier did not confirm this purchase. Admin must check the provider response before retrying.</p>}{state==='success'&&['Exam PIN','Recharge PIN','Data Card','Data Coupon'].includes(order.service)&&<p>Find your PIN under History → View purchased PINs.</p>}<button type="button" className="primary" onClick={dismiss}>Done</button></div>:
 step==='review'?<>
 <div className="pay-sheet-total"><small>Total payable</small><strong>{amount}</strong></div>
 <dl className="pay-sheet-details"><div><dt>Service</dt><dd>{order.service}</dd></div><div><dt>Network</dt><dd>{order.network}</dd></div>{order.bundle&&<div><dt>Plan</dt><dd>{order.bundle}</dd></div>}<div><dt>{order.accountType==='AccountNumber'?'Account number':'Recipient'}</dt><dd>{order.phone}</dd></div></dl>
 <div className="pay-sheet-wallet"><span className="pay-sheet-wallet-icon">₦</span><div><strong>EL SAYYEED Wallet</strong><small>{balance?'Available balance: '+balance:'Pay from your wallet'}</small></div><span aria-hidden="true" className="pay-sheet-tick">✓</span></div>
 {requiresConsent&&<label className="pay-sheet-consent"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/><span>{order.pilot?'Operator test only: reserve ₦218 for a single service purchase. Do not retry before reconciliation.':'I agree to this real wallet purchase. The order may remain pending until delivery is confirmed. Check history before retrying.'}</span></label>}
 {state!=='ready'&&!(order.customerData&&state==='unavailable')&&<p className="pay-sheet-status" role="status">{state==='loading'?'Checking account…':messages[state]||'Unable to confirm payment.'}</p>}
 <button type="button" className="primary pay-sheet-pay" disabled={!(readyStates.includes(state)||(order.customerData&&state==='unavailable'))||(requiresConsent&&!accepted)} onClick={()=>setStep('pin')}>Pay {amount}</button>
 </>:<form ref={pinForm} className="pay-sheet-pin" onSubmit={pay}><div className="pay-sheet-total compact"><small>Authorizing payment of</small><strong>{amount}</strong></div><label htmlFor="pay-pin">Enter your 4-digit transaction PIN</label><div className="pay-sheet-pin-wrap"><input ref={pinInput} id="pay-pin" type="password" inputMode="none" autoComplete="off" value={pin} maxLength={TRANSACTION_PIN_LENGTH} pattern={TRANSACTION_PIN_PATTERN} required onChange={e=>setPin(normalizeTransactionPin(e.target.value))} disabled={busy}/><div className="pay-sheet-dots" aria-hidden="true">{Array.from({length:TRANSACTION_PIN_LENGTH},(_,i)=><span key={i} className={i===pin.length?'active':''}>{i<pin.length?'●':''}</span>)}</div></div>
 {state!=='ready'&&!(order.customerData&&state==='unavailable')&&<p className="pay-sheet-status" role="status">{messages[state]||'Unable to confirm payment.'}</p>}
 <div className="pay-sheet-keypad">{['1','2','3','4','5','6','7','8','9','','0','back'].map((v,i)=>v?<button type="button" key={i} disabled={busy} aria-label={v==='back'?'Delete last digit':v} onClick={()=>digit(v)}>{v==='back'?'⌫':v}</button>:<span key={i}/>)}</div>{busy&&<OrbitLoader compact label="EL SAYYEED SUB" detail="Processing payment securely…" />}<button type="submit" className="primary pay-sheet-pay" disabled={busy||!isTransactionPin(pin)||!(readyStates.includes(state)||(order.customerData&&state==='unavailable'))}>{busy?'Processing…':'Confirm payment'}</button><p className="pay-sheet-foot">Your transaction PIN protects every payment.</p></form>}
 </div></div>;
 return typeof document!=='undefined'?createPortal(content,document.body):null;
}
export default function Checkout({order,close,balance}:{order?:Order;close?:(completed?:boolean)=>void;balance?:string}){
 return order?<PurchaseSheet key={order.ref} order={order} close={close} balance={balance}/>:<LegacyCheckout/>;
}
