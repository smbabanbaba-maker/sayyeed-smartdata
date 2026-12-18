'use client';
import {useState,useEffect,type FormEvent} from 'react';
import {supabase} from './account';
async function call(payload:object){
 const {data}=await supabase().auth.getSession();
 if(!data.session)return {status:'signin'};
 const res=await fetch('/api/checkout',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify(payload)});
 return res.json();
}
const messages:Record<string,string>={
 saved:'Transaction PIN saved.',signin:'Sign in with a verified email first.',password:'Could not confirm your account password.',incorrect:'Incorrect PIN.',locked:'Too many attempts. Try again in 15 minutes.',setup:'Create your transaction PIN in Settings.',invalid:'Check the phone number, network, amount and six-digit PIN.',pending:'Pending confirmation. Check your history before trying again.',duplicate:'Recent or pending purchase. Check your history.',success:'Purchase successful.',refunded:'Purchase failed. Your wallet has been refunded.',insufficient:'Insufficient wallet balance.',price:'Plan or price changed. Reload the plans.',disabled:'Purchases are currently unavailable.',unavailable:'Unable to confirm. Check your history before retrying.'
};
export type Order={service:string;phone:string;network:string;amount:number;plan?:number;ref:string;bundle?:string;pilot?:boolean;ported?:boolean;accountType?:string;liveSak?:boolean};
export default function Checkout({order,close}:{order?:Order;close?:()=>void}){
 const [state,setState]=useState('loading'),[busy,setBusy]=useState(false);
 useEffect(()=>{let live=true;call({action:'status',service:order?.service}).then(v=>{if(live)setState(v.status||(order&&!v.active?'disabled':order&&!v.configured?'setup':'ready'))}).catch(()=>{if(live)setState('unavailable')});return()=>{live=false}},[order]);
 async function submit(e:FormEvent<HTMLFormElement>){
 e.preventDefault();if(busy)return;
 const form=e.currentTarget,f=new FormData(form),pin=f.get('pin');
 if(!order&&pin!==f.get('confirm')){setState('mismatch');return}
 setBusy(true);
 try{const result=await call({...order,action:order?'purchase':'setup',password:f.get('password'),pin,acceptPilot:f.get('acceptPilot')==='on'});setState(result.status||'unavailable')}
 catch{setState(order?'pending':'unavailable')}finally{form.reset();setBusy(false)}
 }
 return <section className="sdwalletgroup checkoutbox premium-checkout"><div className="pc-checkout-heading"><span className="pc-checkout-lock" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg></span><div><h3>{order?'Review purchase':'Transaction PIN'}</h3><p>{order?'Confirm the amount and recipient':'Set or change your secure PIN'}</p></div></div>
 {order&&<div className="pc-checkout-receipt"><small>Total payable</small><strong className="pc-checkout-amount">₦{order.amount.toLocaleString('en-NG')}</strong><dl><div><dt>Service</dt><dd>{order.service}</dd></div><div><dt>Plan</dt><dd>{order.bundle||order.network}</dd></div><div><dt>Recipient</dt><dd>{order.phone}</dd></div></dl></div>}
 <p role="status" className={'pc-checkout-status pc-state-'+state}>{state==='loading'?'Checking account…':state==='mismatch'?'PINs do not match.':messages[state]}</p>
 {['ready','incorrect','password','mismatch','invalid'].includes(state)&&<form onSubmit={submit}>
 {order?.liveSak&&<label className="pc-consent"><input type="checkbox" name="acceptPilot" required/> I agree to this real Bilal purchase from my wallet. If confirmation is delayed, check history before trying again.</label>}{order?.pilot&&<label className="pc-consent"><input type="checkbox" name="acceptPilot" required/> Operator test only: I agree to reserve ₦218 from my own app wallet and send one 500 MB purchase to Tosy. The order will remain pending until the provider receipt is verified. Do not retry.</label>}
 {!order&&<input required type="password" name="password" placeholder="Current account password" autoComplete="current-password"/>}
 <label className="pc-pin-label">Transaction PIN<input required type="password" inputMode="numeric" name="pin" pattern="[0-9]{6}" maxLength={6} placeholder="Enter 6-digit PIN" autoComplete="off"/></label>
 {!order&&<input required type="password" inputMode="numeric" name="confirm" pattern="[0-9]{6}" maxLength={6} placeholder="Confirm PIN" autoComplete="off"/>}
 <button disabled={busy} className="primary">{busy?'Please wait…':order?(order.pilot?'Test purchase ₦':'Pay ₦')+order.amount.toLocaleString('en-NG'):'Save PIN'}</button></form>}
 {order&&<button className="outline" disabled={busy} onClick={close}>{state==='success'||state==='pending'||state==='refunded'?'Done':'Back'}</button>}</section>
}
