'use client';
import {useEffect,useState} from 'react';
import {supabase} from './account';
import type {MerchantKind} from '../lib/faiz-merchant';
import './faiz-operator.css';
type Offer={id:string;title:string;amountKobo:number;feeKobo:number;sender?:string;serviceID?:string;expiresAt:string;planId?:number};
type Status={enabled:boolean;state:string|null;reference:string|null;offer:Offer|null};
const naira=(k:number)=>'₦'+(k/100).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2});
const labels:Record<MerchantKind,string>={data:'Data purchase',airtime:'Airtime purchase',sms:'Send a test SMS',exam:'Exam PIN purchase',electricity:'Electricity payment',validation:'Account validation'};
const missing:Record<MerchantKind,string>={data:'The checked MTN pilot quote has expired or the provider is unavailable.',airtime:'Awaiting the confirmed Faiz API cost and carrier mapping.',sms:'Awaiting the API price per segment and approved sender name.',exam:'Awaiting actual API product IDs and secure PIN delivery.',electricity:'Awaiting provider codes, meter validation and secure token delivery.',validation:'Awaiting confirmed validation fee and supported biller codes.'};
async function call(kind:MerchantKind,body?:object){
 const {data}=await supabase().auth.getSession();
 if(!data.session)throw Error('Sign in again.');
 const r=await fetch('/api/faiz/merchant?kind='+kind,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+data.session.access_token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});
 const result=await r.json();
 if(!r.ok)throw Error(typeof result.error==='string'?result.error:'Service unavailable.');
 return result;
}
function stateText(state:string){return state==='reported_success'?'Faiz reported success. Check the delivery on your device and the record in Faiz.':'Awaiting reconciliation. Do not submit again.'}
export default function FaizMerchant({kind}:{kind:MerchantKind}){
 const [status,setStatus]=useState<Status|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[phone,setPhone]=useState(''),[message,setMessage]=useState(''),[account,setAccount]=useState(''),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[result,setResult]=useState('');
 useEffect(()=>{let active=true;setLoading(true);setStatus(null);setError('');setPhone('');setMessage('');setAccount('');setConsent(false);setResult('');void call(kind).then(s=>{if(active)setStatus(s)}).catch(e=>{if(active)setError(e instanceof Error?e.message:'Unavailable.')}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[kind]);
 const offer=status?.offer;
 const needsPhone=['data','airtime','sms'].includes(kind),needsAccount=kind==='validation';
 const valid=!!offer&&!!status?.enabled&&consent&&(!needsPhone||/^0[789]\d{9}$/.test(phone))&&(!needsAccount||/^\d{5,24}$/.test(account))&&(kind!=='sms'||/^[A-Za-z0-9 .,!?'-]{1,140}$/.test(message)&&!!message.trim());
 async function submit(){
  if(!valid||busy||!offer)return;
  setBusy(true);setResult('');setError('');
  try{
   const r=await call(kind,{kind,consent:true,offerId:offer.id,amountKobo:offer.amountKobo,feeKobo:offer.feeKobo,...(needsPhone?{phone}:{}),...(needsAccount?{account}:{}),...(kind==='sms'?{message}:{})});
   setResult(stateText(r.state)+(r.reference?' Ref: '+r.reference:'')+(r.name?' · Customer: '+r.name:''));
  }catch(e){setError(e instanceof Error?e.message:'Outcome unknown. Do not retry.')}
  finally{setPhone('');setMessage('');setAccount('');setConsent(false);try{setStatus(await call(kind))}catch{setStatus(null)}setBusy(false)}
 }
 return <section className="svc-card faiz-op">
  <div className="faiz-op-head"><h3>{labels[kind]}</h3><span>Operator only</span></div>
  {loading?<p role="status">Checking availability…</p>:!status?<p role="status">{error==='Operator access only.'?'This service is being tested privately. Public purchases are not open yet.':error||'Service unavailable.'}</p>:status.state?<p role="status">{stateText(status.state)}{status.reference?' Ref: '+status.reference:''}</p>:offer&&status.enabled?<form onSubmit={e=>{e.preventDefault();void submit()}}>
   <div className="faiz-op-result"><strong>{offer.title}</strong><small>Faiz listed test cost: {naira(offer.amountKobo+offer.feeKobo)}</small><small>One test only · Merchant Faiz wallet, not your EL SAYYEED balance.</small></div>
   {needsPhone&&<><label htmlFor={'fm-phone-'+kind}>Your phone number</label><input id={'fm-phone-'+kind} inputMode="tel" autoComplete="off" placeholder="08012345678" maxLength={11} disabled={busy} value={phone} onChange={e=>setPhone(e.target.value.replace(/\D/g,'').slice(0,11))}/></>}
   {needsAccount&&<><label htmlFor="fm-account">Your subscriber number</label><input id="fm-account" inputMode="numeric" autoComplete="off" maxLength={24} disabled={busy} value={account} onChange={e=>setAccount(e.target.value.replace(/\D/g,'').slice(0,24))}/></>}
   {kind==='sms'&&<><p>Sender: {offer.sender}</p><label htmlFor="fm-message">One short test message</label><input id="fm-message" disabled={busy} value={message} onChange={e=>setMessage(e.target.value.slice(0,140))} maxLength={140}/></>}
   <label className="faiz-op-check"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>I authorize this one real Faiz test with the listed cost of {naira(offer.amountKobo+offer.feeKobo)} on {needsPhone?'my own phone number':needsAccount?'my own account':'my merchant account'}. The vendor controls its final charge and can reject the request or change pricing. The EL SAYYEED wallet will not be debited and this request will not be retried automatically.</label>
   <button type="submit" className="primary" disabled={!valid||busy}>{busy?'Submitting once…':kind==='data'?'Confirm live MTN data test':'Confirm real provider test'}</button>
  </form>:<p>{missing[kind]}</p>}
  {result&&<p className="faiz-op-message" role="status">{result}</p>}
  {error&&status&&<p className="faiz-op-message" role="status">{error}</p>}
 </section>
}
