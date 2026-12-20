'use client';
import {useEffect,useState} from 'react';
import {supabase} from './account';
import './faiz-operator.css';
type Pilot={enabled:boolean;fee:number|null;state:string|null;bankCode?:string|null;maxTotal?:number};
type Status={operator:boolean;nin:Pilot;transfer:Pilot};
type Bank={code:string;name:string};
type Account={accountNumber:string;bankCode:string;bankName:string;accountName:string};
const money=(k:number)=>'₦'+(k/100).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2});
async function call(action?:string,body?:object){
 const {data}=await supabase().auth.getSession();
 if(!data.session)throw Error('Sign in again.');
 const r=await fetch('/api/faiz/operator'+(action?'?action='+action:''),{method:body?'POST':'GET',headers:{Authorization:'Bearer '+data.session.access_token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});
 const result=await r.json();
 if(!r.ok)throw Error(typeof result.error==='string'?result.error:'Service unavailable.');
 return result;
}
function statusText(s:string){return s==='reported_success'?'Faiz reported success. Confirm the result in the provider dashboard.':'Outcome needs operator review. Do not retry this pilot.'}
export default function FaizOperator({kind}:{kind:'kyc'|'transfer'}){
 const [status,setStatus]=useState<Status|null>(null),[loading,setLoading]=useState(true),[blocked,setBlocked]=useState(false);
 const [list,setList]=useState<Bank[]>([]),[bank,setBank]=useState(''),[number,setNumber]=useState(''),[account,setAccount]=useState<Account|null>(null);
 const [nin,setNin]=useState(''),[phone,setPhone]=useState(''),[amount,setAmount]=useState(''),[consent,setConsent]=useState(false),[accept,setAccept]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{let active=true;setLoading(true);setBlocked(false);setStatus(null);setList([]);setBank('');setNumber('');setAccount(null);setNin('');setPhone('');setAmount('');setConsent(false);setAccept(false);setMessage('');
 void (async()=>{try{const s=await call();if(!active)return;setStatus(s);if(kind==='transfer'){const b=await call('banks');if(active)setList(b.banks||[])}}catch(e){if(active){if(e instanceof Error&&e.message==='Operator access only.')setBlocked(true);else setMessage(e instanceof Error?e.message:'Service unavailable.')}}finally{if(active)setLoading(false)}})();return()=>{active=false}},[kind]);
 const pilot=status?.[kind==='kyc'?'nin':'transfer'];
 const validNumber=/^\d{10}$/.test(number);
 const amountKobo=/^\d+(?:\.\d{1,2})?$/.test(amount)?Math.round(Number(amount)*100):0;
 const validAmount=!!pilot&&pilot.fee!==null&&Number.isSafeInteger(amountKobo)&&amountKobo>=100&&amountKobo+pilot.fee<=(pilot.maxTotal||0);
 async function verify(){
  if(busy||!validNumber||!bank||!consent)return;
  setBusy(true);setMessage('');setAccount(null);setAccept(false);
  try{const r=await call(undefined,{action:'resolve',consent:true,accountNumber:number,bankCode:bank});setAccount(r.account)}
  catch(e){setMessage(e instanceof Error?e.message:'Account could not be verified.')}
  finally{setBusy(false)}
 }
 async function submit(){
  if(busy||!pilot?.enabled||pilot.fee===null||!accept||!consent)return;
  if(kind==='transfer'&&(!account||!validAmount||account.bankCode!==pilot.bankCode))return;
  if(kind==='kyc'&&(!/^\d{11}$/.test(nin)||!/^0[789]\d{9}$/.test(phone)))return;
  setBusy(true);setMessage('');
  try{
   const r=await call(undefined,kind==='kyc'?{action:'nin',consent:true,feeKobo:pilot.fee,nin,phone}:{action:'transfer',consent:true,feeKobo:pilot.fee,amountKobo,accountNumber:account!.accountNumber,bankCode:account!.bankCode,accountName:account!.accountName});
   setMessage(statusText(r.state)+(r.reference?' Reference: '+r.reference:''));
  }catch(e){setMessage(e instanceof Error?e.message:'Outcome unknown. Do not retry.')}
  finally{setNin('');setPhone('');setNumber('');setAccount(null);setConsent(false);setAccept(false);setAmount('');try{setStatus(await call())}catch{setStatus(null)}setBusy(false)}
 }
 if(loading)return <section className="svc-card faiz-op"><p role="status">Checking operator availability…</p></section>;
 if(blocked)return <section className="svc-card faiz-op"><h3>{kind==='kyc'?'Identity verification':'Bank transfer'}</h3><p>Operator testing only. Public access is not open yet.</p></section>;
 if(!status)return <section className="svc-card faiz-op"><h3>Service unavailable</h3><p role="status">{message||'Please sign in again.'}</p></section>;
 return <section className="svc-card faiz-op">
 <div className="faiz-op-head"><h3>{kind==='kyc'?'NIN verification':'Bank account verification'}</h3><span>Operator only</span></div>
 {kind==='transfer'?<>
 <form onSubmit={e=>{e.preventDefault();void verify()}}>
 <label htmlFor="fo-bank">Bank</label><select id="fo-bank" disabled={busy||!list.length} value={bank} onChange={e=>{setBank(e.target.value);setAccount(null);setAccept(false)}}><option value="">Select bank</option>{list.map(b=><option key={b.code} value={b.code}>{b.name}</option>)}</select>
 <label htmlFor="fo-number">Account number</label><input id="fo-number" disabled={busy} autoComplete="off" inputMode="numeric" maxLength={10} value={number} onChange={e=>{setNumber(e.target.value.replace(/\D/g,'').slice(0,10));setAccount(null);setAccept(false)}} placeholder="10 digits"/>
 <label className="faiz-op-check"><input type="checkbox" disabled={busy} checked={consent} onChange={e=>{setConsent(e.target.checked);if(!e.target.checked){setAccount(null);setAccept(false)}}}/>I am verifying my own account or have the account holder's permission. Send the number and bank to Paystack for confirmation.</label>
 <button className="primary" type="submit" disabled={busy||!validNumber||!bank||!consent}>{busy?'Checking…':'Verify account name'}</button>
 </form>
 {account&&<div className="faiz-op-result"><small>{account.bankName} · {account.accountNumber}</small><strong>{account.accountName}</strong><small>Account name returned by Paystack.</small></div>}
 {pilot?.state?<p role="status">{statusText(pilot.state)}</p>:pilot?.enabled?account?.bankCode===pilot.bankCode?<><label htmlFor="fo-amount">Transfer amount</label><input id="fo-amount" value={amount} disabled={busy} onChange={e=>{setAmount(e.target.value);setAccept(false)}} inputMode="decimal" autoComplete="off" placeholder="₦0.00"/><p>Fee: {money(pilot.fee!)} · Maximum total: {money(pilot.maxTotal!)}{validAmount?' · Total: '+money(amountKobo+pilot.fee!):''}</p><label className="faiz-op-check"><input type="checkbox" checked={accept} disabled={busy} onChange={e=>setAccept(e.target.checked)}/>I authorize this one-time irreversible transfer from the Faiz merchant wallet, including the displayed fee.</label><button className="primary" disabled={!accept||!validAmount||busy} onClick={()=>void submit()}>Confirm transfer</button></>:<p>Choose the bank approved for this transfer pilot.</p>:<p>Bank verification is separate from payment. Faiz payout waits for confirmed API fees and bank mapping.</p>}
 </>:<>
 {pilot?.state?<p role="status">{statusText(pilot.state)}</p>:pilot?.enabled?<form onSubmit={e=>{e.preventDefault();void submit()}}>
 <label htmlFor="fo-nin">Your NIN</label><input id="fo-nin" type="password" disabled={busy} inputMode="numeric" autoComplete="off" maxLength={11} value={nin} onChange={e=>setNin(e.target.value.replace(/\D/g,'').slice(0,11))}/>
 <label htmlFor="fo-phone">Your phone number</label><input id="fo-phone" disabled={busy} inputMode="tel" autoComplete="off" maxLength={11} value={phone} onChange={e=>setPhone(e.target.value.replace(/\D/g,'').slice(0,11))}/>
 <label className="faiz-op-check"><input type="checkbox" disabled={busy} checked={consent} onChange={e=>setConsent(e.target.checked)}/>This is my own identity. I consent to sending my NIN and phone to Faiz for this verification. EL SAYYEED SUB does not store these inputs or the returned identity details in its database.</label>
 <label className="faiz-op-check"><input type="checkbox" disabled={busy} checked={accept} onChange={e=>setAccept(e.target.checked)}/>I authorize one verification costing {money(pilot.fee!)} from the Faiz merchant wallet. No tier upgrade.</label>
 <button className="primary" type="submit" disabled={busy||!consent||!accept||!/^\d{11}$/.test(nin)||!/^0[789]\d{9}$/.test(phone)}>{busy?'Verifying…':'Verify NIN'}</button>
 </form>:<p>NIN pilot is prepared but the actual Faiz API fee must be confirmed before submitting sensitive data. BVN is not available.</p>}
 </>}
 {message&&<p role="status" className="faiz-op-message">{message}</p>}
 </section>
}
